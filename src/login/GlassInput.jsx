import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * GlassInput
 * Translucent frosted glass input field (54px height, 16px radius).
 *
 * Features:
 * - Icon at >= 70% opacity (tints to accent on focus)
 * - Inner shadow + translucent border
 * - Outer glow ring and -1px lift on focus
 * - Integrated accessible label and password eye toggle
 */
export default function GlassInput({
  id,
  name,
  label,
  value,
  onChange,
  onFocus,
  onBlur,
  type = 'text',
  placeholder = '',
  icon: Icon,
  required = false,
  autoComplete,
  autoFocus = false,
  showPasswordToggle = false,
  showPassword = false,
  onTogglePassword,
  className = '',
}) {
  const [isFocused, setIsFocused] = useState(false);

  const handleFocus = (e) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e) => {
    setIsFocused(false);
    onBlur?.(e);
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Accessible, crisp label */}
      {label && (
        <label htmlFor={id} className="lg-label">
          {label}
        </label>
      )}

      {/* Input wrapper */}
      <div className="relative">
        {/* Left icon with >= 70% opacity that tints on focus */}
        {Icon && (
          <div
            className={`absolute inset-y-0 left-0 z-10 pl-4 flex items-center pointer-events-none transition-colors duration-200 ${
              isFocused ? 'text-cyan-600' : 'text-[#1E293B]'
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}

        <input
          id={id}
          name={name || id}
          type={showPasswordToggle ? (showPassword ? 'text' : 'password') : type}
          value={value}
          onChange={onChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          required={required}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          placeholder={placeholder}
          className={`lg-input ${Icon ? 'pl-11' : 'pl-4'} ${
            showPasswordToggle ? 'pr-11' : 'pr-4'
          }`}
        />

        {/* Password show/hide eye toggle button */}
        {showPasswordToggle && (
          <button
            type="button"
            onClick={onTogglePassword}
            className="lg-eye-btn"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4 text-[#1E293B]/75 hover:text-[#1E293B] transition-colors" />
            ) : (
              <Eye className="w-4 h-4 text-[#1E293B]/75 hover:text-[#1E293B] transition-colors" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
