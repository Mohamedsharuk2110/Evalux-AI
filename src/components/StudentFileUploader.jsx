import React, { useRef, useState, useEffect } from 'react';
import { Trash2, RefreshCw, FileText, CheckCircle2, Lock, UploadCloud } from 'lucide-react';

export default function StudentFileUploader({
  onFileChange,
  isLocked = false,
  file,
}) {
  const [internalFile, setInternalFile] = useState(file || null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (file !== undefined) {
      setInternalFile(file);
    }
  }, [file]);

  const selectedFile = file !== undefined ? file : internalFile;

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const acceptFile = (newFile) => {
    if (!newFile || isLocked) return;
    setInternalFile(newFile);
    if (onFileChange) onFileChange(newFile);
  };

  const handleFileSelect = (e) => {
    const newFile = e.target.files?.[0] || null;
    if (newFile) acceptFile(newFile);
    if (e.target) e.target.value = '';
  };

  const handleDelete = () => {
    if (isLocked) return;
    setInternalFile(null);
    if (onFileChange) onFileChange(null);
  };

  const handleReplaceTrigger = () => {
    if (isLocked) return;
    fileInputRef.current?.click();
  };

  return (
    <div className="w-full min-w-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.pptx,.txt"
        onChange={handleFileSelect}
        className="hidden"
        disabled={isLocked}
      />

      {!selectedFile ? (
        <button
          type="button"
          onDragOver={(e) => {
            e.preventDefault();
            if (!isLocked) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) acceptFile(dropped);
          }}
          onClick={() => {
            if (!isLocked) fileInputRef.current?.click();
          }}
          disabled={isLocked}
          className={`w-full min-h-[120px] border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center transition-all duration-200 ${
            dragOver
              ? 'border-indigo-500 bg-indigo-50/80'
              : 'border-slate-300 hover:border-indigo-400 bg-white/75 hover:bg-white/95'
          } ${isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <UploadCloud className="w-9 h-9 text-indigo-600 mb-2.5" />
          <p className="text-sm font-bold text-slate-900 text-center">
            Tap to upload or drag & drop assignment
          </p>
          <p className="text-xs text-slate-600 mt-1 font-medium text-center">
            Supported formats: PDF, DOCX, PPTX, TXT (Max 25 MB)
          </p>
        </button>
      ) : (
        <div className="relative bg-white/85 border border-slate-200 rounded-2xl p-4 shadow-sm backdrop-blur-md space-y-3 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl text-cyan-700 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <p className="text-sm font-bold text-slate-950 break-all sm:break-words">
                    {selectedFile.name}
                  </p>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Selected
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 font-mono">
                  {formatFileSize(selectedFile.size)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isLocked ? (
                <div className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5" /> Locked
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleReplaceTrigger}
                    className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-all active:scale-95 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-all active:scale-95 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>

          {isLocked && (
            <div className="pt-2.5 border-t border-slate-200 flex items-center gap-1.5 text-xs text-amber-800 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Submission finalized. Cannot modify after evaluation.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
