/**
 * Shared authentication fetch and score formatting helpers for EvaluX AI frontend.
 */

export function getStoredToken() {
  try {
    return localStorage.getItem('evalux_token') || '';
  } catch {
    return '';
  }
}

export function getAuthHeaders(extraHeaders = {}) {
  const token = getStoredToken();
  const merged = { ...extraHeaders };
  if (token && !merged.Authorization && !merged.authorization) {
    merged.Authorization = `Bearer ${token}`;
  }
  return merged;
}

export function authFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: getAuthHeaders(options.headers || {}),
  });
}

/**
 * Resolve fastAPI URL candidates carefully without masking 4xx validation rejections.
 */
export function resolvePythonApiBase(explicitBase = '') {
  const cleaned = String(explicitBase || '').trim().replace(/\/+$/, '');
  if (cleaned) return cleaned;
  if (typeof window !== 'undefined' && (window.location.port === '5173' || window.location.port === '4173')) {
    return '/api';
  }
  return '/api';
}

/**
 * Format numeric authenticity percentage using one decimal precision.
 * Guarantees a failing score (< 90) is never visually rounded up to 90%.
 */
export function formatHumanizePercentage(value, options = {}) {
  const { passed } = options;
  const num = Number(value);
  if (!Number.isFinite(num)) return '0.0';
  const clamped = Math.max(0, Math.min(100, num));
  const rounded = Math.round(clamped * 10) / 10;
  if (passed === false && rounded >= 90) {
    return '89.9';
  }
  return rounded.toFixed(1);
}
