import React, { useState, useEffect } from 'react';
import { User, KeyRound, AlertTriangle } from 'lucide-react';
import AnimatedBackground from './login/AnimatedBackground';
import GlassCard from './login/GlassCard';
import RoleSwitcher from './login/RoleSwitcher';
import GlassInput from './login/GlassInput';
import GlassButton from './login/GlassButton';
import LiquidGlassFilters from './login/LiquidGlassFilters';
import RobotShowcase from './login/RobotShowcase';

const LOGIN_ROLES = ['MENTOR', 'STUDENT', 'HOD', 'ADMIN'];

export default function LoginPage({
  onLogin,
  loginError = '',
  loading = false,
}) {
  const [loginRole, setLoginRole] = useState('MENTOR');
  const [userIdInput, setUserIdInput] = useState('7240');
  const [passwordInput, setPasswordInput] = useState('AIDS2024');
  const [showPassword, setShowPassword] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [internalError, setInternalError] = useState('');
  const [internalLoading, setInternalLoading] = useState(false);

  const effectiveError = loginError || internalError;
  const effectiveLoading = loading || internalLoading;
  const isLocked = Boolean(effectiveError);

  // Apple-grade haptic shake whenever error is raised
  useEffect(() => {
    if (effectiveError) {
      setIsShaking(true);
      const timer = setTimeout(() => setIsShaking(false), 500);
      return () => clearTimeout(timer);
    }
  }, [effectiveError]);

  const handleRoleSelect = (role) => {
    if (isLocked) return;
    setLoginRole(role);
    setInternalError('');

    // Pre-populate demo credentials for zero-friction evaluation
    if (role === 'ADMIN') {
      setUserIdInput('7240');
      setPasswordInput('DAIT2349');
    } else if (role === 'HOD') {
      setUserIdInput('7240');
      setPasswordInput('AIDSHOD2349');
    } else if (role === 'MENTOR') {
      setUserIdInput('7240');
      setPasswordInput('AIDS2024');
    } else {
      setUserIdInput('714021104001');
      setPasswordInput('15082003');
    }
  };

  const handleSubmit = async (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (!userIdInput.trim() || !passwordInput.trim()) return;

    if (typeof onLogin === 'function') {
      try {
        await onLogin(loginRole, userIdInput, passwordInput);
      } catch (err) {
        console.error('Login submission error:', err);
      }
      return;
    }

    // Standalone fallback: direct API call preserving exact backend verification logic
    setInternalLoading(true);
    setInternalError('');
    const targetRole = loginRole;
    const payload = {
      user_id: userIdInput.trim(),
      password: passwordInput,
      role: targetRole,
      role_claim: targetRole,
    };

    try {
      let res = null;
      try {
        res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        res = await fetch('http://localhost:8000/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (!res || !res.ok) {
        let errorDetail = '';
        try {
          const errData = await res.json();
          errorDetail = errData?.detail || errData?.message || '';
        } catch {
          errorDetail = '';
        }

        let formattedMsg = errorDetail;
        if (!formattedMsg) {
          if (targetRole === 'STUDENT') {
            formattedMsg = 'Invalid student credentials. Please check your password.';
          } else {
            formattedMsg = `Invalid ${targetRole.toLowerCase()} credentials. Please check your password.`;
          }
        }

        setIsShaking(true);
        setTimeout(() => setIsShaking(false), 500);
        setInternalError(formattedMsg);
        setInternalLoading(false);
        return;
      }

      const data = await res.json();
      const returnedRole = data?.user?.role?.toUpperCase() || '';
      if (!returnedRole || returnedRole !== targetRole.toUpperCase()) {
        setIsShaking(true);
        setTimeout(() => setIsShaking(false), 500);
        setInternalError(
          `Role mismatch: returned role '${returnedRole}' does not match active portal '${targetRole}'.`
        );
        setInternalLoading(false);
        return;
      }

      if (data.token) {
        localStorage.setItem('evalux_token', data.token);
      }
      if (data.user) {
        localStorage.setItem('evalux_user', JSON.stringify(data.user));
      }
      try {
        localStorage.setItem('evalux_has_seen_welcome', 'true');
        localStorage.setItem('evalux_intro_seen', 'true');
      } catch {
        // safe fallback
      }
      window.location.reload();
    } catch (err) {
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
      const fallbackMsg =
        targetRole === 'STUDENT'
          ? 'Invalid student credentials. Please check your password.'
          : err.message || 'Authentication failed. Please check credentials.';
      setInternalError(fallbackMsg);
    } finally {
      setInternalLoading(false);
    }
  };

  const portalSubtitle =
    loginRole === 'MENTOR'
      ? 'Faculty & Mentor Assessment Portal'
      : loginRole === 'STUDENT'
      ? 'Student Submission & Progress Portal'
      : loginRole === 'HOD'
      ? 'Department Oversight & Analytics Portal'
      : 'System Administration & Security Ledger';

  const buttonRoleLabel =
    loginRole === 'HOD'
      ? 'HOD'
      : loginRole.charAt(0) + loginRole.slice(1).toLowerCase();

  return (
    <div className="lg-root min-h-[100dvh] relative flex items-center justify-center p-4 sm:p-6 lg:p-12 overflow-x-hidden overflow-y-auto select-none font-sans">
      {/* 1. Optical Refraction SVG Filters */}
      <LiquidGlassFilters />

      {/* 2. Live Aurora Mesh & Grain Animated Background */}
      <AnimatedBackground />

      {/* 3. Executive Split-Screen SaaS Layout (Centered max-w-[1320px]) */}
      <div className="relative z-10 w-full max-w-[1320px] mx-auto py-4 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-16 items-center">
          {/* LEFT COLUMN (lg:col-span-5 xl:col-span-5) — Apple Liquid Glass Login Card */}
          <div className="w-full lg:col-span-5 xl:col-span-5 flex justify-center lg:justify-start">
            <GlassCard isShaking={isShaking} className="max-w-[460px] w-full mx-auto lg:mx-0">
              {/* Brand Header */}
              <div className="lg-reveal lg-delay-1 text-center mb-6">
                {/* Glass Logo Tile with Soft Glow Pulse */}
                <div className="lg-logo-tile">
                  <img
                    src="/evalux-final-logo.png"
                    alt="EVALUX AI"
                    className="lg-logo-img lg-logo-float"
                  />
                </div>

                {/* Wordmark + AI Badge */}
                <div className="flex items-center justify-center">
                  <span className="text-2xl font-black tracking-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]">
                    EVALU
                  </span>
                  <span className="text-2xl font-black text-cyan-400 drop-shadow-[0_0_14px_rgba(34,211,238,0.7)]">
                    X
                  </span>
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 rounded-md shadow-sm">
                    AI
                  </span>
                </div>

                {/* Dynamic Subtitle & Tagline */}
                <div key={loginRole} className="transition-opacity duration-200">
                  <p className="text-xs font-semibold text-white/80 mt-1.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                    {portalSubtitle}
                  </p>
                  <p className="text-[10px] font-bold tracking-[0.25em] text-white/45 mt-0.5 uppercase">
                    Autonomous ABL Evaluation Engine
                  </p>
                </div>
              </div>

              {/* 4-Option Segmented Role Selector */}
              <div className="lg-reveal lg-delay-2">
                <RoleSwitcher
                  roles={LOGIN_ROLES}
                  activeRole={loginRole}
                  onSelectRole={handleRoleSelect}
                  isLocked={isLocked}
                  formId="lg-login-form"
                />
              </div>

              {/* Login Form */}
              <form
                id="lg-login-form"
                onSubmit={handleSubmit}
                className="space-y-4"
                noValidate={false}
              >
                {/* Identifier Input */}
                <div className="lg-reveal lg-delay-3">
                  <GlassInput
                    id="lg-identifier"
                    name="identifier"
                    label={loginRole === 'STUDENT' ? 'Register Number' : 'Staff ID / Access ID'}
                    value={userIdInput}
                    onChange={(e) => setUserIdInput(e.target.value)}
                    icon={User}
                    required
                    autoComplete="username"
                    autoFocus
                    placeholder={
                      loginRole === 'STUDENT'
                        ? 'Enter Register Number (e.g. 714021104001)'
                        : 'Enter Staff ID (e.g. 7240)'
                    }
                  />
                </div>

                {/* Password Input */}
                <div className="lg-reveal lg-delay-4">
                  <GlassInput
                    id="lg-password"
                    name="password"
                    label={loginRole === 'STUDENT' ? 'Passcode / DOB' : 'Secret Passcode'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    icon={KeyRound}
                    required
                    autoComplete="current-password"
                    showPasswordToggle
                    showPassword={showPassword}
                    onTogglePassword={() => setShowPassword((prev) => !prev)}
                    placeholder={
                      loginRole === 'STUDENT'
                        ? 'Enter DOB (DDMMYYYY)'
                        : 'Enter Secret Passcode'
                    }
                  />
                </div>

                {/* Error Alert Banner */}
                {effectiveError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="lg-reveal lg-error flex items-center gap-2.5 p-3 rounded-2xl animate-shake"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span className="text-xs font-medium leading-snug">{effectiveError}</span>
                  </div>
                )}

                {/* Utility Row: Remember Me & Forgot Password */}
                <div className="lg-reveal lg-delay-5 lg-utility-row pt-0.5">
                  <label className="lg-checkbox-label">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="lg-checkbox"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      /* Non-blocking presentation */
                    }}
                    className="lg-forgot"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* Primary Submit Button */}
                <div className="lg-reveal lg-delay-6 pt-1">
                  <GlassButton
                    type="submit"
                    disabled={effectiveLoading}
                    loading={effectiveLoading}
                    loadingText="AUTHENTICATING..."
                  >
                    Enter {buttonRoleLabel} Portal
                  </GlassButton>
                </div>
              </form>
            </GlassCard>
          </div>

          {/* RIGHT COLUMN (lg:col-span-7 xl:col-span-7) — 3D AI Robot Showcase Stage */}
          <div className="hidden lg:flex lg:col-span-7 xl:col-span-7 flex-col items-center justify-center">
            <RobotShowcase />
          </div>
        </div>
      </div>
    </div>
  );
}
