import React, { useState, useRef } from "react";
import { FileText, RefreshCw, CheckCircle2, Lock, AlertCircle, Clock } from "lucide-react";

export type SubmissionStatus = "SUBMITTED" | "UNDER_REVIEW" | "EVALUATED";

interface StudentSubmissionManagerProps {
  initialFileName?: string;
  initialFileSize?: string;
  submittedAt?: string;
  status?: SubmissionStatus;
  onReplaceFile: (newFile: File) => Promise<void>;
}

export default function StudentSubmissionManager({
  initialFileName = "Assignment_Phase_1.pdf",
  initialFileSize = "3.2 MB",
  submittedAt = "Today at 10:15 AM",
  status = "SUBMITTED",
  onReplaceFile,
}: StudentSubmissionManagerProps): JSX.Element {
  const [currentFile, setCurrentFile] = useState({ name: initialFileName, size: initialFileSize });
  const [isUpdating, setIsUpdating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isEditable = status === "SUBMITTED";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUpdating(true);
    try {
      await onReplaceFile(file);
      setCurrentFile({
        name: file.name,
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      });
    } finally {
      setIsUpdating(false);
      if (e.target) e.target.value = "";
    }
  };

  return (
    <div className="w-full bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-2xl backdrop-blur-md">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.pptx,.txt"
        onChange={handleFileChange}
        className="hidden"
        disabled={!isEditable}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Document Meta & Status Badge */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="p-3 bg-cyan-950/50 border border-cyan-800/40 rounded-xl text-cyan-400 mt-1 md:mt-0 shrink-0">
            <FileText className="w-6 h-6"/>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-white max-w-[220px] md:max-w-xs truncate">
                {currentFile.name}
              </span>

              {status === "SUBMITTED" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-700/50">
                  <CheckCircle2 className="w-3 h-3"/> Submitted to Mentor
                </span>
              )}
              {status === "UNDER_REVIEW" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-950/80 text-amber-300 border border-amber-700/50">
                  <Clock className="w-3 h-3"/> Under Review
                </span>
              )}
              {status === "EVALUATED" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-700/50">
                  <Lock className="w-3 h-3"/> Evaluated & Locked
                </span>
              )}
            </div>

            <p className="text-xs text-slate-400 mt-1">
              {currentFile.size} • Submitted: {submittedAt}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3 self-end md:self-center shrink-0">
          {isEditable ? (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold tracking-wide text-cyan-300 hover:text-white bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-700/50 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? "animate-spin" : ""}`} />
              {isUpdating ? "Updating..." : "Replace File"}
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800/80 border border-slate-700/50 text-slate-400 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" />
              <span>{status === "UNDER_REVIEW" ? "Under Review (Locked)" : "Finalized & Locked"}</span>
            </div>
          )}
        </div>
      </div>

      {!isEditable && (
        <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex items-center gap-2 text-xs text-slate-400">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {status === "UNDER_REVIEW" 
              ? "Your submission is actively being reviewed by your faculty mentor. Resubmissions are paused during evaluation." 
              : "Evaluation complete. Final grade and rubric score have been verified and locked by faculty."}
          </span>
        </div>
      )}
    </div>
  );
}
