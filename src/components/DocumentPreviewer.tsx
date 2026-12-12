import React, { useState, useEffect, useRef } from "react";
import { 
  FileText, Download, X, Eye, Maximize2, Minimize2, 
  RefreshCw, AlertCircle, FileCheck, ExternalLink, Presentation
} from "lucide-react";
import { renderAsync } from "docx-preview";
import JSZip from "jszip";

function formatFileSize(bytes?: number): string {
  if (!bytes || isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface PptxSlide {
  slideNumber: number;
  title: string;
  body: string[];
}

async function parsePptxSlides(arrayBuffer: ArrayBuffer): Promise<PptxSlide[]> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideFiles = Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f));
  
  slideFiles.sort((a, b) => {
    const numA = parseInt(a.match(/slide(\d+)\.xml/)?.[1] || "0", 10);
    const numB = parseInt(b.match(/slide(\d+)\.xml/)?.[1] || "0", 10);
    return numA - numB;
  });

  const parser = new DOMParser();
  const slides: PptxSlide[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const filename = slideFiles[i];
    const xmlText = await zip.files[filename].async("text");
    const doc = parser.parseFromString(xmlText, "application/xml");
    
    const paragraphs: string[] = [];
    const pNodes = doc.getElementsByTagNameNS("*", "p");
    for (let j = 0; j < pNodes.length; j++) {
      const pNode = pNodes[j];
      const tNodes = pNode.getElementsByTagNameNS("*", "t");
      let pText = "";
      for (let k = 0; k < tNodes.length; k++) {
        pText += tNodes[k].textContent || "";
      }
      if (pText.trim()) {
        paragraphs.push(pText.trim());
      }
    }

    slides.push({
      slideNumber: i + 1,
      title: paragraphs[0] || `Slide ${i + 1}`,
      body: paragraphs.slice(1)
    });
  }

  return slides;
}

export interface DocumentPreviewerProps {
  file?: File | null;
  submissionId?: string | number | null;
  fileName?: string;
  fileUrl?: string;
  studentName?: string;
  registerNumber?: string;
  apiBase?: string;
  onClose?: (() => void) | null;
  isEmbedded?: boolean;
}

