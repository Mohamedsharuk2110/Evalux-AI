import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FileText,
  Download,
  X,
  Eye,
  Maximize2,
  Minimize2,
  RefreshCw,
  AlertCircle,
  Sparkles,
  Presentation,
  Highlighter,
  ChevronRight,
  Info,
} from 'lucide-react';
import { renderAsync } from 'docx-preview';
import JSZip from 'jszip';
import { authFetch, resolvePythonApiBase } from '../utils/authFetch';

function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function parsePptxSlides(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideFiles = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));

  slideFiles.sort((a, b) => {
    const numA = parseInt(a.match(/slide(\d+)\.xml/)?.[1] || '0', 10);
    const numB = parseInt(b.match(/slide(\d+)\.xml/)?.[1] || '0', 10);
    return numA - numB;
  });

  const parser = new DOMParser();
  const slides = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const filename = slideFiles[i];
    const xmlText = await zip.files[filename].async('text');
    const doc = parser.parseFromString(xmlText, 'application/xml');

    const paragraphs = [];
    const pNodes = doc.getElementsByTagNameNS('*', 'p');
    for (let j = 0; j < pNodes.length; j++) {
      const pNode = pNodes[j];
      const tNodes = pNode.getElementsByTagNameNS('*', 't');
      let pText = '';
      for (let k = 0; k < tNodes.length; k++) {
        pText += tNodes[k].textContent || '';
      }
      if (pText.trim()) {
        paragraphs.push(pText.trim());
      }
    }

    slides.push({
      slideNumber: i + 1,
      title: paragraphs[0] || `Slide ${i + 1}`,
      body: paragraphs.slice(1),
    });
  }

  return slides;
}

function getEffectiveUserRole(explicitRole) {
  if (explicitRole) return String(explicitRole).toUpperCase();
  try {
    const saved = localStorage.getItem('evalux_user');
    if (saved) {
      const parsed = JSON.parse(saved);
      return String(parsed?.role || '').toUpperCase();
    }
  } catch {
    // ignore storage failures
  }
  return '';
}

function splitTextWithHighlights(text, highlights = []) {
  if (!text || !Array.isArray(highlights) || highlights.length === 0) {
    return [{ type: 'text', value: text || '' }];
  }

  const validSpans = [];
  for (const hl of highlights) {
    let s = typeof hl.start_offset === 'number' ? hl.start_offset : -1;
    let e = typeof hl.end_offset === 'number' ? hl.end_offset : -1;
    if ((s < 0 || e <= s || e > text.length) && hl.text) {
      const idx = text.indexOf(hl.text);
      if (idx !== -1) {
        s = idx;
        e = idx + hl.text.length;
      }
    }
    if (s >= 0 && e > s && e <= text.length) {
      validSpans.push({ start: s, end: e, hl });
    }
  }

  if (validSpans.length === 0) {
    return [{ type: 'text', value: text }];
  }

  validSpans.sort((a, b) => a.start - b.start);
  const nonOverlapping = [];
  let lastEnd = 0;
  for (const span of validSpans) {
    if (span.start < lastEnd) continue;
    nonOverlapping.push(span);
    lastEnd = span.end;
  }

  const segments = [];
  let cursor = 0;
  for (const span of nonOverlapping) {
    if (span.start > cursor) {
      segments.push({ type: 'text', value: text.slice(cursor, span.start) });
    }
    segments.push({ type: 'mark', value: text.slice(span.start, span.end), hl: span.hl });
    cursor = span.end;
  }
  if (cursor < text.length) {
    segments.push({ type: 'text', value: text.slice(cursor) });
  }
  return segments;
}

