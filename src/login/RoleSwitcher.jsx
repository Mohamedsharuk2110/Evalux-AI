import React, { useRef } from 'react';

/**
 * RoleSwitcher
 * Segmented glass role controller with animated spring sliding pill thumb.
 *
 * Implements WAI-ARIA Tabs Design Pattern:
 * - role="tablist" on the track
 * - role="tab" with aria-selected, aria-controls, tabIndex
 * - ArrowLeft / ArrowRight / Home / End keyboard navigation
 */
export default function RoleSwitcher({
  roles = ['MENTOR', 'STUDENT', 'HOD', 'ADMIN'],
  activeRole = 'MENTOR',
  onSelectRole,
  isLocked = false,
  formId = 'lg-login-form',
}) {
  const buttonRefs = useRef([]);
  const activeIndex = Math.max(0, roles.indexOf(activeRole));

  const handleKeyDown = (e, index) => {
    if (isLocked) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = (index + 1) % roles.length;
      onSelectRole(roles[nextIndex]);
      buttonRefs.current[nextIndex]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = (index - 1 + roles.length) % roles.length;
      onSelectRole(roles[prevIndex]);
      buttonRefs.current[prevIndex]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectRole(roles[0]);
      buttonRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectRole(roles[roles.length - 1]);
      buttonRefs.current[roles.length - 1]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label="User role portal switcher"
      className="lg-switcher relative z-10 grid grid-cols-4 p-1 rounded-full mb-6 select-none"
    >
      {/* Sliding Glass Gradient Pill */}
      <div
        className="lg-pill"
        style={{
          width: `calc((100% - 8px) / ${roles.length})`,
          transform: `translateX(calc(${activeIndex} * 100%))`,
        }}
        aria-hidden="true"
      />

      {roles.map((role, idx) => {
        const isSelected = activeRole === role;
        const isDisabled = isLocked && !isSelected;
        const roleLabel = role === 'HOD' ? 'HOD' : role.charAt(0) + role.slice(1).toLowerCase();

        return (
          <button
            key={role}
            ref={(el) => (buttonRefs.current[idx] = el)}
            role="tab"
            id={`tab-${role.toLowerCase()}`}
            aria-selected={isSelected}
            aria-controls={formId}
            aria-disabled={isDisabled}
            disabled={isDisabled}
            tabIndex={isSelected ? 0 : -1}
            type="button"
            onClick={() => !isLocked && onSelectRole(role)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`lg-tab ${
              isSelected ? 'lg-tab-active' : 'lg-tab-inactive'
            } relative z-10 min-h-[44px] py-2 text-xs font-bold rounded-full transition-colors duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-1 focus-visible:ring-offset-white disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {roleLabel}
          </button>
        );
      })}
    </div>
  );
}
