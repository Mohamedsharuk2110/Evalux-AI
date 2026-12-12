import React, { useState, useRef } from "react";
import { 
  FileText, RefreshCw, Trash2, CheckCircle2, Clock, 
  Lock, AlertTriangle, UploadCloud, Eye, AlertCircle, AlertOctagon 
} from "lucide-react";
import DocumentPreviewer from "./DocumentPreviewer";

export type StudentSubmissionStatus = 
  | "NOT_SUBMITTED" 
  | "SUBMITTED" 
  | "UNDER_REVIEW" 
  | "PENDING_RE_EVALUATION" 
  | "EVALUATED" 
  | "FILE_REMOVED";

export interface StudentUploadSectionProps {
  studentId: string;
  studentName?: string;
  assignmentId: string;
  assignmentTitle: string;
  isDeadlinePassed?: boolean;
  submission?: {
    id?: string;
    filename?: string;
    fileName?: string;
    file_url?: string | null;
    fileUrl?: string | null;
    filePath?: string | null;
    file_size?: number;
    submitted_at?: string;
    submittedAt?: string;
    updated_at?: string;
    updatedAt?: string;
    verification_status?: string;
    submissionStatus?: string;
    isLocked?: boolean;
    is_mentor_evaluated?: boolean;
    evaluation?: any;
    human_override?: any;
  } | null;
  apiBase?: string;
  onRefresh?: () => Promise<void> | void;
  onOpenViewer?: (fileUrl: string, filename: string) => void;
}