export default function DocumentPreviewer({
  file = null,
  submissionId = null,
  fileName = '',
  fileUrl = '',
  studentName = '',
  registerNumber = '',
  userRole = '',
  apiBase = '/api',
  onClose = null,
  isEmbedded = false,
}) {
  const effectiveRole = getEffectiveUserRole(userRole);
  const canInspectHighlights =
    !(file instanceof File) &&
    Boolean(submissionId) &&
    ['MENTOR', 'HOD', 'ADMIN'].includes(effectiveRole);

  const [viewMode, setViewMode] = useState(canInspectHighlights ? 'highlighted' : 'original');
  const [resolvedFileName, setResolvedFileName] = useState(fileName || file?.name || 'Document');
  const [fileSize, setFileSize] = useState(file?.size || 0);
  const [formatType, setFormatType] = useState('unknown');
  const [blobUrl, setBlobUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [highlightManifest, setHighlightManifest] = useState(null);
  const [highlightLoading, setHighlightLoading] = useState(false);
  const [highlightError, setHighlightError] = useState(null);
  const [highlightedBlobUrl, setHighlightedBlobUrl] = useState(null);
  const [activeHighlightId, setActiveHighlightId] = useState(null);
  const [pdfPageAnchor, setPdfPageAnchor] = useState(1);
  const [isDownloadingHighlighted, setIsDownloadingHighlighted] = useState(false);

  const [pptxSlides, setPptxSlides] = useState([]);
  const [txtContent, setTxtContent] = useState('');
  const [isPdfMode, setIsPdfMode] = useState(false);

  const docxOriginalContainerRef = useRef(null);
  const docxHighlightedContainerRef = useRef(null);
  const stageScrollRef = useRef(null);
  const prevViewModeRef = useRef(viewMode);
  const openerFocusRef = useRef(null);

  const cleanApiBase = resolvePythonApiBase(apiBase);

  const detectFormat = (name, mime = '') => {
    const ext = (name || '').split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf' || mime.includes('pdf')) return 'pdf';
    if (ext === 'docx' || ext === 'doc' || mime.includes('wordprocessingml') || mime.includes('msword')) return 'docx';
    if (ext === 'pptx' || ext === 'ppt' || mime.includes('presentationml') || mime.includes('ms-powerpoint')) return 'pptx';
    if (ext === 'txt' || mime.includes('text/plain')) return 'txt';
    if (['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext) || mime.startsWith('image/')) return 'image';
    return ext || 'unknown';
  };

  useEffect(() => {
    if (isEmbedded || !onClose) return;
    openerFocusRef.current = document.activeElement;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (openerFocusRef.current && typeof openerFocusRef.current.focus === 'function') {
        try {
          openerFocusRef.current.focus();
        } catch {
          // ignore unmounted target
        }
      }
    };
  }, [isEmbedded, onClose]);

  useEffect(() => {
    setViewMode(canInspectHighlights ? 'highlighted' : 'original');
  }, [canInspectHighlights, submissionId]);

  const loadOriginalDocument = useCallback(async (signalObj) => {
    setIsLoading(true);
    setErrorMessage(null);
    setIsPdfMode(false);
    setPptxSlides([]);
    setTxtContent('');

    try {
      if (file instanceof File) {
        setResolvedFileName(file.name);
        setFileSize(file.size);
        const fmt = detectFormat(file.name, file.type);
        setFormatType(fmt);

        const createdUrl = URL.createObjectURL(file);
        if (signalObj.active) setBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });

        const arrayBuffer = await file.arrayBuffer();
        if (!signalObj.active) return;

        if (fmt === 'pdf') {
          setIsPdfMode(true);
        } else if (fmt === 'docx') {
          setTimeout(async () => {
            if (docxOriginalContainerRef.current && signalObj.active) {
              docxOriginalContainerRef.current.innerHTML = '';
              await renderAsync(arrayBuffer, docxOriginalContainerRef.current, null, {
                inWrapper: true,
                ignoreWidth: false,
                ignoreHeight: false,
                renderHeaders: true,
                renderFooters: true,
                breakPages: true,
              });
            }
          }, 50);
        } else if (fmt === 'pptx') {
          try {
            const slides = await parsePptxSlides(arrayBuffer);
            if (signalObj.active) setPptxSlides(slides);
          } catch (pErr) {
            console.warn('PPTX parsing notice:', pErr);
          }
        } else if (fmt === 'txt') {
          const text = await file.text();
          if (signalObj.active) setTxtContent(text);
        }
        if (signalObj.active) setIsLoading(false);
        return;
      }

      const subTarget = submissionId || registerNumber;
      let previewEndpoint = '';
      let directFileEndpoint = '';

      if (subTarget) {
        previewEndpoint = `${cleanApiBase}/submissions/${encodeURIComponent(subTarget)}/preview`;
        directFileEndpoint = `${cleanApiBase}/submissions/${encodeURIComponent(subTarget)}/file`;
      } else if (fileUrl) {
        previewEndpoint = fileUrl.startsWith('http')
          ? fileUrl
          : `${cleanApiBase.replace(/\/api$/, '')}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
        directFileEndpoint = previewEndpoint;
      } else {
        throw new Error('No document source provided for preview.');
      }

      let res = await authFetch(previewEndpoint).catch(() => null);
      if (!res || !res.ok) {
        if (directFileEndpoint && directFileEndpoint !== previewEndpoint) {
          res = await authFetch(directFileEndpoint).catch(() => null);
        }
      }

      if (!res || !res.ok) {
        throw new Error(`Failed to load document (${res ? res.status : 'Network Error'}).`);
      }

      const disposition = res.headers.get('content-disposition') || '';
      const mimeHeader = res.headers.get('content-type') || '';

      let extractedName = fileName;
      const fnMatch = disposition.match(/filename\*?=['"]?(?:UTF-\d['"]*)?([^;\r\n"']*)['"]?/i);
      if (fnMatch && fnMatch[1]) {
        extractedName = decodeURIComponent(fnMatch[1]);
      }

      const finalName = extractedName || resolvedFileName || 'Submitted_Document';
      if (signalObj.active) setResolvedFileName(finalName);

      const arrayBuffer = await res.arrayBuffer();
      if (!signalObj.active) return;

      setFileSize(arrayBuffer.byteLength);

      const detectedFmt = mimeHeader.includes('application/pdf') ? 'pdf' : detectFormat(finalName, mimeHeader);
      if (signalObj.active) setFormatType(detectedFmt);

      const blob = new Blob([arrayBuffer], { type: mimeHeader || 'application/octet-stream' });
      const createdUrl = URL.createObjectURL(blob);
      if (signalObj.active) {
        setBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });
      }

      if (detectedFmt === 'pdf') {
        if (signalObj.active) setIsPdfMode(true);
      } else if (detectedFmt === 'docx') {
        setTimeout(async () => {
          if (docxOriginalContainerRef.current && signalObj.active) {
            docxOriginalContainerRef.current.innerHTML = '';
            try {
              await renderAsync(arrayBuffer, docxOriginalContainerRef.current, null, {
                inWrapper: true,
                ignoreWidth: false,
                ignoreHeight: false,
                renderHeaders: true,
                renderFooters: true,
                breakPages: true,
              });
            } catch (docxErr) {
              console.error('docx-preview render error:', docxErr);
            }
          }
        }, 60);
      } else if (detectedFmt === 'pptx') {
        try {
          const slides = await parsePptxSlides(arrayBuffer);
          if (signalObj.active) setPptxSlides(slides);
        } catch (pptxErr) {
          console.warn('PPTX parse warning:', pptxErr);
        }
      } else if (detectedFmt === 'txt') {
        const decoder = new TextDecoder('utf-8');
        if (signalObj.active) setTxtContent(decoder.decode(arrayBuffer));
      }
    } catch (err) {
      console.error('[DocumentPreviewer] Error loading document:', err);
      if (signalObj.active) {
        setErrorMessage(err.message || 'Failed to render document preview.');
      }
    } finally {
      if (signalObj.active) setIsLoading(false);
    }
  }, [file, submissionId, fileName, fileUrl, registerNumber, cleanApiBase]);

  useEffect(() => {
    const signalObj = { active: true };
    loadOriginalDocument(signalObj);
    return () => {
      signalObj.active = false;
    };
  }, [loadOriginalDocument]);

  useEffect(() => {
    if (prevViewModeRef.current !== viewMode && viewMode === 'original' && formatType === 'docx' && blobUrl) {
      fetch(blobUrl)
        .then((r) => r.arrayBuffer())
        .then((buf) => {
          if (docxOriginalContainerRef.current) {
            docxOriginalContainerRef.current.innerHTML = '';
            return renderAsync(buf, docxOriginalContainerRef.current, null, {
              inWrapper: true,
              ignoreWidth: false,
              ignoreHeight: false,
              renderHeaders: true,
              renderFooters: true,
              breakPages: true,
            });
          }
        })
        .catch(() => {});
    }
    prevViewModeRef.current = viewMode;
  }, [viewMode, formatType, blobUrl]);

  const loadHighlights = useCallback(
    async (forceRegenerate = false) => {
      if (!canInspectHighlights || !submissionId) return;
      setHighlightLoading(true);
      setHighlightError(null);

      try {
        const endpoint = forceRegenerate
          ? `${cleanApiBase}/submissions/${encodeURIComponent(submissionId)}/generate-highlights?force=true`
          : `${cleanApiBase}/submissions/${encodeURIComponent(submissionId)}/highlighted-preview`;

        const res = await authFetch(endpoint, {
          method: forceRegenerate ? 'POST' : 'GET',
        });

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(`Unexpected response from highlight engine (${res.status}).`);
        }

        const manifest = await res.json();
        if (!res.ok) {
          throw new Error(manifest.detail || manifest.error || `Highlight generation failed (${res.status}).`);
        }

        setHighlightManifest(manifest);
        if (Array.isArray(manifest.highlights) && manifest.highlights.length > 0) {
          setActiveHighlightId(manifest.highlights[0].id);
          if (manifest.highlights[0].page) {
            setPdfPageAnchor(manifest.highlights[0].page);
          }
        }

        if (manifest.preview_mode === 'pdf' || manifest.artifact_ext === 'docx') {
          const binRes = await authFetch(
            `${cleanApiBase}/submissions/${encodeURIComponent(submissionId)}/highlighted-preview?asset=file`
          );
          if (binRes.ok) {
            const binBuf = await binRes.arrayBuffer();
            const binMime = binRes.headers.get('content-type') || manifest.artifact_mime || 'application/pdf';
            const hlBlob = new Blob([binBuf], { type: binMime });
            const hlUrl = URL.createObjectURL(hlBlob);
            setHighlightedBlobUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return hlUrl;
            });

            if (manifest.preview_mode !== 'pdf' && manifest.artifact_ext === 'docx') {
              setTimeout(async () => {
                if (docxHighlightedContainerRef.current) {
                  docxHighlightedContainerRef.current.innerHTML = '';
                  try {
                    await renderAsync(binBuf, docxHighlightedContainerRef.current, null, {
                      inWrapper: true,
                      ignoreWidth: false,
                      ignoreHeight: false,
                      renderHeaders: true,
                      renderFooters: true,
                      breakPages: true,
                    });
                  } catch (e) {
                    console.warn('Highlighted DOCX render note:', e);
                  }
                }
              }, 80);
            }
          }
        }
      } catch (err) {
        setHighlightError(err.message || 'Unable to load evidence highlights.');
      } finally {
        setHighlightLoading(false);
      }
    },
    [canInspectHighlights, submissionId, cleanApiBase]
  );

  useEffect(() => {
    if (canInspectHighlights && submissionId) {
      loadHighlights(false);
    }
  }, [canInspectHighlights, submissionId, loadHighlights]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      if (highlightedBlobUrl) URL.revokeObjectURL(highlightedBlobUrl);
    };
  }, [blobUrl, highlightedBlobUrl]);

  const handleJumpToHighlight = (hl) => {
    if (!hl) return;
    setActiveHighlightId(hl.id);
    if (hl.page) {
      setPdfPageAnchor(hl.page);
    }

    const directAnchor = document.getElementById(`hl-anchor-${hl.id}`);
    if (directAnchor) {
      directAnchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (docxHighlightedContainerRef.current && hl.text) {
      const needle = hl.text.slice(0, 48).toLowerCase();
      const candidates = docxHighlightedContainerRef.current.querySelectorAll('p, td, span');
      for (const el of candidates) {
        if ((el.textContent || '').toLowerCase().includes(needle)) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    }
  };

  const handleDownloadOriginal = async () => {
    if (blobUrl) {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = resolvedFileName || 'document';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    if (submissionId) {
      try {
        const res = await authFetch(`${cleanApiBase}/submissions/${encodeURIComponent(submissionId)}/file`);
        if (!res.ok) return;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = resolvedFileName || 'document';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (e) {
        console.error('Original download error:', e);
      }
    }
  };

  const handleDownloadHighlighted = async () => {
    if (!submissionId || isDownloadingHighlighted) return;
    setIsDownloadingHighlighted(true);
    try {
      const res = await authFetch(
        `${cleanApiBase}/submissions/${encodeURIComponent(submissionId)}/download-highlighted`
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `Download failed (${res.status})`);
      }
      const disp = res.headers.get('content-disposition') || '';
      const fnMatch = disp.match(/filename\*?=['"]?(?:UTF-\d['"]*)?([^;\r\n"']*)['"]?/i);
      const dlName =
        (fnMatch && fnMatch[1] ? decodeURIComponent(fnMatch[1]) : '') ||
        highlightManifest?.download_filename ||
        `${resolvedFileName}_Highlighted`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dlName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setHighlightError(err.message || 'Unable to download highlighted document.');
    } finally {
      setIsDownloadingHighlighted(false);
    }
  };

  const getFormatBadgeStyle = () => {
    switch (formatType) {
      case 'pdf':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'docx':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'pptx':
        return 'bg-amber-50 text-amber-900 border-amber-200';
      case 'txt':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      default:
        return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    }
  };

  const activeHighlight =
    Array.isArray(highlightManifest?.highlights) && activeHighlightId
      ? highlightManifest.highlights.find((h) => h.id === activeHighlightId) || null
      : null;

  const renderHighlightedStage = () => {
    if (highlightLoading) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-[#334155] gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
          <span className="text-xs font-semibold tracking-wide text-center text-[#1E293B]">
            Extracting rubric-aligned evidence highlights...
          </span>
        </div>
      );
    }

    if (highlightError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto space-y-4">
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2 shadow-xs">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h4 className="text-sm font-bold text-[#090D16]">Highlights Unavailable</h4>
            <p className="text-xs text-rose-800 break-words">{highlightError}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => loadHighlights(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl btn-indigo text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry Highlights</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('original')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[#090D16] text-xs font-bold inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Eye className="w-4 h-4 text-indigo-600" />
              <span>View Original File</span>
            </button>
          </div>
        </div>
      );
    }

    if (!highlightManifest) {
      return null;
    }

    const highlights = Array.isArray(highlightManifest.highlights) ? highlightManifest.highlights : [];

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
        {/* Clickable Light Glass Evidence Strip */}
        {highlights.length > 0 && (
          <div className="shrink-0 glass-nested rounded-2xl p-2.5 sm:p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-[11px] font-bold text-indigo-800">
                <Highlighter className="w-3.5 h-3.5 text-indigo-600" />
                <span>{highlights.length} Rubric Evidence Passages Highlighted</span>
              </div>
              <span className="text-[10px] font-medium text-[#334155]">
                Evidence inspection aid only — marks are unchanged
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {highlights.map((hl, idx) => {
                const isSelected = hl.id === activeHighlightId;
                return (
                  <button
                    key={hl.id}
                    type="button"
                    onClick={() => handleJumpToHighlight(hl)}
                    data-testid={`highlight-chip-${hl.id}`}
                    className={`min-h-[44px] shrink-0 px-3 py-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? 'bg-indigo-50/95 border-indigo-400 text-[#090D16] shadow-xs ring-1 ring-indigo-300'
                        : 'bg-white/80 hover:bg-white border-slate-200/85 text-[#1E293B]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        hl.color === 'cyan' ? 'bg-cyan-600' : 'bg-amber-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 text-[#090D16]">
                        <span>#{idx + 1} {hl.rubric}</span>
                        {typeof hl.weight === 'number' && (
                          <span className="text-[10px] font-mono text-indigo-700 font-bold">({hl.weight}m)</span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#334155] font-mono whitespace-nowrap">
                        {hl.page ? `Page ${hl.page}` : hl.slide_number ? `Slide ${hl.slide_number}` : `Passage ${idx + 1}`}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                  </button>
                );
              })}
            </div>

            {activeHighlight && (
              <div className="p-2.5 rounded-xl bg-white/85 border border-indigo-200/80 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-indigo-800">
                    {activeHighlight.rubric}
                    {typeof activeHighlight.weight === 'number' ? ` • Max ${activeHighlight.weight} Marks` : ''}
                  </span>
                  {activeHighlight.note && (
                    <span className="text-[11px] text-[#334155] font-medium">{activeHighlight.note}</span>
                  )}
                </div>
                <p className="text-[#090D16] text-[11px] leading-relaxed break-words font-medium">
                  "{activeHighlight.text}"
                </p>
              </div>
            )}
          </div>
        )}

        {highlightManifest.fallback_notice && (
          <div className="shrink-0 flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50/90 border border-amber-300/80 text-amber-950 text-[11px] font-medium">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span className="break-words">{highlightManifest.fallback_notice}</span>
          </div>
        )}

        {/* White Paper Canvas Stage with Preserved Yellow Rubric Highlights */}
        <div ref={stageScrollRef} className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white">
          {highlightManifest.preview_mode === 'pdf' && highlightedBlobUrl ? (
            <div className="w-full h-full flex-1 bg-white overflow-hidden">
              <iframe
                key={`${highlightedBlobUrl}-p${pdfPageAnchor}`}
                src={`${highlightedBlobUrl}#page=${pdfPageAnchor}&toolbar=1&navpanes=0&view=FitH`}
                className="w-full h-full border-0 bg-white"
                title={`Highlighted ${resolvedFileName}`}
              />
            </div>
          ) : highlightManifest.artifact_ext === 'docx' && highlightedBlobUrl ? (
            <div className="w-full h-full flex-1 overflow-y-auto bg-slate-100/80 p-3 sm:p-6 docx-stage-wrapper flex justify-center">
              <div
                ref={docxHighlightedContainerRef}
                className="max-w-4xl w-full text-slate-900 bg-white shadow-md rounded-lg"
              />
            </div>
          ) : Array.isArray(highlightManifest.slides) && highlightManifest.slides.length > 0 ? (
            <div className="w-full h-full flex-1 overflow-y-auto bg-slate-100/70 p-3 sm:p-5 space-y-4">
              {highlightManifest.slides.map((slide) => {
                const slideHls = highlights.filter((h) => h.slide_number === slide.slide_number);
                return (
                  <div
                    key={slide.slide_number}
                    id={slideHls[0] ? `hl-anchor-${slideHls[0].id}` : undefined}
                    className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-3 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <span className="text-xs font-extrabold text-indigo-700 uppercase tracking-wider">
                        Slide {slide.slide_number}
                      </span>
                      {slideHls.length > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          {slideHls.length} Evidence Match{slideHls.length > 1 ? 'es' : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm text-[#1E293B] leading-relaxed whitespace-pre-wrap break-words font-sans">
                      {splitTextWithHighlights(slide.text, slideHls).map((seg, i) =>
                        seg.type === 'mark' ? (
                          <mark
                            key={i}
                            id={`hl-anchor-${seg.hl.id}`}
                            className="bg-yellow-300/90 text-[#090D16] px-1 py-0.5 rounded font-semibold"
                            title={`${seg.hl.rubric}: ${seg.hl.note || ''}`}
                          >
                            {seg.value}
                          </mark>
                        ) : (
                          <React.Fragment key={i}>{seg.value}</React.Fragment>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="w-full h-full flex-1 overflow-y-auto bg-slate-50/70 p-3 sm:p-5">
              <pre className="whitespace-pre-wrap break-words font-mono text-xs sm:text-sm leading-relaxed text-[#090D16] bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 max-w-4xl mx-auto shadow-xs">
                {splitTextWithHighlights(highlightManifest.text || txtContent, highlights).map((seg, i) =>
                  seg.type === 'mark' ? (
                    <mark
                      key={i}
                      id={`hl-anchor-${seg.hl.id}`}
                      className={`px-1 py-0.5 rounded font-bold text-[#090D16] ${
                        seg.hl.color === 'cyan' ? 'bg-cyan-200' : 'bg-yellow-300'
                      }`}
                      title={`${seg.hl.rubric} (${seg.hl.weight}m): ${seg.hl.note || ''}`}
                    >
                      {seg.value}
                    </mark>
                  ) : (
                    <React.Fragment key={i}>{seg.value}</React.Fragment>
                  )
                )}
              </pre>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderOriginalStage = () => {
    if (isLoading) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-[#334155] gap-3">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
          <span className="text-xs font-semibold tracking-wide text-[#1E293B]">Loading exact original document...</span>
        </div>
      );
    }

    if (errorMessage) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2 mb-4 shadow-xs">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
            <h4 className="text-sm font-bold text-[#090D16]">Document Preview Error</h4>
            <p className="text-xs text-rose-800 break-words">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={handleDownloadOriginal}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[#090D16] text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Download className="w-4 h-4 text-indigo-600" />
            <span>Download Original File</span>
          </button>
        </div>
      );
    }

    if (isPdfMode && blobUrl) {
      return (
        <div className="w-full h-full flex-1 bg-white rounded-xl border border-slate-200/80 overflow-hidden relative">
          <iframe
            src={`${blobUrl}#toolbar=1&navpanes=0&view=FitH`}
            className="w-full h-full border-0 bg-white"
            title={resolvedFileName}
          />
        </div>
      );
    }

    if (formatType === 'docx') {
      return (
        <div className="w-full h-full flex-1 overflow-y-auto bg-slate-100/80 p-3 sm:p-6 rounded-xl border border-slate-200/80 docx-stage-wrapper flex justify-center">
          <div ref={docxOriginalContainerRef} className="max-w-4xl w-full text-slate-900 bg-white shadow-md rounded-lg transition-all" />
        </div>
      );
    }

    if (formatType === 'pptx') {
      return (
        <div className="w-full h-full flex-1 overflow-y-auto bg-slate-100/70 p-3 sm:p-6 rounded-xl border border-slate-200/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/90 border border-amber-200 px-4 py-3 rounded-2xl">
            <div className="flex items-center gap-2 text-xs text-amber-950 font-semibold">
              <Presentation className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Native PowerPoint ({pptxSlides.length} Slide{pptxSlides.length !== 1 ? 's' : ''})
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadOriginal}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Original PPTX</span>
            </button>
          </div>

          {pptxSlides.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 max-w-4xl mx-auto">
              {pptxSlides.map((slide) => (
                <div
                  key={slide.slideNumber}
                  className="w-full rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-[#090D16] break-words">{slide.title}</h3>
                      <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[#334155] shrink-0">
                        Slide {slide.slideNumber}
                      </span>
                    </div>
                    <div className="space-y-2 text-xs sm:text-sm text-[#1E293B] leading-relaxed">
                      {slide.body.map((para, pIdx) => (
                        <p key={pIdx} className="break-words">
                          {para}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-10 text-center text-[#334155] space-y-3">
              <Presentation className="w-10 h-10 text-amber-600 mx-auto" />
              <p className="text-sm font-semibold text-[#090D16] break-all">{resolvedFileName}</p>
              <button
                type="button"
                onClick={handleDownloadOriginal}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PPTX</span>
              </button>
            </div>
          )}
        </div>
      );
    }

    if (formatType === 'txt') {
      return (
        <div className="w-full h-full flex-1 overflow-y-auto bg-slate-50/80 p-3 sm:p-6 rounded-xl border border-slate-200/80">
          <pre className="whitespace-pre-wrap break-words font-mono text-xs sm:text-sm leading-relaxed text-[#090D16] bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs max-w-4xl mx-auto">
            {txtContent}
          </pre>
        </div>
      );
    }

    if (formatType === 'image' && blobUrl) {
      return (
        <div className="w-full h-full flex-1 flex items-center justify-center p-4 bg-white rounded-xl border border-slate-200/80 overflow-auto">
          <img
            src={blobUrl}
            alt={resolvedFileName}
            className="max-w-full max-h-full object-contain rounded-xl shadow-md"
          />
        </div>
      );
    }

    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#334155] space-y-3 bg-white rounded-xl border border-slate-200/80">
        <FileText className="w-12 h-12 text-indigo-600" />
        <p className="text-sm font-bold text-[#090D16] break-all">{resolvedFileName}</p>
        <button
          type="button"
          onClick={handleDownloadOriginal}
          className="min-h-[44px] px-4 py-2 rounded-xl btn-indigo text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Download Original File</span>
        </button>
      </div>
    );
  };

  const renderActiveStage = () => {
    if (canInspectHighlights && viewMode === 'highlighted') {
      return renderHighlightedStage();
    }
    return renderOriginalStage();
  };

  if (isEmbedded) {
    return (
      <div className="w-full h-full flex flex-col min-h-[420px] glass-strong overflow-hidden">
        <div className="px-3 sm:px-4 py-2.5 bg-white/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${getFormatBadgeStyle()}`}>
              {formatType}
            </span>
            <span className="text-xs font-semibold text-[#090D16] truncate max-w-[180px] sm:max-w-[260px]">
              {resolvedFileName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canInspectHighlights && (
              <div className="inline-flex p-0.5 rounded-xl bg-slate-200/60 border border-slate-300/60">
                <button
                  type="button"
                  onClick={() => setViewMode('highlighted')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    viewMode === 'highlighted' ? 'bg-white text-indigo-700 shadow-xs' : 'text-[#334155] hover:text-[#090D16]'
                  }`}
                >
                  Highlighted Points
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('original')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    viewMode === 'original' ? 'bg-white text-[#090D16] shadow-xs' : 'text-[#334155] hover:text-[#090D16]'
                  }`}
                >
                  Original File
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleDownloadOriginal}
              className="min-h-[44px] px-3 py-1.5 text-xs rounded-lg bg-white/85 hover:bg-white border border-slate-200 text-[#090D16] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Download</span>
            </button>
          </div>
        </div>
        <div className="flex-1 p-2 min-h-0 flex flex-col overflow-hidden">{renderActiveStage()}</div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={resolvedFileName}
      onClick={onClose || undefined}
      className="fixed inset-0 z-[10000] flex items-end md:items-center justify-center p-2 md:p-6 pb-[max(8px,env(safe-area-inset-bottom))] bg-slate-900/25 backdrop-blur-md animate-fade-in font-sans"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`glass-strong flex flex-col overflow-hidden transition-all duration-300 ${
          isFullscreen
            ? 'fixed inset-2 md:inset-4 w-auto max-w-none h-[calc(100dvh-16px)] md:h-[calc(100dvh-32px)] rounded-2xl'
            : 'w-full max-w-5xl h-[88dvh] max-h-[88dvh] md:max-h-[900px] rounded-t-[24px] rounded-b-[20px] md:rounded-3xl'
        }`}
      >
        {/* Sticky Light Glass Header Toolbar */}
        <div className="px-3.5 sm:px-5 py-3 bg-white/70 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-start sm:items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border shrink-0 ${getFormatBadgeStyle()}`}>
                {formatType}
              </span>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-[#090D16] tracking-tight break-all sm:truncate sm:max-w-md">
                  {resolvedFileName}
                </h3>
                <p className="text-[11px] text-[#334155] font-medium truncate">
                  {studentName ? `${studentName} (${registerNumber})` : 'Document Inspection'} •{' '}
                  {formatFileSize(fileSize) || 'Original Binary'}
                </p>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Document Viewer"
                className="sm:hidden min-w-[44px] min-h-[44px] rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Responsive Toolbar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canInspectHighlights && (
              <div
                role="tablist"
                aria-label="Document Preview Mode"
                className="inline-flex p-0.5 rounded-xl bg-slate-200/65 border border-slate-300/65"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'highlighted'}
                  onClick={() => setViewMode('highlighted')}
                  data-testid="toggle-highlighted-mode"
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    viewMode === 'highlighted'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-[#334155] hover:text-[#090D16]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Highlighted Points</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'original'}
                  onClick={() => setViewMode('original')}
                  data-testid="toggle-original-mode"
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    viewMode === 'original'
                      ? 'bg-white text-[#090D16] shadow-xs'
                      : 'text-[#334155] hover:text-[#090D16]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Original File</span>
                </button>
              </div>
            )}

            {canInspectHighlights && highlightManifest && (
              <button
                type="button"
                disabled={isDownloadingHighlighted}
                onClick={handleDownloadHighlighted}
                data-testid="download-highlighted-btn"
                className="min-h-[44px] px-3.5 py-1.5 text-xs font-bold rounded-xl btn-indigo text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
              >
                {isDownloadingHighlighted ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Download Highlighted File</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadOriginal}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/85 hover:bg-white text-[#090D16] border border-slate-200 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              title="Download Original File"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>Original</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="hidden sm:flex min-w-[44px] min-h-[44px] rounded-xl bg-white/85 hover:bg-white text-[#1E293B] border border-slate-200 items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Document Viewer"
                className="hidden sm:flex min-w-[44px] min-h-[44px] rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Independent Scrolling Document Body */}
        <div className="flex-1 p-2.5 sm:p-4 min-h-0 flex flex-col overflow-hidden">
          {renderActiveStage()}
        </div>
      </div>
    </div>
  );
}
