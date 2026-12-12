import { useState, useRef, useEffect, useCallback } from 'react';
import { authFetch, resolvePythonApiBase } from '../utils/authFetch';

/**
 * Shared state + abort-safe scanner hook for POST /api/submissions/humanize-check.
 * Guarantees stale responses never overwrite a newly selected or cleared file.
 */
export function useHumanizeCheck(apiBase = '') {
  const [status, setStatus] = useState('idle'); // idle | scanning | eligible | blocked | error
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [scannedFile, setScannedFile] = useState(null);

  const abortRef = useRef(null);
  const scanGenRef = useRef(0);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, []);

  const resetScan = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    scanGenRef.current += 1;
    setStatus('idle');
    setResult(null);
    setErrorMessage(null);
    setScannedFile(null);
  }, []);

  const scanFile = useCallback(
    async (file) => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      scanGenRef.current += 1;
      const gen = scanGenRef.current;

      if (!file) {
        setStatus('idle');
        setResult(null);
        setErrorMessage(null);
        setScannedFile(null);
        return null;
      }

      // Immediately clear prior verdict and begin scanning state
      setScannedFile(file);
      setResult(null);
      setErrorMessage(null);
      setStatus('scanning');

      const controller = new AbortController();
      abortRef.current = controller;

      const base = resolvePythonApiBase(apiBase);
      const candidates = [];
      candidates.push(`${base}/submissions/humanize-check`);
      if (base !== '/api') {
        candidates.push('/api/submissions/humanize-check');
      }

      const buildFormData = () => {
        const fd = new FormData();
        fd.append('file', file);
        return fd;
      };

      let lastErr = 'Unable to run pre-submission authenticity scan.';
      for (const endpoint of candidates) {
        try {
          const res = await authFetch(endpoint, {
            method: 'POST',
            body: buildFormData(),
            signal: controller.signal,
          });

          if (gen !== scanGenRef.current) return null;

          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            if (endpoint !== candidates[candidates.length - 1]) {
              continue;
            }
            lastErr = `Unexpected non-JSON response (${res.status}) during authenticity check.`;
            break;
          }

          const payload = await res.json();
          if (gen !== scanGenRef.current) return null;

          if (!res.ok) {
            setResult(null);
            setErrorMessage(payload.detail || payload.error || 'Document could not be validated.');
            setStatus('error');
            return null;
          }

          if (typeof payload.humanized_score !== 'number' || typeof payload.ai_score !== 'number') {
            setResult(null);
            setErrorMessage('Invalid authenticity response received from server.');
            setStatus('error');
            return null;
          }

          setResult(payload);
          setErrorMessage(null);
          setStatus(payload.passed === true ? 'eligible' : 'blocked');
          return payload;
        } catch (err) {
          if (err?.name === 'AbortError') {
            return null;
          }
          lastErr = err?.message || lastErr;
        }
      }

      if (gen !== scanGenRef.current) return null;
      setResult(null);
      setErrorMessage(lastErr);
      setStatus('error');
      return null;
    },
    [apiBase]
  );

  return {
    status,
    result,
    errorMessage,
    scannedFile,
    scanFile,
    resetScan,
    isScanning: status === 'scanning',
    isEligible: status === 'eligible' && result?.passed === true,
    isBlocked: status === 'blocked',
  };
}
