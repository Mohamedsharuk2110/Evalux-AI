import React, { useState, useEffect } from "react";
import { Users, UserPlus, ShieldCheck, AlertOctagon, KeyRound, Trash2, RefreshCw, X, Lock, CheckCircle2, Building, Sparkles } from "lucide-react";

export interface WhitelistedMentor {
  id: string;
  user_id: string;
  name: string;
  department: string;
  password?: string;
  status: "ACTIVE" | "SUSPENDED";
  created_by?: string;
  created_at?: string;
}

interface HODMentorProvisioningProps {
  apiBase?: string;
}

export default function HODMentorProvisioning({ apiBase = "http://localhost:5000/api" }: HODMentorProvisioningProps): JSX.Element {
  const [mentors, setMentors] = useState<WhitelistedMentor[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [showProvisionModal, setShowProvisionModal] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [revealedPasswords, setRevealedPasswords] = useState<{ [key: string]: boolean }>({});

  // Form State
  const [staffId, setStaffId] = useState("");
  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("Artificial Intelligence & Data Science");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchMentors = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${apiBase}/hod/mentors`);
      const data = await res.json();
      if (res.ok && data.mentors) {
        setMentors(data.mentors);
      }
    } catch (err) {
      console.error("Error fetching whitelisted mentors:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMentors();
  }, []);

  const handleProvisionMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!staffId.trim() || !fullName.trim() || !password.trim()) {
      setErrorMsg("Staff ID, Full Name, and Passcode are required.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`${apiBase}/hod/mentors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: staffId.trim(),
          name: fullName.trim(),
          department: department.trim(),
          password: password.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to provision mentor.");
      }

      setShowProvisionModal(false);
      setStaffId("");
      setFullName("");
      setPassword("");
      await fetchMentors();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to provision mentor.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (mentorId: string) => {
    try {
      const res = await fetch(`${apiBase}/hod/mentors/${mentorId}/toggle-status`, {
        method: "PUT",
      });
      if (res.ok) {
        await fetchMentors();
      }
    } catch (err) {
      console.error("Error toggling mentor status:", err);
    }
  };

  const handleDeleteMentor = async (mentorId: string, mentorName: string) => {
    if (!window.confirm(`Are you sure you want to permanently revoke whitelist access for ${mentorName}?`)) {
      return;
    }

    try {
      const res = await fetch(`${apiBase}/hod/mentors/${mentorId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchMentors();
      }
    } catch (err) {
      console.error("Error revoking mentor access:", err);
    }
  };

  const activeCount = mentors.filter((m) => m.status === "ACTIVE").length;
  const suspendedCount = mentors.filter((m) => m.status !== "ACTIVE").length;

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="relative p-6 rounded-3xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3.5 bg-cyan-950/60 border border-cyan-500/30 rounded-2xl text-cyan-400 shadow-[0_0_20px_rgba(0,245,255,0.2)]">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-white tracking-tight drop-shadow-sm">
                HOD Centralized Mentor Provisioning & Governance
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-600/40 uppercase tracking-wide">
                Strict Whitelist
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 font-normal leading-relaxed">
              Only provisioned faculty mentors are granted authentication access to evaluate student submissions.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowProvisionModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold shadow-lg shadow-cyan-500/25 hover:brightness-110 active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Provision New Mentor</span>
        </button>
      </div>

      {/* 2. Three Metric KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total */}
        <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-sky-300">
              TOTAL PROVISIONED
            </span>
            <p className="text-3xl font-extrabold text-white mt-1 drop-shadow-[0_0_12px_rgba(56,189,248,0.3)]">
              {mentors.length}
            </p>
          </div>
          <div className="p-3 bg-sky-950/50 border border-sky-800/40 rounded-xl text-sky-400">
            <Users className="w-5 h-5" />
          </div>
        </div>

        {/* Active */}
        <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-emerald-300">
              ACTIVE WHITELIST
            </span>
            <p className="text-3xl font-extrabold text-emerald-400 mt-1 drop-shadow-[0_0_12px_rgba(52,211,153,0.4)]">
              {activeCount}
            </p>
          </div>
          <div className="p-3 bg-emerald-950/50 border border-emerald-800/40 rounded-xl text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        {/* Revoked */}
        <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold tracking-wider uppercase text-rose-300">
              REVOKED / SUSPENDED
            </span>
            <p className="text-3xl font-extrabold text-rose-400 mt-1 drop-shadow-[0_0_12px_rgba(251,113,133,0.4)]">
              {suspendedCount}
            </p>
          </div>
          <div className="p-3 bg-rose-950/50 border border-rose-800/40 rounded-xl text-rose-400">
            <AlertOctagon className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Registry Section Header with Visible Refresh Button */}
      <div className="p-6 rounded-3xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)]">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2 text-white font-bold text-base tracking-tight drop-shadow-sm">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span>Provisioned Faculty Mentor Registry</span>
          </div>
          <button
            onClick={fetchMentors}
            disabled={loading}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-cyan-400" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loading && mentors.length === 0 ? (
          <div className="py-12 text-center text-slate-300 flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-6 h-6 animate-spin text-cyan-400" />
            <span className="text-xs">Loading provisioned mentors...</span>
          </div>
        ) : mentors.length === 0 ? (
          <div className="py-12 text-center text-slate-300">
            <p className="text-sm font-semibold">No faculty mentors provisioned yet.</p>
            <p className="text-xs text-slate-400 mt-1">Click "Provision New Mentor" above to whitelist staff credentials.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mentors.map((m) => {
              const isPasswordRevealed = revealedPasswords[m.id || m.user_id];

              return (
                <div
                  key={m.id || m.user_id}
                  className={`p-5 rounded-2xl bg-slate-950/60 border border-white/5 transition-all duration-300 flex flex-col justify-between gap-4 ${
                    m.status === "ACTIVE"
                      ? "hover:border-cyan-500/30"
                      : "opacity-80 border-rose-950/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5">
                      <div className={`p-3 rounded-xl ${
                        m.status === "ACTIVE"
                          ? "bg-slate-900 border border-cyan-500/30 text-cyan-400"
                          : "bg-slate-900 border border-rose-500/30 text-rose-400"
                      }`}>
                        {m.status === "ACTIVE" ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{m.name}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.status === "ACTIVE"
                              ? "bg-emerald-950/80 text-emerald-300 border border-emerald-700/50"
                              : "bg-rose-950/80 text-rose-300 border border-rose-700/50"
                          }`}>
                            {m.status}
                          </span>
                        </div>

                        <p className="text-xs text-slate-200 mt-1 font-medium flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-cyan-400/80" />
                          <span>{m.department}</span>
                        </p>

                        <div className="flex items-center gap-2.5 mt-2.5 flex-wrap">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700/70 text-[11px] font-mono text-cyan-300 font-bold">
                            ID: {m.user_id}
                          </span>
                          {m.password && (
                            <span
                              onClick={() => setRevealedPasswords(prev => ({ ...prev, [m.id || m.user_id]: !prev[m.id || m.user_id] }))}
                              className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700/70 text-[11px] font-mono text-slate-300 hover:text-white cursor-pointer transition-colors"
                              title="Click to toggle passcode visibility"
                            >
                              Passcode: {isPasswordRevealed ? m.password : "••••••••"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(m.id || m.user_id)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          m.status === "ACTIVE"
                            ? "bg-amber-950/40 hover:bg-amber-900/60 border border-amber-600/50 text-amber-300"
                            : "bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-600/50 text-emerald-300"
                        }`}
                        title={m.status === "ACTIVE" ? "Suspend Mentor Access" : "Activate Mentor Access"}
                      >
                        {m.status === "ACTIVE" ? "Suspend" : "Activate"}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteMentor(m.id || m.user_id, m.name)}
                        className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-600/50 text-rose-300 hover:text-white transition-all cursor-pointer"
                        title="Revoke Whitelist Access"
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

      {/* Provision New Mentor Glassmorphism Modal */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-md p-7 rounded-[2.2rem] bg-slate-900/95 backdrop-blur-3xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,245,255,0.2)] animate-modal-enter">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  <UserPlus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">Provision Mentor Credentials</h3>
              </div>
              <button
                onClick={() => setShowProvisionModal(false)}
                className="text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProvisionMentor} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-200 font-semibold mb-1.5 text-xs">Staff ID / Access ID</label>
                <input
                  type="text"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  required
                  placeholder="e.g. 7241 or STAFF_AIDS_02"
                  className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-200 font-semibold mb-1.5 text-xs">Full Name & Title</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="e.g. Dr. K. Ramesh, Assistant Professor"
                  className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-200 font-semibold mb-1.5 text-xs">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  required
                  className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-200 font-semibold mb-1.5 text-xs">Passcode / Access Key</label>
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="e.g. AIDS2024 or Custom Secure Key"
                  className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/40 text-xs font-mono"
                />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertOctagon className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowProvisionModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-semibold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white font-bold text-xs shadow-lg shadow-cyan-500/25 transition-all active:scale-95 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Whitelist & Provision Access</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