export default function DocumentPreviewer({
  file = null,
  submissionId = null,
  fileName = "",
  fileUrl = "",
  studentName = "",
  registerNumber = "",
  apiBase = "http://localhost:8000/api",
  onClose = null,
  isEmbedded = false
}: DocumentPreviewerProps): JSX.Element {
  const [resolvedFileName, setResolvedFileName] = useState<string>(fileName || file?.name || "Document");
  const [fileSize, setFileSize] = useState<number>(file?.size || 0);
  const [formatType, setFormatType] = useState<string>("unknown");
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  
  const [pptxSlides, setPptxSlides] = useState<PptxSlide[]>([]);
  const [txtContent, setTxtContent] = useState<string>("");
  const [isPdfMode, setIsPdfMode] = useState<boolean>(false);

  const docxContainerRef = useRef<HTMLDivElement | null>(null);
  const rawArrayBufferRef = useRef<ArrayBuffer | null>(null);

  const cleanApiBase = apiBase.replace(/\/+$/, "");

  const detectFormat = (name: string, mime: string = ""): string => {
    const ext = (name || "").split(".").pop()?.toLowerCase() || "";
    if (ext === "pdf" || mime.includes("pdf")) return "pdf";
    if (ext === "docx" || ext === "doc" || mime.includes("wordprocessingml") || mime.includes("msword")) return "docx";
    if (ext === "pptx" || ext === "ppt" || mime.includes("presentationml") || mime.includes("ms-powerpoint")) return "pptx";
    if (ext === "txt" || mime.includes("text/plain")) return "txt";
    if (["png", "jpg", "jpeg", "webp", "svg"].includes(ext) || mime.startsWith("image/")) return "image";
    return ext || "unknown";
  };

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    const loadDocument = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      setIsPdfMode(false);
      setPptxSlides([]);
      setTxtContent("");

      try {
        if (file instanceof File) {
          setResolvedFileName(file.name);
          setFileSize(file.size);
          const fmt = detectFormat(file.name, file.type);
          setFormatType(fmt);

          createdUrl = URL.createObjectURL(file);
          if (active) setBlobUrl(createdUrl);

          const arrayBuffer = await file.arrayBuffer();
          rawArrayBufferRef.current = arrayBuffer;

          if (fmt === "pdf") {
            setIsPdfMode(true);
          } else if (fmt === "docx") {
            setTimeout(async () => {
              if (docxContainerRef.current && active) {
                docxContainerRef.current.innerHTML = "";
                await renderAsync(arrayBuffer, docxContainerRef.current, undefined, {
                  inWrapper: true,
                  ignoreWidth: false,
                  ignoreHeight: false,
                  renderHeaders: true,
                  renderFooters: true,
                  breakPages: true
                });
              }
            }, 50);
          } else if (fmt === "pptx") {
            try {
              const slides = await parsePptxSlides(arrayBuffer);
              if (active) setPptxSlides(slides);
            } catch (pErr) {
              console.warn("PPTX parsing notice:", pErr);
            }
          } else if (fmt === "txt") {
            const text = await file.text();
            if (active) setTxtContent(text);
          }
          if (active) setIsLoading(false);
          return;
        }

        const subTarget = submissionId || registerNumber;
        let previewEndpoint = "";
        let directFileEndpoint = "";

        if (subTarget) {
          previewEndpoint = `${cleanApiBase}/submissions/${encodeURIComponent(subTarget)}/preview`;
          directFileEndpoint = `${cleanApiBase}/submissions/${encodeURIComponent(subTarget)}/file`;
        } else if (fileUrl) {
          previewEndpoint = fileUrl.startsWith("http") ? fileUrl : `${cleanApiBase}${fileUrl.startsWith("/") ? "" : "/"}${fileUrl}`;
          directFileEndpoint = previewEndpoint;
        } else {
          throw new Error("No document source provided for preview.");
        }

        let res = await fetch(previewEndpoint).catch(() => null);
        if (!res || !res.ok) {
          if (directFileEndpoint && directFileEndpoint !== previewEndpoint) {
            res = await fetch(directFileEndpoint).catch(() => null);
          }
        }

        if (!res || !res.ok) {
          throw new Error(`Failed to load document (${res ? res.status : "Network Error"}).`);
        }

        const disposition = res.headers.get("content-disposition") || "";
        const mimeHeader = res.headers.get("content-type") || "";
        const previewModeHeader = res.headers.get("x-preview-mode") || "";

        let extractedName = fileName;
        const fnMatch = disposition.match(/filename\*?=['"]?(?:UTF-\d['"]*)?([^;\r\n"']*)['"]?/i);
        if (fnMatch && fnMatch[1]) {
          extractedName = decodeURIComponent(fnMatch[1]);
        }
        if (!extractedName && fileUrl) {
          extractedName = fileUrl.split("/").pop()?.split("?")[0] || "Document";
        }

        const fmt = detectFormat(extractedName, mimeHeader);
        if (active) {
          setResolvedFileName(extractedName || "Document");
          setFormatType(fmt);
        }

        const arrayBuffer = await res.arrayBuffer();
        rawArrayBufferRef.current = arrayBuffer;
        if (active) setFileSize(arrayBuffer.byteLength);

        const isPdfStream = mimeHeader.includes("application/pdf") || (previewModeHeader !== "client-native" && fmt === "pdf");

        const blob = new Blob([arrayBuffer], { type: isPdfStream ? "application/pdf" : mimeHeader || "application/octet-stream" });
        createdUrl = URL.createObjectURL(blob);
        if (active) setBlobUrl(createdUrl);

        if (isPdfStream) {
          setIsPdfMode(true);
        } else if (fmt === "docx") {
          setTimeout(async () => {
            if (docxContainerRef.current && active) {
              docxContainerRef.current.innerHTML = "";
              await renderAsync(arrayBuffer, docxContainerRef.current, undefined, {
                inWrapper: true,
                ignoreWidth: false,
                ignoreHeight: false,
                renderHeaders: true,
                renderFooters: true,
                breakPages: true
              });
            }
          }, 50);
        } else if (fmt === "pptx") {
          try {
            const slides = await parsePptxSlides(arrayBuffer);
            if (active) setPptxSlides(slides);
          } catch (pErr) {
            console.warn("PPTX client parsing error:", pErr);
          }
        } else if (fmt === "txt") {
          const decoder = new TextDecoder("utf-8");
          const text = decoder.decode(arrayBuffer);
          if (active) setTxtContent(text);
        }

      } catch (err: any) {
        console.error("[DocumentPreviewer] Error loading document:", err);
        if (active) {
          setErrorMessage(err.message || "Failed to render document preview.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadDocument();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [file, submissionId, fileName, fileUrl, registerNumber, cleanApiBase]);

  const handleDownload = (): void => {
    if (blobUrl) {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = resolvedFileName || "download";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else if (submissionId) {
      window.open(`${cleanApiBase}/submissions/${encodeURIComponent(submissionId)}/file`, "_blank");
    }
  };

  const getFormatBadgeStyle = (): string => {
    switch (formatType) {
      case "pdf":
        return "bg-rose-500/15 text-rose-400 border-rose-500/30";
      case "docx":
        return "bg-blue-500/15 text-blue-400 border-blue-500/30";
      case "pptx":
        return "bg-amber-500/15 text-amber-400 border-amber-500/30";
      case "txt":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
      default:
        return "bg-cyan-500/15 text-cyan-400 border-cyan-500/30";
    }
  };

  const renderViewerStage = (): JSX.Element => {
    if (isLoading) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-300 gap-3">
          <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-xs font-semibold tracking-wide">Loading exact original document...</span>
        </div>
      );
    }

    if (errorMessage) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
          <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-300 space-y-2 mb-4">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <h4 className="text-sm font-bold text-white">Document Preview Error</h4>
            <p className="text-xs text-rose-200">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={handleDownload}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Download Original File</span>
          </button>
        </div>
      );
    }

    if (isPdfMode && blobUrl) {
      return (
        <div className="w-full h-full flex-1 bg-slate-950/60 rounded-xl overflow-hidden relative">
          <iframe
            src={`${blobUrl}#toolbar=1&navpanes=0&view=FitH`}
            className="w-full h-full border-0 rounded-xl bg-slate-900"
            title={resolvedFileName}
          />
        </div>
      );
    }

    if (formatType === "docx") {
      return (
        <div className="w-full h-full flex-1 overflow-y-auto bg-slate-950/40 p-4 md:p-8 rounded-xl docx-stage-wrapper flex justify-center">
          <div 
            ref={docxContainerRef} 
            className="max-w-4xl w-full text-slate-900 shadow-2xl transition-all"
          />
        </div>
      );
    }

    if (formatType === "pptx") {
      return (
        <div className="w-full h-full flex-1 overflow-y-auto bg-slate-950/40 p-4 md:p-6 rounded-xl space-y-6">
          <div className="flex items-center justify-between bg-amber-950/30 border border-amber-500/20 px-4 py-3 rounded-2xl">
            <div className="flex items-center gap-2.5 text-xs text-amber-200">
              <Presentation className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Native PowerPoint Presentation ({pptxSlides.length} Slide{pptxSlides.length !== 1 ? "s" : ""})</span>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Original PPTX</span>
            </button>
          </div>

          {pptxSlides.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 max-w-4xl mx-auto">
              {pptxSlides.map((slide) => (
                <div 
                  key={slide.slideNumber}
                  className="aspect-video w-full rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-black border border-white/10 p-6 md:p-8 shadow-2xl flex flex-col justify-between relative overflow-hidden group hover:border-amber-400/40 transition-all"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <h3 className="text-lg md:text-xl font-bold text-white tracking-tight">
                        {slide.title}
                      </h3>
                      <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">
                        Slide {slide.slideNumber}
                      </span>
                    </div>

                    <div className="space-y-2 text-sm text-slate-300 leading-relaxed font-sans">
                      {slide.body.map((para, pIdx) => (
                        <p key={pIdx} className="flex items-start gap-2">
                          <span className="text-amber-400 font-bold text-xs mt-1">•</span>
                          <span>{para}</span>
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/5 flex items-center justify-between text-[10px] text-slate-300">
                    <span>{resolvedFileName}</span>
                    <span>EvaluX AI Presentation Inspector</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-12 text-center text-slate-300 space-y-3">
              <Presentation className="w-12 h-12 text-amber-400/80 mx-auto" />
              <p className="text-sm font-semibold text-white">{resolvedFileName}</p>
              <p className="text-xs text-slate-300 max-w-xs">
                Ready for full slide presentation inspection. Tap download to run with animations in Microsoft PowerPoint.
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="mt-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <Download className="w-4 h-4" />
                <span>Open in PowerPoint</span>
              </button>
            </div>
          )}
        </div>
      );
    }

    if (formatType === "txt") {
      return (
        <div className="w-full h-full flex-1 overflow-y-auto bg-slate-950/60 p-4 md:p-6 rounded-xl">
          <pre className="whitespace-pre-wrap break-words font-mono text-xs md:text-sm leading-relaxed text-slate-200 bg-black/40 p-6 rounded-2xl border border-white/10 shadow-inner max-w-4xl mx-auto">
            {txtContent}
          </pre>
        </div>
      );
    }

    if (formatType === "image" && blobUrl) {
      return (
        <div className="w-full h-full flex-1 flex items-center justify-center p-4 bg-slate-950/40 rounded-xl overflow-auto">
          <img
            src={blobUrl}
            alt={resolvedFileName}
            className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
          />
        </div>
      );
    }

    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-300 space-y-3">
        <FileText className="w-12 h-12 text-cyan-400 mx-auto" />
        <h4 className="text-sm font-bold text-white">{resolvedFileName}</h4>
        <p className="text-xs text-slate-300">Binary document preview ready.</p>
        <button
          type="button"
          onClick={handleDownload}
          className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
        >
          <Download className="w-4 h-4" />
          <span>Download Original File</span>
        </button>
      </div>
    );
  };

  if (isEmbedded) {
    return (
      <div className="w-full h-full flex flex-col bg-slate-950/80 rounded-2xl overflow-hidden border border-white/10 shadow-xl font-sans">
        <div className="px-4 py-3 bg-black/40 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getFormatBadgeStyle()}`}>
              {formatType}
            </span>
            <span className="text-xs font-bold text-white truncate max-w-xs md:max-w-md">
              {resolvedFileName}
            </span>
            {fileSize > 0 && (
              <span className="text-[10px] text-slate-300 font-mono hidden sm:inline">
                ({formatFileSize(fileSize)})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="px-2.5 py-1 text-xs rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-all inline-flex items-center gap-1.5 cursor-pointer"
              title="Open or Download Original File"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Download</span>
            </button>
          </div>
        </div>

        <div className="flex-1 p-2 min-h-0 flex flex-col">
          {renderViewerStage()}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/75 backdrop-blur-md animate-fade-in font-sans">
      <div 
        onClick={(e) => e.stopPropagation()}
        className={`liquid-card-dark rounded-3xl flex flex-col overflow-hidden border border-white/20 shadow-[0_32px_90px_rgba(0,0,0,0.8),0_0_40px_rgba(6,182,212,0.15),inset_0_1.5px_2px_rgba(255,255,255,0.3)] transition-all duration-300 ${
          isFullscreen 
            ? "fixed inset-2 sm:inset-4 w-[calc(100vw-16px)] sm:w-[calc(100vw-32px)] h-[calc(100dvh-16px)] sm:h-[calc(100dvh-32px)] max-h-none"
            : "w-full max-w-5xl h-[88vh] max-h-[920px]"
        }`}
      >
        <div className="px-5 py-3.5 bg-black/40 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border ${getFormatBadgeStyle()}`}>
              {formatType}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white tracking-tight truncate max-w-xs md:max-w-lg">
                  {resolvedFileName}
                </h3>
              </div>
              <p className="text-[11px] text-slate-300 font-medium">
                {studentName ? `${studentName} (${registerNumber})` : "Student Document Inspection"} • {formatFileSize(fileSize) || "Original Binary"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/10 hover:bg-cyan-500/20 text-slate-200 hover:text-cyan-300 border border-white/10 transition-all inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Open / Download Original File"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Original File</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen(prev => !prev)}
              className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-white border border-rose-500/30 flex items-center justify-center transition-colors cursor-pointer"
                title="Close Document Viewer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 p-3 md:p-4 min-h-0 flex flex-col overflow-hidden">
          {renderViewerStage()}
        </div>
      </div>
    </div>
  );
}