export default function StudentUploadSection({
  studentId,
  studentName = "",
  assignmentId,
  assignmentTitle,
  isDeadlinePassed = false,
  submission,
  apiBase = "http://localhost:5000/api",
  onRefresh,
  onOpenViewer,
}: StudentUploadSectionProps): JSX.Element {
  // Draft State (File Selected but NOT Submitted yet)
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [showDraftPreview, setShowDraftPreview] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Determine if student has already submitted a file
  const isSubmitted = Boolean(
    submission &&
    (submission.file_url || submission.fileUrl || submission.filePath) &&
    submission.verification_status !== "NOT_SUBMITTED" &&
    submission.verification_status !== "FILE_REMOVED" &&
    submission.submissionStatus !== "NOT_SUBMITTED"
  );

  // Strict Lock Rule: Once submitted or deadline passed or isLocked flag is true
  const isPermanentlyLocked = isSubmitted || Boolean(submission?.isLocked) || isDeadlinePassed;

  // File metadata for submitted document
  const submittedFileName = submission?.filename || submission?.fileName || "Assignment_Document.pdf";
  const rawSize = submission?.file_size;
  const submittedFileSizeDisplay = rawSize 
    ? (rawSize < 1024 * 1024 ? `${(rawSize / 1024).toFixed(1)} KB` : `${(rawSize / (1024 * 1024)).toFixed(1)} MB`)
    : "Document File";
  const submissionTimestamp = submission?.submitted_at || submission?.submittedAt || submission?.updated_at || submission?.updatedAt || "Recently";

  // Format draft file size
  const draftFileSizeDisplay = draftFile
    ? (draftFile.size < 1024 * 1024 ? `${(draftFile.size / 1024).toFixed(1)} KB` : `${(draftFile.size / (1024 * 1024)).toFixed(1)} MB`)
    : "";

  // 1. File Selection Handler (Draft State)
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Format validation
    const validExtensions = [".pdf", ".docx", ".pptx", ".txt"];
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setErrorMessage("Unsupported file format. Please upload a PDF, DOCX, PPTX, or TXT file.");
      if (e.target) e.target.value = "";
      return;
    }

    setDraftFile(file);
    setErrorMessage(null);
    if (e.target) e.target.value = "";
  };

  // 2. Clear Selected Draft File (Pre-submission Delete)
  const handleClearDraft = () => {
    setDraftFile(null);
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // 3. Final Upload & Submit Handler
  const handleUploadAndSubmit = async () => {
    if (!draftFile) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    // Resolve robust backend URL (supports environment variable, passed prop, or default Node port 5000)
    const BACKEND_URL = 
      (import.meta as any).env?.VITE_NODE_API_URL || 
      (apiBase ? apiBase.replace(/\/api\/?$/, "") : "http://localhost:5000");

    const formData = new FormData();
    formData.append("file", draftFile);
    formData.append("assignment_id", assignmentId);
    formData.append("studentId", studentId);
    formData.append("student_id", studentId);
    formData.append("reg_no", studentId);
    formData.append("registerNumber", studentId);
    if (studentName) formData.append("student_name", studentName);

    try {
      // NOTE: Do NOT manually set 'Content-Type': 'multipart/form-data'.
      // Browser must auto-set multipart boundary headers.
      let res = await fetch(`${BACKEND_URL}/api/submissions/${encodeURIComponent(studentId)}/upload`, {
        method: "POST",
        body: formData,
      });

      // Robust fallback between Node (port 5000) and Python (port 8000) or general /upload route
      if (!res.ok) {
        const generalRes = await fetch(`${BACKEND_URL}/api/submissions/upload`, {
          method: "POST",
          body: formData,
        }).catch(() => null);

        if (generalRes && (generalRes.ok || generalRes.headers.get("content-type")?.includes("application/json"))) {
          res = generalRes;
        } else if (BACKEND_URL.includes("5000")) {
          const altUrl = BACKEND_URL.replace("5000", "8000");
          const altRes = await fetch(`${altUrl}/api/submissions/${encodeURIComponent(studentId)}/upload`, {
            method: "POST",
            body: formData,
          }).catch(() => null);
          if (altRes && (altRes.ok || altRes.headers.get("content-type")?.includes("application/json"))) {
            res = altRes;
          }
        } else if (BACKEND_URL.includes("8000")) {
          const altUrl = BACKEND_URL.replace("8000", "5000");
          const altRes = await fetch(`${altUrl}/api/submissions/${encodeURIComponent(studentId)}/upload`, {
            method: "POST",
            body: formData,
          }).catch(() => null);
          if (altRes && (altRes.ok || altRes.headers.get("content-type")?.includes("application/json"))) {
            res = altRes;
          }
        }
      }

      // Content-Type Guard to prevent "Unexpected token '<', '<!DOCTYPE '... is not valid JSON"
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const textResponse = await res.text();
        console.error("Non-JSON Response received:", textResponse);
        throw new Error(`Server returned HTML instead of JSON (${res.status} ${res.statusText})`);
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.detail || "Failed to submit assignment.");
      }

      // Clear local draft state upon successful submission
      setDraftFile(null);
      if (onRefresh) await onRefresh();
    } catch (err: any) {
      console.error("Submission error:", err);
      setErrorMessage(err.message || "Upload and submission failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (isPermanentlyLocked || isSubmitting) return;

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    const validExtensions = [".pdf", ".docx", ".pptx", ".txt"];
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setErrorMessage("Unsupported file format. Please upload a PDF, DOCX, PPTX, or TXT file.");
      return;
    }

    setDraftFile(file);
    setErrorMessage(null);
  };

  return (
    <div className="w-full space-y-3">
      {errorMessage ? (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/60 text-rose-200 text-xs flex items-center justify-between gap-2 backdrop-blur-md animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button 
            type="button"
            onClick={() => setErrorMessage(null)} 
            className="text-rose-400 hover:text-white text-xs font-bold px-1.5 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* ------------------------------------------------------------- */}
      {/* STATE B: ONCE UPLOADED & SUBMITTED -> PERMANENTLY LOCKED       */}
      {/* (NO Replace button, NO Delete button)                          */}
      {/* ------------------------------------------------------------- */}
      {isSubmitted ? (
        <div className="relative rounded-2xl bg-slate-900/80 backdrop-blur-2xl border border-emerald-500/30 p-5 shadow-[0_8px_32px_0_rgba(16,185,129,0.15)] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* File Metadata & Locked Status */}
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.25)] shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-white truncate max-w-[200px] md:max-w-xs">
                    {submittedFileName}
                  </span>

                  {/* Status badge: SUBMITTED & LOCKED (Emerald Glass Badge) */}
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-950/90 text-emerald-300 border border-emerald-500/60 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                    <Lock className="w-3 h-3 text-emerald-400" />
                    <span>SUBMITTED & LOCKED</span>
                  </span>
                </div>

                <p className="text-xs text-slate-400 mt-1 font-mono">
                  {submittedFileSizeDisplay} • Submitted at: {submissionTimestamp}
                </p>
              </div>
            </div>

            {/* View Preview Button Only (No Replace or Delete controls) */}
            <div className="flex items-center gap-2.5 shrink-0 self-end md:self-center">
              {onOpenViewer && (submission?.file_url || submission?.fileUrl) && (
                <button
                  type="button"
                  onClick={() => onOpenViewer((submission.file_url || submission.fileUrl)!, submittedFileName)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
                  title="Preview Submitted Document"
                >
                  <Eye className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Preview Document</span>
                </button>
              )}
            </div>
          </div>

          {/* Locked Notice Banner */}
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-950/30 border border-emerald-800/40 text-emerald-200 text-xs font-medium">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Assignment submitted successfully. Changes or deletions are locked as per institutional evaluation protocol.</span>
          </div>
        </div>
      ) : draftFile ? (
        /* ------------------------------------------------------------- */
        /* STATE A: DRAFT / FILE SELECTED BUT NOT SUBMITTED YET         */
        /* (Shows File Preview, Delete/Clear button, Upload & Submit)     */
        /* ------------------------------------------------------------- */
        <div className="rounded-2xl bg-slate-900/80 backdrop-blur-2xl border border-cyan-500/30 p-5 shadow-[0_8px_32px_0_rgba(6,182,212,0.15)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="p-3.5 rounded-2xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.25)] shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white truncate max-w-xs">
                    {draftFile.name}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/80 text-amber-300 border border-amber-500/40">
                    <Clock className="w-3 h-3" /> Ready for Submission
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 font-mono">
                  {draftFileSizeDisplay} • Document selected from computer
                </p>
              </div>
            </div>

            {/* Pre-submission Action Buttons */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Preview button for pre-submission verification */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowDraftPreview(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-cyan-300 hover:text-white bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/40 rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                title="Preview file in exact original format before submitting"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-400" />
                <span>Preview File</span>
              </button>

              {/* Delete / Clear button to remove selected file before final submit */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleClearDraft}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-300 hover:text-white bg-rose-950/30 hover:bg-rose-900/60 border border-rose-500/40 rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                title="Remove this file before submitting"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Delete / Clear</span>
              </button>

              {/* Upload & Submit button triggers backend submission and permanent lock */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleUploadAndSubmit}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 border border-cyan-400/40 rounded-xl transition-all shadow-[0_0_20px_rgba(6,182,212,0.3)] active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Uploading & Submitting...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4 text-cyan-200" />
                    <span>Upload & Submit</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-950/20 border border-amber-700/30 text-amber-200 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Note: Once submitted, your assignment will be permanently locked and cannot be replaced or deleted.</span>
          </div>
        </div>
      ) : (
        /* ------------------------------------------------------------- */
        /* EMPTY DRAG-AND-DROP DROPZONE (UNSUBMITTED)                   */
        /* ------------------------------------------------------------- */
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.pptx,.txt"
            onChange={handleFileSelect}
            className="hidden"
            disabled={isPermanentlyLocked}
          />
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => {
              if (!isPermanentlyLocked) fileInputRef.current?.click();
            }}
            className={`rounded-2xl border-2 border-dashed p-8 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 backdrop-blur-xl ${
              dragOver
                ? "border-cyan-400 bg-cyan-950/30 shadow-[0_0_30px_rgba(6,182,212,0.3)] scale-[1.01]"
                : "border-slate-700/80 hover:border-cyan-500/60 bg-slate-900/50 hover:bg-slate-900/80 shadow-lg"
            } ${isPermanentlyLocked ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            <div className="p-4 rounded-2xl bg-cyan-950/50 border border-cyan-500/30 text-cyan-400 mb-3 shadow-[0_0_20px_rgba(6,182,212,0.25)]">
              <UploadCloud className="w-8 h-8" />
            </div>
            <p className="text-sm font-bold text-white text-center">
              Click to choose file or drag & drop assignment document
            </p>
            <p className="text-xs text-slate-400 mt-1 text-center font-medium">
              Supported formats: PDF, DOCX, PPTX, TXT (Max 25MB)
            </p>
          </div>
        </div>
      )}

      {/* Instant Pre-submission Document Preview Modal */}
      {showDraftPreview && draftFile && (
        <DocumentPreviewer
          file={draftFile}
          fileName={draftFile.name}
          studentName={studentName}
          registerNumber={studentId}
          onClose={() => setShowDraftPreview(false)}
        />
      )}
    </div>
  );
}
