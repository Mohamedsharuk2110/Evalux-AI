import React, { useState, useRef } from 'react';
import {
  FileText,
  RefreshCw,
  Trash2,
  Clock,
  Lock,
  AlertTriangle,
  UploadCloud,
  Eye,
  AlertCircle,
  X,
  ShieldCheck,
} from 'lucide-react';
import DocumentPreviewer from './DocumentPreviewer';
import AuthenticityMeter from './AuthenticityMeter';
import { useHumanizeCheck } from '../hooks/useHumanizeCheck';
import { authFetch, resolvePythonApiBase, formatHumanizePercentage } from '../utils/authFetch';

export default function StudentUploadSection({
  studentId,
  studentName = '',
  assignmentId,
  isDeadlinePassed = false,
  submission,
  apiBase = '/api',
  onRefresh,
  onOpenViewer,
}) {
  const [draftFile, setDraftFile] = useState(null);
  const [showDraftPreview, setShowDraftPreview] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const fileInputRef = useRef(null);
  const {
    status: scanStatus,
    result: scanResult,
    errorMessage: scanError,
    scanFile,
    resetScan,
    isScanning,
    isEligible,
  } = useHumanizeCheck(apiBase);

  const isSubmitted = Boolean(
    submission &&
      (submission.file_url || submission.fileUrl || submission.filePath) &&
      submission.verification_status !== 'NOT_SUBMITTED' &&
      submission.verification_status !== 'FILE_REMOVED' &&
      submission.submissionStatus !== 'NOT_SUBMITTED'
  );

  const isPermanentlyLocked = isSubmitted || Boolean(submission?.isLocked) || isDeadlinePassed;

  const submittedFileName = submission?.original_filename || submission?.filename || submission?.fileName || 'Assignment_Document.pdf';
  const rawSize = submission?.file_size;
  const submittedFileSizeDisplay = rawSize
    ? rawSize < 1024 * 1024
      ? `${(rawSize / 1024).toFixed(1)} KB`
      : `${(rawSize / (1024 * 1024)).toFixed(1)} MB`
    : 'Document File';
  const submissionTimestamp =
    submission?.submitted_at || submission?.submittedAt || submission?.updated_at || submission?.updatedAt || 'Recently';

  const draftFileSizeDisplay = draftFile
    ? draftFile.size < 1024 * 1024
      ? `${(draftFile.size / 1024).toFixed(1)} KB`
      : `${(draftFile.size / (1024 * 1024)).toFixed(1)} MB`
    : '';

  const acceptAndScanFile = (file) => {
    if (!file) return;
    const validExtensions = ['.pdf', '.docx', '.pptx', '.txt'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setErrorMessage('Unsupported file format. Please upload a PDF, DOCX, PPTX, or TXT file.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('File exceeds maximum allowed size of 25 MB.');
      return;
    }
    setErrorMessage(null);
    setDraftFile(file);
    scanFile(file);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) acceptAndScanFile(file);
    if (e.target) e.target.value = '';
  };

  const handleClearDraft = () => {
    setDraftFile(null);
    setErrorMessage(null);
    resetScan();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleUploadAndSubmit = async () => {
    if (!draftFile || !isEligible || isScanning || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const base = resolvePythonApiBase(apiBase);
    const buildFormData = () => {
      const fd = new FormData();
      fd.append('file', draftFile);
      fd.append('assignment_id', assignmentId);
      fd.append('studentId', studentId);
      fd.append('student_id', studentId);
      fd.append('reg_no', studentId);
      fd.append('registerNumber', studentId);
      if (studentName) fd.append('student_name', studentName);
      return fd;
    };

    const candidates = [
      `${base}/submissions`,
      `${base}/submissions/upload`,
    ];
    if (base !== '/api') {
      candidates.push('/api/submissions');
    }

    try {
      let finalRes = null;
      let finalData = null;

      for (const endpoint of candidates) {
        const res = await authFetch(endpoint, {
          method: 'POST',
          body: buildFormData(),
        }).catch(() => null);

        if (!res) continue;

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          continue;
        }

        const data = await res.json().catch(() => ({}));
        finalRes = res;
        finalData = data;

        // Never retry alternate URLs on authoritative 4xx business/validation rejections
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 404)) {
          break;
        }
      }

      if (!finalRes) {
        throw new Error('Unable to reach evaluation server. Please try again.');
      }

      if (!finalRes.ok) {
        throw new Error(finalData?.detail || finalData?.error || 'Failed to submit assignment.');
      }

      setDraftFile(null);
      resetScan();
      if (onRefresh) await onRefresh();
    } catch (err) {
      console.error('Submission error:', err);
      setErrorMessage(err.message || 'Upload and submission failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (isPermanentlyLocked || isSubmitting) return;
    const file = e.dataTransfer.files?.[0];
    if (file) acceptAndScanFile(file);
  };

  const submittedHumanized =
    submission?.humanized_score !== null && submission?.humanized_score !== undefined
      ? formatHumanizePercentage(submission.humanized_score)
      : null;

  return (
    <div className="w-full space-y-3 min-w-0">
      {errorMessage ? (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50/95 border border-rose-300 text-rose-900 text-xs flex items-start justify-between gap-2 shadow-xs"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="font-semibold break-words">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="min-w-[44px] min-h-[44px] -my-2 -mr-1 flex items-center justify-center text-rose-600 hover:text-rose-900 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {isSubmitted ? (
        <div className="relative rounded-2xl bg-white/80 backdrop-blur-xl border border-emerald-300/80 p-4 sm:p-5 shadow-sm space-y-3.5 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="flex items-start gap-3 min-w-0">
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-sm font-bold text-slate-950 break-all sm:break-words">
                    {submittedFileName}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold badge-glass-emerald shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>Submitted & Locked</span>
                  </span>
                  {submittedHumanized !== null && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200 shrink-0">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{submittedHumanized}% Humanized</span>
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 mt-1 font-mono break-words">
                  {submittedFileSizeDisplay} • Submitted at: {submissionTimestamp}
                </p>
              </div>
            </div>

            {onOpenViewer && (submission?.file_url || submission?.fileUrl) && (
              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenViewer(submission.file_url || submission.fileUrl, submittedFileName)}
                  className="min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-bold text-indigo-800 bg-white/90 hover:bg-white border border-indigo-200 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4 text-indigo-600" />
                  <span>Preview Document</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50/90 border border-emerald-200 text-emerald-900 text-xs font-medium">
            <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              Assignment submitted successfully. Changes or deletions are locked as per institutional evaluation protocol.
            </span>
          </div>
        </div>
      ) : draftFile ? (
        <div className="rounded-2xl bg-white/80 backdrop-blur-xl border border-cyan-300/80 p-4 sm:p-5 shadow-sm space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
            <div className="flex items-start gap-3 min-w-0">
              <div className="p-3 rounded-2xl bg-cyan-50 border border-cyan-200 text-cyan-700 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-sm font-bold text-slate-950 break-all sm:break-words">
                    {draftFile.name}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold badge-glass-amber shrink-0">
                    <Clock className="w-3 h-3" />
                    <span>{isEligible ? 'Verified Draft' : 'Pending Scan Gate'}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 font-mono break-words">
                  {draftFileSizeDisplay} • Document selected from device
                </p>
              </div>
            </div>
          </div>

          {/* Mandatory Pre-Submission Authenticity & Humanization Meter */}
          <AuthenticityMeter
            status={scanStatus}
            result={scanResult}
            errorMessage={scanError}
            onRetry={() => scanFile(draftFile)}
          />

          {/* Pre-submission Actions */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setShowDraftPreview(true)}
              className="min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-indigo-800 bg-white/90 hover:bg-white border border-indigo-200 rounded-xl transition-all shadow-xs active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-indigo-600" />
              <span>Preview File</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleClearDraft}
              className="min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-all shadow-xs active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>Delete / Clear</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting || isScanning || !isEligible}
              onClick={handleUploadAndSubmit}
              data-testid="submit-assignment-btn"
              className={`min-h-[44px] flex-1 flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold rounded-xl transition-all ${
                isSubmitting || isScanning || !isEligible
                  ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                  : 'btn-indigo text-white shadow-md cursor-pointer active:scale-95'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Uploading & Submitting...</span>
                </>
              ) : isScanning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Scanning Document...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4" />
                  <span>Submit Assignment</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs font-medium">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Once submitted, your assignment is permanently locked and cannot be replaced or deleted.
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.pptx,.txt"
            onChange={handleFileSelect}
            className="hidden"
            disabled={isPermanentlyLocked}
          />
          <button
            type="button"
            onDragOver={(e) => {
              e.preventDefault();
              if (!isPermanentlyLocked) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => {
              if (!isPermanentlyLocked) fileInputRef.current?.click();
            }}
            disabled={isPermanentlyLocked}
            className={`w-full min-h-[120px] rounded-2xl border-2 border-dashed p-6 sm:p-8 flex flex-col items-center justify-center transition-all duration-300 ${
              dragOver
                ? 'border-indigo-500 bg-indigo-50/80 shadow-md scale-[1.01]'
                : 'border-slate-300/90 hover:border-indigo-400 bg-white/65 hover:bg-white/85 shadow-xs'
            } ${isPermanentlyLocked ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 mb-3">
              <UploadCloud className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-slate-900 text-center">
              Tap to choose file or drag & drop assignment
            </p>
            <p className="text-xs text-slate-600 mt-1 text-center font-medium">
              Supported formats: PDF, DOCX, PPTX, TXT (Max 25 MB)
            </p>
          </button>

          {!isPermanentlyLocked && <AuthenticityMeter status="idle" />}
        </div>
      )}

      {showDraftPreview && draftFile && (
        <DocumentPreviewer
          file={draftFile}
          fileName={draftFile.name}
          studentName={studentName}
          registerNumber={studentId}
          userRole="STUDENT"
          onClose={() => setShowDraftPreview(false)}
        />
      )}
    </div>
  );
}
