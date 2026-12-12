import React, { useState, useMemo } from "react";
import { 
  Search, Trash2, X, CheckSquare, Square, AlertTriangle, ShieldCheck, 
  Layers, Download, GraduationCap, CheckCircle2, Clock, Award, Eye, 
  Sparkles, Filter, RefreshCw, EyeOff, AlertCircle
} from "lucide-react";

export interface SubmissionItem {
  id: string;
  assignment_id: string;
  reg_no: string;
  student_name: string;
  department?: string;
  filename?: string;
  file_url?: string;
  submitted_at: string;
  is_mentor_evaluated?: boolean;
  verification_status?: string;
  evaluation?: {
    base_score: number;
    format_penalty: number;
    final_mark: number;
    criteria_scores?: Record<string, any>;
    strengths?: string[];
    weaknesses?: string[];
    missing_concepts?: string[];
    format_violations?: string[];
  };
}

export interface StudentItem {
  reg_no: string;
  name: string;
  department?: string;
  dob?: string;
  photo_url?: string;
  added_by?: string;
}

export interface AssignmentItem {
  id: string;
  assignment_number: string;
  topic_title: string;
  activity_type?: string;
}

interface EvaluationGradingHubProps {
  submissions: SubmissionItem[];
  students: StudentItem[];
  assignments: AssignmentItem[];
  selectedAssignmentFilter: string;
  onSelectAssignmentFilter: (asgId: string) => void;
  onOpenMentorModal: (sub: SubmissionItem) => void;
  onOpenDocumentViewer: (fileUrl: string, filename?: string, studentName?: string, regNo?: string, subId?: string) => void;
  onOpenFeedbackModal: (sub: SubmissionItem) => void;
  onOpenOverrideModal: (sub: SubmissionItem) => void;
  onOpenDualCellModal?: (sub: SubmissionItem) => void;
  onOpenMasterLedgerModal: () => void;
  onExportCSV: () => void;
  onDeleteSubmissions: (subIds: string[]) => Promise<void>;
  apiBase?: string;
  canManage?: boolean;
}

