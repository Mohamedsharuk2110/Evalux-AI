import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Shared accessible modal on desktop (>= 768px) and mobile bottom sheet (< 768px)
 * with 8px side gutters, safe-area bottom inset, 88dvh cap, Escape close, backdrop
 * dismissal, sticky header/footer, and focus restoration.
 */
export default function ResponsiveModal({
  isOpen = true,
  onClose,
  title,
  subtitle = null,
  icon = null,
  maxWidth = 'max-w-lg',
  headerExtra = null,
  footer = null,
  dark = false,
  closeLabel = 'Close dialog',
  zIndexClass = 'z-50',
  children,
}) {
  const openerRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (openerRef.current && typeof openerRef.current.focus === 'function') {
        try {
          openerRef.current.focus();
        } catch {
          // ignore unmounted element
        }
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : 'Modal dialog'}
      onClick={onClose || undefined}
      className={`fixed inset-0 ${zIndexClass} flex items-end md:items-center justify-center p-2 md:p-4 pb-[max(8px,env(safe-area-inset-bottom))] bg-slate-950/65 backdrop-blur-md`}
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className={`mobile-sheet-enter w-full ${maxWidth} max-h-[88dvh] flex flex-col overflow-hidden rounded-t-[24px] rounded-b-[20px] md:rounded-3xl shadow-2xl ${
          dark
            ? 'liquid-card-dark border border-white/15 text-slate-100'
            : 'liquid-modal text-slate-900'
        }`}
      >
        {/* Sticky Header */}
        <div
          className={`sticky top-0 z-10 px-4 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            dark ? 'bg-slate-900/95 border-white/10' : 'bg-white/90 border-slate-200/80 backdrop-blur-md'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <span className="shrink-0">{icon}</span>}
            <div className="min-w-0">
              <h3 className={`text-sm sm:text-base font-bold leading-snug break-words ${dark ? 'text-white' : 'text-slate-950'}`}>
                {title}
              </h3>
              {subtitle && (
                <p className={`text-[11px] font-medium break-words ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  dark
                    ? 'text-slate-300 hover:text-white hover:bg-white/10'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Independently Scrolling Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          {children}
        </div>

        {/* Sticky Footer */}
        {footer && (
          <div
            className={`sticky bottom-0 z-10 px-4 sm:px-6 py-3 border-t shrink-0 ${
              dark ? 'bg-slate-900/95 border-white/10' : 'bg-slate-50/90 border-slate-200/80 backdrop-blur-md'
            }`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
