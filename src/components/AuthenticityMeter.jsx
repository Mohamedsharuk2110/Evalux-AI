import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  ScanSearch,
  RefreshCw,
  AlertTriangle,
  Quote,
} from 'lucide-react';
import { formatHumanizePercentage } from '../utils/authFetch';

/**
 * Shared Content Authenticity & Humanization Meter displayed before final assignment submission.
 */
export default function AuthenticityMeter({
  status = 'idle',
  result = null,
  errorMessage = null,
  onRetry,
  className = '',
}) {
  if (status === 'idle' && !errorMessage) {
    return (
      <div
        className={`rounded-2xl p-3.5 bg-white/75 border border-slate-200/90 text-slate-800 space-y-1.5 shadow-xs ${className}`}
        data-testid="authenticity-meter-idle"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
            <ScanSearch className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Content Authenticity & Humanization Meter</span>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
            90% Required
          </span>
        </div>
        <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
          Select a PDF, DOCX, PPTX, or TXT file to run the mandatory pre-submission scan. Automated estimate of writing patterns; a percentage is not proof of authorship.
        </p>
      </div>
    );
  }

  if (status === 'scanning') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`rounded-2xl p-4 bg-white/85 border border-cyan-300/80 text-slate-900 space-y-3 shadow-sm ${className}`}
        data-testid="authenticity-meter-scanning"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
            <RefreshCw className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
            <span>Content Authenticity & Humanization Meter</span>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
            90% Required
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 animate-pulse" />
        </div>
        <p className="text-xs font-semibold text-slate-700">
          Analyzing sentence variance, lexical diversity, and stylistic transitions...
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className={`rounded-2xl p-4 bg-rose-50/95 border border-rose-300 text-rose-950 space-y-3 shadow-sm ${className}`}
        data-testid="authenticity-meter-error"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-rose-950">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Content Authenticity & Humanization Meter</span>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
            90% Required
          </span>
        </div>
        <p className="text-xs font-semibold text-rose-900 break-words">
          {errorMessage || 'Document scan failed. Please verify the file contains selectable academic text and retry.'}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white text-rose-800 border border-rose-300 hover:bg-rose-100 active:scale-95 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Scan</span>
          </button>
        )}
      </div>
    );
  }

  const passed = status === 'eligible' && result?.passed === true;
  const humanizedPct = formatHumanizePercentage(result?.humanized_score ?? 0, { passed });
  const aiPct = formatHumanizePercentage(result?.ai_score ?? 0);
  const flagged = Array.isArray(result?.flagged_sections) ? result.flagged_sections : [];

  return (
    <div
      className={`rounded-2xl p-4 border shadow-sm space-y-3.5 ${
        passed
          ? 'bg-emerald-50/90 border-emerald-300 text-slate-900'
          : 'bg-rose-50/90 border-rose-300 text-slate-900'
      } ${className}`}
      data-testid={passed ? 'authenticity-meter-eligible' : 'authenticity-meter-blocked'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-950">
          {passed ? (
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
          )}
          <span>Content Authenticity & Humanization Meter</span>
        </div>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/90 text-slate-800 border border-slate-300 shrink-0">
          90% Required
        </span>
      </div>

      {/* Side-by-side numeric comparison (using consistent 1-decimal precision, never rounded up to 90 when failing) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-xl bg-white/90 border border-slate-200/90 min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
            Humanized
          </div>
          <div
            className={`text-lg font-black font-mono mt-0.5 ${
              passed ? 'text-emerald-700' : 'text-rose-700'
            }`}
            data-testid="humanized-score-value"
          >
            {humanizedPct}%
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-white/90 border border-slate-200/90 min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
            AI Detected
          </div>
          <div
            className="text-lg font-black font-mono text-slate-900 mt-0.5"
            data-testid="ai-score-value"
          >
            {aiPct}%
          </div>
        </div>
      </div>

      {/* Visual Progress Bar */}
      <div className="space-y-1">
        <div className="h-2 rounded-full bg-white/80 border border-slate-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              passed ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
            style={{ width: `${Math.max(2, Math.min(100, Number(humanizedPct) || 0))}%` }}
          />
        </div>
      </div>

      {/* Verdict Banner */}
      {passed ? (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-100/80 border border-emerald-300 text-emerald-950 text-xs font-bold">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>Eligible for Upload — 90%+ Humanized</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-100/90 border border-rose-300 text-rose-950 text-xs font-bold break-words">
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <span>
              Upload Blocked: Minimum 90% humanized score required (Current: {aiPct}% AI detected). Rewrite flagged sections and re-upload.
            </span>
          </div>

          {flagged.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-900">
                Flagged Sections
              </div>
              <ul className="space-y-1.5">
                {flagged.map((excerpt, idx) => (
                  <li
                    key={idx}
                    className="p-2.5 rounded-xl bg-white/90 border border-rose-200 text-xs text-slate-800 leading-relaxed break-words flex items-start gap-2"
                  >
                    <Quote className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                    <span className="min-w-0 break-words">"{excerpt}"</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
        <p className="text-[11px] text-slate-600 font-medium leading-snug">
          Automated estimate of writing patterns. A percentage is not proof of authorship.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-800 bg-white/85 hover:bg-white border border-slate-300 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-scan</span>
          </button>
        )}
      </div>
    </div>
  );
}
