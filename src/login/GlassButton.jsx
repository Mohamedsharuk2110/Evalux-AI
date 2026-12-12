import React from 'react';
import { ArrowRight, Lock, RefreshCw } from 'lucide-react';

/**
 * GlassButton
 * Apple Liquid Glass pill button with vivid gradient fill, shimmer sweep,
 * hover glow, and smooth arrow hover nudge.
 */
export default function GlassButton({
  type = 'submit',
  disabled = false,
  loading = false,
  loadingText = 'Authenticating...',
  children,
  icon: Icon = Lock,
  showArrow = true,
  className = '',
  onClick,
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`group lg-btn relative w-full h-[52px] rounded-full flex items-center justify-center gap-2 cursor-pointer outline-none transition-all duration-200 select-none ${className}`}
    >
      {loading ? (
        <span className="flex items-center gap-2 text-white font-bold tracking-wide">
          <RefreshCw className="w-4 h-4 animate-spin text-white" />
          <span>{loadingText}</span>
        </span>
      ) : (
        <>
          {Icon && <Icon className="w-4 h-4 text-white/90 shrink-0" />}
          <span className="text-white font-bold text-sm tracking-wider uppercase">
            {children}
          </span>
          {showArrow && (
            <ArrowRight className="w-4 h-4 text-white/80 shrink-0 transition-transform duration-200 group-hover:translate-x-1.5" />
          )}
        </>
      )}
    </button>
  );
}
