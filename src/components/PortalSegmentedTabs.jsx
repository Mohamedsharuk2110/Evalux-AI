import React, { useEffect, useRef } from 'react';
import { FileText, UserPlus, CheckCircle2, ShieldCheck } from 'lucide-react';

const BASE_PORTAL_TABS = [
  {
    id: 'assignments',
    label: 'Assignment Hub & Creator',
    icon: FileText,
    activeClass: 'text-indigo-800',
    iconActiveClass: 'text-indigo-700',
  },
  {
    id: 'students',
    label: 'Student Management & Directory',
    icon: UserPlus,
    activeClass: 'text-indigo-800',
    iconActiveClass: 'text-indigo-700',
  },
  {
    id: 'evaluations',
    label: 'Evaluation & Grading Hub',
    icon: CheckCircle2,
    activeClass: 'text-indigo-800',
    iconActiveClass: 'text-indigo-700',
  },
];

const HOD_MENTOR_TAB = {
  id: 'mentors',
  label: 'Mentor Whitelist & Provisioning',
  icon: ShieldCheck,
  activeClass: 'text-cyan-800',
  iconActiveClass: 'text-cyan-700',
};

/**
 * Responsive segmented control for Mentor (3 tabs) and HOD (4 tabs).
 * Below 640px: horizontal scrollable pill strip keeping the selected tab visible.
 * At >=640px: unpadded CSS grid with equal minmax(0, 1fr) columns and a 1:1 aligned sliding pill.
 */
export default function PortalSegmentedTabs({ activeTab, onSelectTab, role }) {
  const tabs = role === 'HOD' ? [...BASE_PORTAL_TABS, HOD_MENTOR_TAB] : BASE_PORTAL_TABS;
  const activeIdxRaw = tabs.findIndex((t) => t.id === activeTab);
  const activeIndex = activeIdxRaw >= 0 ? activeIdxRaw : 0;

  const listRef = useRef(null);
  const buttonRefs = useRef({});

  useEffect(() => {
    const scrollActiveIntoView = () => {
      if (typeof window === 'undefined' || window.innerWidth >= 640) return;
      const activeBtn = buttonRefs.current[tabs[activeIndex]?.id];
      if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
        activeBtn.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
      }
    };

    scrollActiveIntoView();
    window.addEventListener('resize', scrollActiveIntoView);
    return () => window.removeEventListener('resize', scrollActiveIntoView);
  }, [activeIndex, tabs.length]);

  const handleSelect = (tabId, el) => {
    onSelectTab(tabId);
    if (el && typeof window !== 'undefined' && window.innerWidth < 640 && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  };

  const handleKeyDown = (e, idx) => {
    let nextIdx = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = tabs[nextIdx];
      const nextBtn = buttonRefs.current[targetTab.id];
      handleSelect(targetTab.id, nextBtn);
      nextBtn?.focus();
    }
  };

  return (
    <div className="glass-tab-track p-1.5 rounded-[20px] w-full lg:w-auto max-w-full min-w-0">
      <div
        ref={listRef}
        role="tablist"
        aria-label="Portal section navigation"
        className={`relative p-0 flex items-stretch gap-1.5 overflow-x-auto no-scrollbar sm:overflow-visible sm:grid ${
          tabs.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
        } sm:gap-0 min-w-0`}
      >
        <div
          aria-hidden="true"
          data-testid="portal-tab-indicator"
          className="hidden sm:block absolute left-0 top-0 bottom-0 pointer-events-none z-0 glass-tab-pill glass-tab-indicator"
          style={{
            width: `calc(100% / ${tabs.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />

        {tabs.map((tab, idx) => {
          const Icon = tab.icon;
          const isSelected = activeIndex === idx;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttonRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={(e) => handleSelect(tab.id, e.currentTarget)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`relative z-10 min-w-0 min-h-[44px] h-full shrink-0 sm:shrink sm:w-full flex items-center justify-center text-center gap-1.5 lg:gap-2 px-3.5 sm:px-2 lg:px-4 py-2 text-xs font-bold leading-tight whitespace-nowrap sm:whitespace-normal lg:whitespace-nowrap rounded-[14px] transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 ${
                isSelected
                  ? `${tab.activeClass} bg-white/95 border border-slate-200/85 shadow-sm sm:bg-transparent sm:border-transparent sm:shadow-none`
                  : 'border border-transparent text-[#334155] hover:text-[#090D16]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isSelected ? tab.iconActiveClass : 'text-[#475569]'
                }`}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
