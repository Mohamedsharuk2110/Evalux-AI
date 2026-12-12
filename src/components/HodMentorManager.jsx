import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  AlertOctagon,
  Trash2,
  RefreshCw,
  Lock,
  CheckCircle2,
  Building,
  Sparkles,
} from 'lucide-react';
import ResponsiveModal from './ResponsiveModal';
import { resolvePythonApiBase } from '../utils/authFetch';

export default function HodMentorManager({ apiBase = '/api' }) {
  const [mentors, setMentors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState({});

  const [staffId, setStaffId] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Artificial Intelligence & Data Science');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const cleanApiBase = resolvePythonApiBase(apiBase);

  const fetchMentors = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${cleanApiBase}/hod/mentors`);
      const data = await res.json();
      if (res.ok && data.mentors) {
        setMentors(data.mentors);
      }
    } catch (err) {
      console.error('Error fetching whitelisted mentors:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMentors();
  }, []);

  const handleProvisionMentor = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!staffId.trim() || !fullName.trim() || !password.trim()) {
      setErrorMsg('Staff ID, Full Name, and Passcode are required.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`${cleanApiBase}/hod/mentors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: staffId.trim(),
          name: fullName.trim(),
          department: department.trim(),
          password: password.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to provision mentor.');
      }

      setShowProvisionModal(false);
      setStaffId('');
      setFullName('');
      setPassword('');
      await fetchMentors();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to provision mentor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (mentorId) => {
    try {
      const res = await fetch(`${cleanApiBase}/hod/mentors/${mentorId}/toggle-status`, {
        method: 'PUT',
      });
      if (res.ok) {
        await fetchMentors();
      }
    } catch (err) {
      console.error('Error toggling mentor status:', err);
    }
  };

  const handleDeleteMentor = async (mentorId, mentorName) => {
    if (!window.confirm(`Are you sure you want to permanently revoke whitelist access for ${mentorName}?`)) {
      return;
    }
    try {
      const res = await fetch(`${cleanApiBase}/hod/mentors/${mentorId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchMentors();
      }
    } catch (err) {
      console.error('Error revoking mentor access:', err);
    }
  };

  const activeCount = mentors.filter((m) => m.status === 'ACTIVE').length;
  const suspendedCount = mentors.filter((m) => m.status !== 'ACTIVE').length;

  return (
    <div className="space-y-6 min-w-0 text-[#1E293B]">
      {/* Header Banner */}
      <div className="glass p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-2xl text-cyan-700 shrink-0 shadow-xs">
            <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-xl font-bold text-[#090D16] tracking-tight break-words">
                HOD Centralized Mentor Provisioning & Governance
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold badge-glass-cyan uppercase tracking-wide shrink-0">
                Strict Whitelist
              </span>
            </div>
            <p className="text-xs text-[#334155] mt-1 leading-relaxed break-words font-medium">
              Only provisioned faculty mentors are granted authentication access to evaluate student submissions.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowProvisionModal(true)}
          className="min-h-[44px] w-full md:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl btn-indigo text-white text-sm font-semibold shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <UserPlus className="w-4 h-4" />
          <span>Provision New Mentor</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#334155]">Total Provisioned</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-[#090D16] mt-1 font-mono tabular-nums">{mentors.length}</p>
          </div>
          <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-sky-700">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="glass p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-emerald-800">Active Whitelist</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 mt-1 font-mono tabular-nums">{activeCount}</p>
          </div>
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="glass p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-rose-800">Revoked / Suspended</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-rose-700 mt-1 font-mono tabular-nums">{suspendedCount}</p>
          </div>
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700">
            <AlertOctagon className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Registry Cards */}
      <div className="glass p-4 sm:p-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/70 mb-4">
          <div className="flex items-center gap-2 text-[#090D16] font-bold text-base tracking-tight">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Provisioned Faculty Mentor Registry</span>
          </div>
          <button
            type="button"
            onClick={fetchMentors}
            disabled={loading}
            className="min-h-[44px] px-3.5 flex items-center gap-1.5 text-xs font-semibold text-[#1E293B] hover:text-indigo-700 rounded-xl bg-white/80 hover:bg-white border border-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loading && mentors.length === 0 ? (
          <div className="py-12 text-center text-[#334155] flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
            <span className="text-xs font-medium">Loading provisioned mentors...</span>
          </div>
        ) : mentors.length === 0 ? (
          <div className="py-12 text-center text-[#334155]">
            <p className="text-sm font-semibold text-[#090D16]">No faculty mentors provisioned yet.</p>
            <p className="text-xs text-[#334155] mt-1">Click "Provision New Mentor" above to whitelist staff credentials.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mentors.map((m) => {
              const isPasswordRevealed = revealedPasswords[m.id || m.user_id];
              return (
                <div
                  key={m.id || m.user_id}
                  className={`p-4 sm:p-5 rounded-2xl glass-nested flex flex-col justify-between gap-4 min-w-0 transition-all ${
                    m.status === 'ACTIVE' ? 'hover:border-indigo-300' : 'opacity-80 border-rose-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 ${
                          m.status === 'ACTIVE'
                            ? 'bg-indigo-50 border border-indigo-200 text-indigo-700'
                            : 'bg-rose-50 border border-rose-200 text-rose-700'
                        }`}
                      >
                        {m.status === 'ACTIVE' ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#090D16] break-words">{m.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              m.status === 'ACTIVE' ? 'badge-glass-emerald' : 'badge-glass-rose'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>

                        <p className="text-xs text-[#334155] mt-1 font-medium flex items-center gap-1.5 break-words">
                          <Building className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="min-w-0 break-words">{m.department}</span>
                        </p>

                        <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                          <span className="px-2.5 py-1.5 rounded-lg bg-white/85 border border-slate-200 text-[11px] font-mono text-indigo-700 font-bold">
                            ID: {m.user_id}
                          </span>
                          {m.password && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [m.id || m.user_id]: !prev[m.id || m.user_id],
                                }))
                              }
                              className="min-h-[44px] px-2.5 py-1 rounded-lg bg-white/85 hover:bg-white border border-slate-200 text-[11px] font-mono text-[#1E293B] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              Passcode: {isPasswordRevealed ? m.password : '••••••••'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(m.id || m.user_id)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          m.status === 'ACTIVE'
                            ? 'bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900'
                            : 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900'
                        }`}
                      >
                        {m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteMentor(m.id || m.user_id, m.name)}
                        aria-label={`Revoke whitelist access for ${m.name}`}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Provision New Mentor Light Bottom Sheet / Modal */}
      <ResponsiveModal
        isOpen={showProvisionModal}
        onClose={() => setShowProvisionModal(false)}
        title="Provision Mentor Credentials"
        icon={
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200">
            <UserPlus className="w-5 h-5" />
          </div>
        }
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowProvisionModal(false)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-[#1E293B] hover:bg-slate-50 font-semibold text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="hod-provision-form"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2.5 rounded-xl btn-indigo text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
            >
              {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Whitelist & Provision Access</span>
            </button>
          </div>
        }
      >
        <form id="hod-provision-form" onSubmit={handleProvisionMentor} className="space-y-4 text-xs">
          <div>
            <label className="block text-[#334155] font-semibold mb-1.5 text-xs">Staff ID / Access ID</label>
            <input
              type="text"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              required
              placeholder="e.g. 7241 or STAFF_AIDS_02"
              className="w-full min-h-[44px] slate-input rounded-xl px-4 py-2.5 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-[#334155] font-semibold mb-1.5 text-xs">Full Name & Title</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              placeholder="e.g. Dr. K. Ramesh, Assistant Professor"
              className="w-full min-h-[44px] slate-input rounded-xl px-4 py-2.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-[#334155] font-semibold mb-1.5 text-xs">Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              required
              className="w-full min-h-[44px] slate-input rounded-xl px-4 py-2.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-[#334155] font-semibold mb-1.5 text-xs">Passcode / Access Key</label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="e.g. AIDS2024 or Custom Secure Key"
              className="w-full min-h-[44px] slate-input rounded-xl px-4 py-2.5 text-xs font-mono"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-medium">
              <AlertOctagon className="w-4 h-4 shrink-0 text-rose-600" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}
        </form>
      </ResponsiveModal>
    </div>
  );
}
