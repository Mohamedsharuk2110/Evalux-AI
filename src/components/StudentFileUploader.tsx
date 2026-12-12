import React, { useRef, useState, useEffect } from "react";
import { Trash2, RefreshCw, FileText, CheckCircle2, Lock } from "lucide-react";

interface StudentFileUploaderProps {
  onFileChange: (file: File | null) => void;
  isLocked?: boolean;
  file?: File | null;
}

export default function StudentFileUploader({
  onFileChange,
  isLocked = false,
  file,
}: StudentFileUploaderProps): JSX.Element {
  const [internalFile, setInternalFile] = useState<File | null>(file || null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (file !== undefined) {
      setInternalFile(file);
    }
  }, [file]);

  const selectedFile = file !== undefined ? file : internalFile;

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newFile = e.target.files?.[0] || null;
    if (newFile) {
      setInternalFile(newFile);
      onFileChange(newFile);
    }
    // Reset file input so identical file can be re-selected if needed
    if (e.target) e.target.value = "";
  };

  const handleDelete = () => {
    if (isLocked) return;
    setInternalFile(null);
    onFileChange(null);
  };

  const handleReplaceTrigger = () => {
    if (isLocked) return;
    fileInputRef.current?.click();
  };

  return (
    <div className="w-full">
      {/* Hidden File Input for Both Initial Upload and Replacement */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.pptx,.txt"
        onChange={handleFileSelect}
        className="hidden"
        disabled={isLocked}
      />

      {!selectedFile ? (
        /* Empty Upload Dropzone */
        <div
          onClick={() => {
            if (!isLocked) fileInputRef.current?.click();
          }}
          className={`border-2 border-dashed border-slate-700 hover:border-cyan-500/70 bg-slate-900/40 hover:bg-slate-900/70 rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 ${
            isLocked ? "opacity-50 cursor-not-allowed" : ""
          }`}
        >
          <FileText className="w-10 h-10 text-cyan-400 mb-3 drop-shadow-[0_0_12px_rgba(0,245,255,0.4)]" />
          <p className="text-sm font-semibold text-slate-200">
            Click to upload or drag & drop assignment
          </p>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Supported formats: PDF, DOCX (Max 25MB)
          </p>
        </div>
      ) : (
        /* Active Upload Card with Replace & Delete Controls */
        <div className="relative bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between gap-4">
            {/* File Meta Info */}
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="p-3 bg-cyan-950/60 border border-cyan-800/50 rounded-xl text-cyan-400 shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-white truncate max-w-[200px] md:max-w-xs">
                    {selectedFile.name}
                  </p>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Ready
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {formatFileSize(selectedFile.size)} • Uploaded just now
                </p>
              </div>
            </div>

            {/* Action Buttons: Replace & Delete */}
            <div className="flex items-center gap-2 shrink-0">
              {isLocked ? (
                <div
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800/80 text-slate-400 text-xs font-semibold"
                  title="Submission finalized. Cannot modify after evaluation."
                >
                  <Lock className="w-3.5 h-3.5" /> Locked
                </div>
              ) : (
                <>
                  {/* Replace Button */}
                  <button
                    type="button"
                    onClick={handleReplaceTrigger}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:text-cyan-100 bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-800/50 rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Replace
                  </button>

                  {/* Delete Button */}
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-400 hover:text-rose-200 bg-rose-950/30 hover:bg-rose-900/50 border border-rose-800/50 rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>

          {isLocked && (
            <div className="mt-3 pt-3 border-t border-slate-800 flex items-center gap-1.5 text-xs text-amber-400/90 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Submission finalized. Cannot modify after evaluation.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
