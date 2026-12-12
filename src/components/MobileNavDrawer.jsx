import React, { useEffect, useRef } from 'react';
import { X, ShieldCheck, KeyRound } from 'lucide-react';

/**
 * Liquid Glass slide-over navigation drawer for viewports below 768px.
 * Supports keyboard focus management, Escape to close, backdrop dismissal,
 * focus restoration to the menu trigger, and reduced-motion preferences.
 */
export default function MobileNavDrawer({
  isOpen,
  onClose,
  triggerRef = null,
  user = null,
  tabs = [],
  actions = [],
  onSignOut,
}) {
  const closeBtnRef = useRef(null);
  const drawerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      if (triggerRef?.current && typeof triggerRef.current.focus === 'function') {
        try {
          triggerRef.current.focus();
        } catch {
          // ignore if unmounted
        }
      }
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] md:hidden flex"
      role="dialog"
      aria-modal="true"
      aria-label="Portal Navigation Drawer"
      data-testid="mobile-nav-drawer"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close navigation drawer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs cursor-pointer"
      />

      {/* Slide-over Liquid Glass Panel */}
      <nav
        ref={drawerRef}
        className="mobile-drawer-enter relative z-10 w-[min(86vw,320px)] max-w-full h-dvh glass-strong rounded-none rounded-r-3xl border-r border-white/80 flex flex-col justify-between p-4 pb-[max(16px,env(safe-area-inset-bottom))] overflow-y-auto"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight text-slate-950 truncate">EvaluX AI</div>
                <div className="text-[11px] font-semibold text-indigo-700 truncate">
                  {user?.role ? `${user.role} Portal` : 'Portal Menu'}
                </div>
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/80 hover:bg-white text-slate-800 border border-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Signed-in User Summary */}
          {user && (
            <div className="p-3 rounded-2xl bg-white/75 border border-white/80 space-y-1 min-w-0">
              <div className="text-xs font-extrabold text-slate-950 break-words">{user.name}</div>
              <div className="text-[11px] font-mono text-slate-600 break-all">
                {user.reg_no || user.user_id} • {user.department || 'Institutional Access'}
              </div>
            </div>
          )}

          {/* Portal Sections / Tabs */}
          {tabs.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Sections
              </div>
              {tabs.map((tab) => {
                const IconComp = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      tab.onClick();
                      onClose();
                    }}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-all cursor-pointer text-left ${
                      tab.active
                        ? 'btn-indigo text-white shadow-sm'
                        : 'bg-white/65 hover:bg-white text-slate-800 border border-slate-200/80'
                    }`}
                  >
                    {IconComp && <IconComp className="w-4 h-4 shrink-0" />}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Actions */}
          {actions.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
              <div className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Actions
              </div>
              {actions.map((act) => {
                const IconComp = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      act.onClick();
                      onClose();
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/80 hover:bg-white text-slate-800 border border-slate-200/80 flex items-center gap-2.5 transition-all cursor-pointer text-left"
                  >
                    {IconComp && <IconComp className="w-4 h-4 text-indigo-600 shrink-0" />}
                    <span className="truncate">{act.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sign Out */}
        {onSignOut && (
          <div className="pt-3 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </nav>
    </div>
  );
}