export default function EvaluationGradingHub({
  submissions,
  students,
  assignments,
  selectedAssignmentFilter,
  onSelectAssignmentFilter,
  onOpenMentorModal,
  onOpenDocumentViewer,
  onOpenFeedbackModal,
  onOpenOverrideModal,
  onOpenDualCellModal,
  onOpenMasterLedgerModal,
  onExportCSV,
  onDeleteSubmissions,
  apiBase = "http://localhost:8000/api",
  canManage = true,
}: EvaluationGradingHubProps): JSX.Element {
  const [subTab, setSubTab] = useState<"submitted" | "pending">("submitted");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // 1. Filter Submissions by Assignment ID
  const assignmentFilteredSubs = useMemo(() => {
    if (selectedAssignmentFilter === "ALL") return submissions;
    return submissions.filter((s) => s.assignment_id === selectedAssignmentFilter);
  }, [submissions, selectedAssignmentFilter]);

  // 2. Identify Pending Students for selected assignment
  const submittedRegNos = useMemo(() => {
    return new Set(
      assignmentFilteredSubs
        .filter((s) => s.file_url && s.verification_status !== "NOT_SUBMITTED" && s.verification_status !== "FILE_REMOVED")
        .map((s) => s.reg_no.trim().toLowerCase())
    );
  }, [assignmentFilteredSubs]);

  const pendingStudents = useMemo(() => {
    return students.filter((st) => !submittedRegNos.has(st.reg_no.trim().toLowerCase()));
  }, [students, submittedRegNos]);

  // Natural Alphanumeric Sorting by Register Number
  const sortedSubmissions = useMemo(() => {
    return [...assignmentFilteredSubs].sort((a, b) => {
      const regA = a.reg_no || (a as any).registerNumber || "";
      const regB = b.reg_no || (b as any).registerNumber || "";
      return regA.localeCompare(regB, undefined, { numeric: true, sensitivity: "base" });
    });
  }, [assignmentFilteredSubs]);

  const sortedPendingStudents = useMemo(() => {
    return [...pendingStudents].sort((a, b) => {
      const regA = a.reg_no || (a as any).registerNumber || "";
      const regB = b.reg_no || (b as any).registerNumber || "";
      return regA.localeCompare(regB, undefined, { numeric: true, sensitivity: "base" });
    });
  }, [pendingStudents]);

  // 3. Real-Time Search Filtering across Submitted Submissions
  const filteredSubmitted = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return sortedSubmissions;
    return sortedSubmissions.filter((s) => {
      const name = (s.student_name || "").toLowerCase();
      const reg = (s.reg_no || "").toLowerCase();
      const asg = (s.assignment_id || "").toLowerCase();
      const status = (s.verification_status || "").toLowerCase();
      const dept = (s.department || "").toLowerCase();
      return name.includes(q) || reg.includes(q) || asg.includes(q) || status.includes(q) || dept.includes(q);
    });
  }, [sortedSubmissions, searchQuery]);

  // 4. Real-Time Search Filtering across Pending Students
  const filteredPending = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return sortedPendingStudents;
    return sortedPendingStudents.filter((st) => {
      const name = (st.name || "").toLowerCase();
      const reg = (st.reg_no || "").toLowerCase();
      const dept = (st.department || "").toLowerCase();
      return name.includes(q) || reg.includes(q) || dept.includes(q);
    });
  }, [sortedPendingStudents, searchQuery]);

  // 5. Select All & Multi-Selection for Submitted Submissions
  const isAllSelected =
    filteredSubmitted.length > 0 &&
    filteredSubmitted.every((s) => selectedIds.has(s.id));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      const allFilteredIds = new Set(filteredSubmitted.map((s) => s.id));
      setSelectedIds(allFilteredIds);
    }
  };

  const handleToggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  // 6. Confirm Batch Delete Submissions
  const handleConfirmBatchDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleteSubmissions(Array.from(selectedIds));
      setSelectedIds(new Set());
      setShowConfirmModal(false);
    } catch (err) {
      console.error("Failed to delete submissions:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  // Metrics
  const totalCohortCount = students.length;
  const submittedCohortCount = assignmentFilteredSubs.length;
  const pendingCohortCount = Math.max(0, totalCohortCount - submittedCohortCount);

  return (
    <div className="w-full space-y-5">
      {/* Header Controls & Filter Toolbar */}
      <div className="p-6 rounded-3xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3.5">
            <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.2)]">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight drop-shadow-sm flex items-center gap-2">
                ABL Submissions & Human-in-the-Loop Evaluation Hub
              </h2>
              <p className="text-xs text-slate-300 mt-1 font-normal leading-relaxed">
                Continuous Assessment grading records with calibrated autonomous AI evaluation and faculty rubric allocation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-white/10">
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              <select
                value={selectedAssignmentFilter}
                onChange={(e) => onSelectAssignmentFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-white">All Activities</option>
                {assignments.map((a) => (
                  <option key={a.id} value={a.id} className="bg-slate-900 text-white">
                    {a.assignment_number} - {a.topic_title}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={onOpenMasterLedgerModal}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-2 rounded-xl shadow-lg shadow-indigo-600/25 flex items-center gap-1.5 text-xs transition-all active:scale-95 cursor-pointer"
              title="View Consolidated 1-to-5 ABL Activity Master Ledger Preview"
            >
              <Layers className="w-4 h-4 text-cyan-300" />
              <span>Master Assessment Report</span>
            </button>

            <button
              onClick={onExportCSV}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-4 py-2 rounded-xl shadow-lg shadow-emerald-600/25 flex items-center gap-1.5 text-xs transition-all active:scale-95 cursor-pointer"
              title="Download Filtered Assignment Submissions CSV Report"
            >
              <Download className="w-4 h-4" />
              <span>Export Activity CSV</span>
            </button>
          </div>
        </div>

        {/* 3 Metric KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="p-4 rounded-2xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">Total Enrolled</span>
              <p className="text-2xl font-black text-white mt-1 drop-shadow-sm font-mono">{totalCohortCount} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-sky-950/50 border border-sky-800/40 text-sky-400">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">SUBMITTED</span>
              <p className="text-2xl font-black text-emerald-400 mt-1 drop-shadow-[0_0_12px_rgba(52,211,153,0.3)] font-mono">{submittedCohortCount} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-800/40 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Pending / Not Submitted</span>
              <p className="text-2xl font-black text-amber-400 mt-1 drop-shadow-[0_0_12px_rgba(251,191,36,0.3)] font-mono">{pendingCohortCount} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-800/40 text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar & Subtab Switcher */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)]">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => {
              setSubTab("submitted");
              setSelectedIds(new Set());
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subTab === "submitted"
                ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/30"
                : "bg-slate-950/80 text-slate-300 hover:text-white border border-white/5"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Submitted ({filteredSubmitted.length})</span>
          </button>
          <button
            onClick={() => {
              setSubTab("pending");
              setSelectedIds(new Set());
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              subTab === "pending"
                ? "bg-amber-600 text-white shadow-lg shadow-amber-600/30"
                : "bg-slate-950/80 text-slate-300 hover:text-white border border-white/5"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Submissions ({filteredPending.length})</span>
          </button>
        </div>

        {/* Real-Time Search Bar */}
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={subTab === "submitted" ? "Search submitted students, reg no..." : "Search pending students..."}
            className="w-full pl-10 pr-9 py-2 bg-slate-950/70 border border-white/10 rounded-xl text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500/60 transition-all font-sans"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Contextual Bulk Action Floating Bar */}
        {subTab === "submitted" && selectedIds.size > 0 && (
          <div className="flex items-center gap-2.5 animate-fade-in w-full sm:w-auto justify-end">
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-cyan-950/80 text-cyan-300 border border-cyan-700/50">
              {selectedIds.size} Selected
            </span>
            <button
              onClick={handleClearSelection}
              className="px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-lg border border-slate-700 transition-all cursor-pointer"
            >
              Clear
            </button>
            {canManage && (
              <button
                onClick={() => setShowConfirmModal(true)}
                className="flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/60 rounded-lg transition-all shadow-md active:scale-95 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Table Chassis */}
      <div className="overflow-hidden rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-2xl">
        <div className="overflow-x-auto">
          {subTab === "submitted" ? (
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/80 border-b border-white/10 text-[11px] uppercase text-slate-400 tracking-wider">
                <tr>
                  {canManage && (
                    <th className="p-3.5 w-12 text-center">
                      <button
                        type="button"
                        onClick={handleToggleSelectAll}
                        className="text-slate-400 hover:text-cyan-400 transition-colors cursor-pointer"
                        title={isAllSelected ? "Deselect all" : "Select all matching"}
                      >
                        {isAllSelected ? (
                          <CheckSquare className="w-4 h-4 text-cyan-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="py-3 px-3">Reg Number</th>
                  <th className="py-3 px-3">Student Name</th>
                  <th className="py-3 px-3">Activity</th>
                  <th className="py-3 px-3 text-center">Base Score</th>
                  <th className="py-3 px-3 text-center">Penalty</th>
                  <th className="py-3 px-3 text-center">Final Mark</th>
                  <th className="py-3 px-3">Timestamp</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Faculty Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredSubmitted.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 10 : 9} className="py-12 text-center text-slate-400 text-xs">
                      {searchQuery ? (
                        <div>
                          <p className="font-semibold text-slate-300">No submissions match "{searchQuery}"</p>
                          <p className="text-slate-500 mt-1">Try searching by a different name, reg no, or activity.</p>
                        </div>
                      ) : (
                        "No submissions recorded yet for this activity selection."
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredSubmitted.map((sub) => {
                    const isSelected = selectedIds.has(sub.id);
                    return (
                      <tr
                        key={sub.id}
                        className={`hover:bg-white/[0.03] transition-colors ${
                          isSelected ? "bg-cyan-950/25 border-l-2 border-l-cyan-400" : ""
                        }`}
                      >
                        {canManage && (
                          <td className="p-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleSelectRow(sub.id)}
                              className="text-slate-400 hover:text-cyan-400 cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-cyan-400" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                        )}
                        <td className="py-3 px-3 font-mono text-cyan-300 font-bold text-xs">{sub.reg_no}</td>
                        <td className="py-3 px-3 font-semibold text-white text-xs">{sub.student_name}</td>
                        <td className="py-3 px-3 text-slate-300 text-xs font-medium">{sub.assignment_id}</td>
                        <td className="py-3 px-3 text-center text-slate-200 font-mono text-xs">
                          {sub.evaluation?.base_score !== undefined && sub.evaluation?.base_score !== null ? Math.round(Number(sub.evaluation.base_score)) : "—"}
                        </td>
                        <td className="py-3 px-3 text-center text-rose-400 font-mono text-xs">
                          -{Math.round(Number(sub.evaluation?.format_penalty || 0))}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-emerald-400 font-mono text-sm">
                          {Math.round(Number(sub.evaluation?.final_mark || 0))} / 100
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-400 text-[11px] whitespace-nowrap">
                          {sub.submitted_at}
                        </td>
                        <td className="py-3 px-3 text-[11px]">
                          {sub.verification_status === "Re-submitted" || sub.verification_status === "UNDER_REVIEW" || sub.verification_status === "PENDING_RE_EVALUATION" ? (
                            <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-cyan-950/80 text-cyan-300 border border-cyan-700/50 inline-flex items-center gap-1">
                              <RefreshCw className="w-2.5 h-2.5 animate-spin text-cyan-400" />
                              {sub.verification_status === "Re-submitted" ? "Re-submitted" : "Under Review"}
                            </span>
                          ) : sub.verification_status === "NOT_SUBMITTED" || sub.verification_status === "FILE_REMOVED" || !sub.file_url ? (
                            <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-rose-950/80 text-rose-300 border border-rose-700/50 inline-flex items-center gap-1">
                              <AlertCircle className="w-2.5 h-2.5 text-rose-400" />
                              {sub.verification_status === "FILE_REMOVED" ? "File Removed" : "Not Submitted"}
                            </span>
                          ) : sub.is_mentor_evaluated || sub.verification_status?.includes("Verified") ? (
                            <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-700/50">
                              Verified
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-amber-950/80 text-amber-300 border border-amber-700/50">
                              {sub.verification_status || "Evaluated"}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => onOpenMentorModal(sub)}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] shadow-sm transition-all cursor-pointer"
                            title="Allocate Assignment Marks for Mentor Rubric Criteria"
                          >
                            <Award className="w-3.5 h-3.5 text-cyan-300" />
                            <span>Allocate Marks</span>
                          </button>

                          {sub.file_url && sub.verification_status !== "NOT_SUBMITTED" && sub.verification_status !== "FILE_REMOVED" ? (
                            <>
                              {(() => {
                                const cacheBustedUrl = `${sub.file_url}?v=${encodeURIComponent(sub.updated_at || (sub as any).updatedAt || Date.now())}`;
                                return (
                                  <button
                                    onClick={() =>
                                      onOpenDocumentViewer(cacheBustedUrl, sub.filename || "Document", sub.student_name, sub.reg_no, sub.id)
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-950/50 border border-indigo-500/30 text-indigo-300 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    title="Preview Document Inline"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                                    <span>View File</span>
                                  </button>
                                );
                              })()}
                              <a
                                href={`${apiBase}/submissions/download/${sub.id}`}
                                download={sub.filename || "Submission_Document"}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white hover:border-emerald-500/40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                title="Download Document"
                              >
                                <Download className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Download</span>
                              </a>
                            </>
                          ) : (
                            <button
                              onClick={() =>
                                onOpenDocumentViewer("", "Deleted File", sub.student_name, sub.reg_no, sub.id)
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-950/60 border border-white/5 text-slate-500 hover:text-slate-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="No active document submitted or file was deleted by student."
                            >
                              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                              <span>No File</span>
                            </button>
                          )}

                          <button
                            onClick={() => onOpenFeedbackModal(sub)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white text-[11px] font-medium cursor-pointer transition-colors"
                          >
                            Rubrics
                          </button>

                          <button
                            onClick={() => onOpenOverrideModal(sub)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-white/10 text-cyan-300 hover:text-white text-[11px] font-medium cursor-pointer transition-colors"
                          >
                            Override
                          </button>

                          <button
                            onClick={() => onOpenDualCellModal ? onOpenDualCellModal(sub) : onOpenMentorModal(sub)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-300 hover:text-white text-[11px] font-bold cursor-pointer transition-colors shadow-sm flex items-center gap-1"
                            title="Dual-Cell 40-Mark Entry (20 + 20)"
                          >
                            <span>40M Entry</span>
                            <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-200">20+20</span>
                          </button>

                          {canManage && (
                            <button
                              onClick={() => {
                                setSelectedIds(new Set([sub.id]));
                                setShowConfirmModal(true);
                              }}
                              className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-600/40 text-rose-300 hover:text-white transition-all inline-flex items-center cursor-pointer"
                              title="Delete Submission"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            /* TAB 2 CONTENT: PENDING STUDENTS */
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/80 border-b border-white/10 text-[11px] uppercase text-slate-400 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Register Number</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Added By</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredPending.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400 text-xs">
                      {searchQuery ? (
                        <div>
                          <p className="font-semibold text-slate-300">No pending students match "{searchQuery}"</p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-6 h-6" />
                          <span>All students in this cohort have submitted for this assignment!</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredPending.map((st) => (
                    <tr key={st.reg_no} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3 px-4 flex items-center gap-3">
                        <img
                          src={st.photo_url || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                          alt={st.name}
                          className="w-8 h-8 rounded-full object-cover border border-white/10"
                        />
                        <span className="font-semibold text-white text-xs">{st.name}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-cyan-300 font-bold text-xs">{st.reg_no}</td>
                      <td className="py-3 px-4 text-slate-200 text-xs font-medium">{st.department || "Artificial Intelligence & Data Science"}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-950 border border-white/10 text-cyan-300">
                          {st.added_by || "MENTOR"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/80 text-amber-300 border border-amber-700/50">
                          Awaiting Submission
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-sm p-6 rounded-3xl bg-slate-900 border border-white/10 shadow-2xl space-y-4 animate-modal-enter">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2.5 bg-rose-950/60 border border-rose-800/50 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">Confirm Bulk Deletion</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to delete <span className="text-rose-400 font-bold">{selectedIds.size}</span> selected submission(s)? This action permanently removes student evaluation scores, files, and continuous assessment metrics.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmBatchDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl transition-all disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? "Deleting..." : `Delete ${selectedIds.size} Submission(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
