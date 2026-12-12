import React, { useState, useEffect, useRef } from 'react';

/**
 * Custom hook to prevent flicker:
 * - Adds ~200ms delay before showing skeletons (instant responses don't flicker)
 * - Guarantees a minimum ~300ms display time once shown
 */
export function useSkeletonLoading(isLoading, delay = 200, minDisplay = 300) {
  const [showSkeleton, setShowSkeleton] = useState(false);
  const shownTimeRef = useRef(null);
  const delayTimerRef = useRef(null);

  useEffect(() => {
    if (isLoading) {
      delayTimerRef.current = setTimeout(() => {
        shownTimeRef.current = Date.now();
        setShowSkeleton(true);
      }, delay);
    } else {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
      }
      if (shownTimeRef.current) {
        const elapsed = Date.now() - shownTimeRef.current;
        const remaining = Math.max(0, minDisplay - elapsed);
        const exitTimer = setTimeout(() => {
          setShowSkeleton(false);
          shownTimeRef.current = null;
        }, remaining);
        return () => clearTimeout(exitTimer);
      } else {
        setShowSkeleton(false);
      }
    }

    return () => {
      if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
    };
  }, [isLoading, delay, minDisplay]);

  return showSkeleton;
}

/**
 * SkeletonBlock primitive:
 * Base skeleton element with GPU shimmer and specular border
 */
export function SkeletonBlock({ className = '', style = {} }) {
  return (
    <div
      className={`skeleton-glass rounded-xl ${className}`}
      style={style}
      aria-hidden="true"
    />
  );
}

/**
 * SkeletonStatCard:
 * Matches the exact 4-card metric banner in Dashboard.jsx:
 * - Equal height (`h-full flex flex-col justify-between`)
 * - Aligned label, value, and icon slots
 */
export function SkeletonStatCard() {
  return (
    <div
      className="glass p-5 rounded-2xl h-full flex flex-col justify-between min-h-[110px]"
      aria-busy="true"
    >
      <span className="sr-only">Loading metric data...</span>
      <div className="flex items-center justify-between">
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-3 w-32 rounded-md" />
          <SkeletonBlock className="h-8 w-20 rounded-lg mt-1" />
        </div>
        <SkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
      </div>
    </div>
  );
}

/**
 * SkeletonTable:
 * Matches the directory & grading hub tables:
 * - Column count matching real headers
 * - Same cell padding (`px-5 py-3.5`)
 * - Tabular layout with aligned skeleton lines
 */
export function SkeletonTable({ columns = 6, rows = 5 }) {
  return (
    <div className="w-full overflow-hidden rounded-2xl glass border border-slate-200/80 shadow-md" aria-busy="true">
      <span className="sr-only">Loading table data...</span>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100/90 backdrop-blur-md border-b border-slate-200">
            <tr>
              {Array.from({ length: columns }).map((_, i) => (
                <th key={i} className="px-5 py-3.5">
                  <SkeletonBlock className={`h-3.5 ${i === 0 ? 'w-28' : 'w-20'} rounded-md`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100/80 bg-white/50 backdrop-blur-md">
            {Array.from({ length: rows }).map((_, rowIdx) => (
              <tr key={rowIdx} className="align-middle">
                {Array.from({ length: columns }).map((_, colIdx) => (
                  <td key={colIdx} className="px-5 py-3.5">
                    {colIdx === 0 ? (
                      <div className="flex items-center gap-3">
                        <SkeletonBlock className="w-8 h-8 rounded-full shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <SkeletonBlock className="h-3.5 w-24 rounded-md" />
                          <SkeletonBlock className="h-2.5 w-16 rounded-md" />
                        </div>
                      </div>
                    ) : (
                      <SkeletonBlock className={`h-3.5 ${colIdx % 2 === 0 ? 'w-20' : 'w-16'} rounded-md`} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * SkeletonList:
 * Matches the Assignment Hub cards grid:
 * - 2-column responsive layout
 * - Card header with badge, title, dates, and actions
 */
export function SkeletonList({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-busy="true">
      <span className="sr-only">Loading assignment entries...</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="glass p-6 rounded-2xl space-y-4">
          <div className="flex items-start justify-between">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-5 w-24 rounded" />
                <SkeletonBlock className="h-5 w-20 rounded" />
              </div>
              <SkeletonBlock className="h-5 w-3/4 rounded-lg mt-2" />
              <SkeletonBlock className="h-3.5 w-full rounded-md mt-1" />
            </div>
            <SkeletonBlock className="h-6 w-20 rounded-full shrink-0 ml-4" />
          </div>

          <div className="p-3.5 rounded-xl bg-white/60 backdrop-blur-md border border-slate-200/80 space-y-2">
            <div className="flex justify-between">
              <SkeletonBlock className="h-3 w-24 rounded-md" />
              <SkeletonBlock className="h-3 w-28 rounded-md" />
            </div>
            <div className="flex justify-between">
              <SkeletonBlock className="h-3 w-20 rounded-md" />
              <SkeletonBlock className="h-3 w-32 rounded-md" />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between border-t border-slate-100">
            <SkeletonBlock className="h-8 w-28 rounded-lg" />
            <SkeletonBlock className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
