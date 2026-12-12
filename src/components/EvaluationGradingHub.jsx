import React, { useState, useMemo } from 'react';
import {
  Search,
  Trash2,
  X,
  CheckSquare,
  Square,
  AlertTriangle,
  ShieldCheck,
  Layers,
  Download,
  GraduationCap,
  CheckCircle2,
  Clock,
  Award,
  Eye,
  Filter,
  RefreshCw,
  EyeOff,
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import ResponsiveModal from './ResponsiveModal';
import { authFetch, resolvePythonApiBase } from '../utils/authFetch';

const PAGE_SIZE = 10;

export default function EvaluationGradingHub({
  submissions = [],
  students = [],
  assignments = [],
  selectedAssignmentFilter = 'ALL',
  onSelectAssignmentFilter,
  onOpenMentorModal,
  onOpenDocumentViewer,
  onOpenFeedbackModal,
  onOpenOverrideModal,
  onOpenDualCellModal,
  onOpenMasterLedgerModal,
  onExportCSV,
  onDeleteSubmissions,
  apiBase = '/api',
  canManage = true,
}) {
  const [subTab, setSubTab] = useState('submitted');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('reg_no');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const cleanApiBase = resolvePythonApiBase(apiBase);

  const assignmentFilteredSubs = useMemo(() => {
    if (selectedAssignmentFilter === 'ALL') return submissions;
    return submissions.filter((s) => s.assignment_id === selectedAssignmentFilter);
  }, [submissions, selectedAssignmentFilter]);

  const submittedRegNos = useMemo(() => {
    return new Set(
      assignmentFilteredSubs
        .filter((s) => s.file_url && s.verification_status !== 'NOT_SUBMITTED' && s.verification_status !== 'FILE_REMOVED')
        .map((s) => (s.reg_no || '').trim().toLowerCase())
    );
  }, [assignmentFilteredSubs]);

  const pendingStudents = useMemo(() => {
    return students.filter((st) => !submittedRegNos.has((st.reg_no || '').trim().toLowerCase()));
  }, [students, submittedRegNos]);

  const filteredSubmitted = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = !q
      ? [...assignmentFilteredSubs]
      : assignmentFilteredSubs.filter((s) => {
          const name = (s.student_name || '').toLowerCase();
          const reg = (s.reg_no || '').toLowerCase();
          const asg = (s.assignment_id || '').toLowerCase();
          const status = (s.verification_status || '').toLowerCase();
          const dept = (s.department || '').toLowerCase();
          return name.includes(q) || reg.includes(q) || asg.includes(q) || status.includes(q) || dept.includes(q);
        });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'final_mark') {
        cmp = Number(a.evaluation?.final_mark || 0) - Number(b.evaluation?.final_mark || 0);
      } else if (sortBy === 'student_name') {
        cmp = (a.student_name || '').localeCompare(b.student_name || '', undefined, { sensitivity: 'base' });
      } else if (sortBy === 'submitted_at') {
        cmp = (a.submitted_at || '').localeCompare(b.submitted_at || '');
      } else {
        const regA = a.reg_no || a.registerNumber || '';
        const regB = b.reg_no || b.registerNumber || '';
        cmp = regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [assignmentFilteredSubs, searchQuery, sortBy, sortDir]);

  const filteredPending = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = !q
      ? [...pendingStudents]
      : pendingStudents.filter((st) => {
          const name = (st.name || '').toLowerCase();
          const reg = (st.reg_no || '').toLowerCase();
          const dept = (st.department || '').toLowerCase();
          return name.includes(q) || reg.includes(q) || dept.includes(q);
        });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'student_name') {
        cmp = (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
      } else {
        const regA = a.reg_no || a.registerNumber || '';
        const regB = b.reg_no || b.registerNumber || '';
        cmp = regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [pendingStudents, searchQuery, sortBy, sortDir]);

  const activeTotal = subTab === 'submitted' ? filteredSubmitted.length : filteredPending.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedSubmitted = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSubmitted.slice(start, start + PAGE_SIZE);
  }, [filteredSubmitted, safePage]);

  const pagedPending = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPending.slice(start, start + PAGE_SIZE);
  }, [filteredPending, safePage]);

  const toggleSortColumn = (field) => {
    setPage(1);
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
  };

  const isAllSelected =
    filteredSubmitted.length > 0 && filteredSubmitted.every((s) => selectedIds.has(s.id));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredSubmitted.map((s) => s.id)));
    }
  };

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleClearSelection = () => setSelectedIds(new Set());

  const handleConfirmBatchDelete = async () => {
    setIsDeleting(true);
    try {
      if (onDeleteSubmissions) {
        await onDeleteSubmissions(Array.from(selectedIds));
      }
      setSelectedIds(new Set());
      setShowConfirmModal(false);
    } catch (err) {
      console.error('Failed to delete submissions:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAuthenticatedDownload = async (sub) => {
    try {
      const res = await authFetch(`${cleanApiBase}/submissions/download/${encodeURIComponent(sub.id)}`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sub.original_filename || sub.filename || 'Submission_Document';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Download submission failed:', e);
    }
  };

  const renderStatusBadge = (sub) => {
    if (
      sub.verification_status === 'Re-submitted' ||
      sub.verification_status === 'UNDER_REVIEW' ||
      sub.verification_status === 'PENDING_RE_EVALUATION'
    ) {
      return (
        <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] badge-glass-cyan inline-flex items-center gap-1">
          <RefreshCw className="w-2.5 h-2.5 animate-spin text-cyan-700" />
          {sub.verification_status === 'Re-submitted' ? 'Re-submitted' : 'Under Review'}
        </span>
      );
    }
    if (sub.verification_status === 'NOT_SUBMITTED' || sub.verification_status === 'FILE_REMOVED' || !sub.file_url) {
      return (
        <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] badge-glass-rose inline-flex items-center gap-1">
          <AlertCircle className="w-2.5 h-2.5 text-rose-700" />
          {sub.verification_status === 'FILE_REMOVED' ? 'File Removed' : 'Not Submitted'}
        </span>
      );
    }
    if (sub.is_mentor_evaluated || (sub.verification_status && sub.verification_status.includes('Verified'))) {
      return (
        <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] badge-glass-emerald">
          Verified
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] badge-glass-amber">
        {sub.verification_status || 'Evaluated'}
      </span>
    );
  };

  const totalCohortCount = students.length;
  const submittedCohortCount = assignmentFilteredSubs.length;
  const pendingCohortCount = Math.max(0, totalCohortCount - submittedCohortCount);

  return (
    <div className="w-full space-y-5 min-w-0 text-[#1E293B]">
      {/* Header Controls & Filter Toolbar */}
      <div className="glass p-4 sm:p-6 space-y-4 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200/70 min-w-0">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 shrink-0 shadow-xs">
              <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-[#090D16] tracking-tight break-words">
                ABL Submissions & Human-in-the-Loop Evaluation Hub
              </h2>
              <p className="text-xs text-[#334155] mt-1 leading-relaxed break-words font-medium">
                Continuous Assessment grading records with calibrated autonomous AI evaluation and faculty rubric allocation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-stretch sm:items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2 glass-nested px-3 min-h-[44px] rounded-xl w-full sm:w-auto min-w-0 focus-within:ring-2 focus-within:ring-indigo-500">
              <Filter className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <select
                aria-label="Filter submissions by assignment"
                value={selectedAssignmentFilter}
                onChange={(e) => {
                  setPage(1);
                  onSelectAssignmentFilter && onSelectAssignmentFilter(e.target.value);
                }}
                className="w-full sm:w-auto max-w-full bg-transparent text-xs font-semibold text-[#090D16] focus:outline-none cursor-pointer truncate"
              >
                <option value="ALL">All Activities</option>
                {assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assignment_number} - {a.topic_title}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenMasterLedgerModal}
              className="min-h-[44px] flex-1 sm:flex-initial btn-indigo text-white font-semibold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Master Assessment Report</span>
            </button>

            <button
              type="button"
              onClick={onExportCSV}
              className="min-h-[44px] flex-1 sm:flex-initial btn-emerald text-white font-semibold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Export Activity CSV</span>
            </button>
          </div>
        </div>

        {/* 3 Metric KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-1">
          <div className="p-4 rounded-2xl glass-nested flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#334155]">Total Enrolled</span>
              <p className="text-xl sm:text-2xl font-black text-[#090D16] mt-1 font-mono tabular-nums">{totalCohortCount} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-nested flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">Submitted</span>
              <p className="text-xl sm:text-2xl font-black text-emerald-700 mt-1 font-mono tabular-nums">{submittedCohortCount} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-nested flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Pending / Not Submitted</span>
              <p className="text-xl sm:text-2xl font-black text-amber-700 mt-1 font-mono tabular-nums">{pendingCohortCount} Students</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Subtab Switcher, Sort Control & Search */}
      <div className="glass flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 min-w-0">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setSubTab('submitted');
              setPage(1);
              setSelectedIds(new Set());
            }}
            className={`min-h-[44px] shrink-0 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              subTab === 'submitted'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'glass-nested text-[#1E293B] hover:bg-white/85 hover:text-[#090D16]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Submitted ({filteredSubmitted.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('pending');
              setPage(1);
              setSelectedIds(new Set());
            }}
            className={`min-h-[44px] shrink-0 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              subTab === 'pending'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'glass-nested text-[#1E293B] hover:bg-white/85 hover:text-[#090D16]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Submissions ({filteredPending.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto min-w-0">
          {/* Sort Control shared across Mobile Cards & Desktop Table */}
          <div className="flex items-center gap-1.5 glass-nested rounded-xl px-2.5 min-h-[44px] focus-within:ring-2 focus-within:ring-indigo-500">
            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <select
              aria-label="Sort submissions"
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [f, d] = e.target.value.split(':');
                setSortBy(f);
                setSortDir(d);
                setPage(1);
              }}
              className="bg-transparent text-xs font-semibold text-[#090D16] focus:outline-none cursor-pointer"
            >
              <option value="reg_no:asc">Reg No (Asc)</option>
              <option value="reg_no:desc">Reg No (Desc)</option>
              <option value="student_name:asc">Name (A-Z)</option>
              <option value="final_mark:desc">Highest Mark</option>
              <option value="final_mark:asc">Lowest Mark</option>
            </select>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 md:w-72 min-w-[180px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#475569] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={subTab === 'submitted' ? 'Search submitted students...' : 'Search pending students...'}
              className="w-full min-h-[44px] pl-10 pr-10 py-2 slate-input rounded-xl text-xs sm:text-sm text-[#090D16] placeholder-[#64748B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#334155] hover:text-[#090D16] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {subTab === 'submitted' && selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
            <span className="text-xs font-bold px-2.5 py-1.5 rounded-lg badge-glass-indigo">
              {selectedIds.size} Selected
            </span>
            <button
              type="button"
              onClick={handleClearSelection}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold text-[#1E293B] bg-white/80 hover:bg-white rounded-xl border border-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Clear
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-rose-800 hover:text-rose-950 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* MOBILE (< 768px): Stacked Light Liquid Glass Cards */}
      <div className="md:hidden space-y-3" data-testid="grading-mobile-cards">
        {subTab === 'submitted' ? (
          pagedSubmitted.length === 0 ? (
            <div className="glass p-8 text-center text-[#334155] text-xs font-medium">
              {searchQuery
                ? `No submissions match "${searchQuery}".`
                : 'No submissions recorded yet for this activity selection.'}
            </div>
          ) : (
            pagedSubmitted.map((sub) => {
              const isSelected = selectedIds.has(sub.id);
              const cacheBustedUrl = `${sub.file_url || ''}?v=${encodeURIComponent(sub.updated_at || sub.updatedAt || Date.now())}`;
              const hasFile = Boolean(
                sub.file_url && sub.verification_status !== 'NOT_SUBMITTED' && sub.verification_status !== 'FILE_REMOVED'
              );
              return (
                <article
                  key={sub.id}
                  className={`glass p-4 space-y-3 min-w-0 ${
                    isSelected ? 'ring-2 ring-indigo-500' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleToggleSelectRow(sub.id)}
                          aria-label={`Select submission for ${sub.student_name}`}
                          className="min-w-[44px] min-h-[44px] -ml-2 -mt-2 flex items-center justify-center text-[#334155] hover:text-indigo-700 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl"
                        >
                          {isSelected ? <CheckSquare className="w-5 h-5 text-indigo-600" /> : <Square className="w-5 h-5" />}
                        </button>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#090D16] break-words">{sub.student_name}</h3>
                        <p className="text-xs font-mono text-indigo-700 font-bold break-all">{sub.reg_no}</p>
                      </div>
                    </div>
                    <div className="shrink-0">{renderStatusBadge(sub)}</div>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 p-3 rounded-xl glass-nested text-xs">
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase text-[#334155]">Activity</dt>
                      <dd className="font-semibold text-[#090D16] break-words">{sub.assignment_id}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase text-[#334155]">Final Mark</dt>
                      <dd className="font-mono font-black text-emerald-700">
                        {Math.round(Number(sub.evaluation?.final_mark || 0))} / 100
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase text-[#334155]">Base / Penalty</dt>
                      <dd className="font-mono text-[#1E293B] font-semibold">
                        {sub.evaluation?.base_score ?? '—'} (<span className="text-rose-700">-{Math.round(Number(sub.evaluation?.format_penalty || 0))}</span>)
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase text-[#334155]">Submitted At</dt>
                      <dd className="font-mono text-[11px] text-[#334155] break-words">{sub.submitted_at}</dd>
                    </div>
                    {sub.humanized_score !== null && sub.humanized_score !== undefined && (
                      <div className="col-span-2 min-w-0">
                        <dt className="text-[10px] font-bold uppercase text-[#334155]">Pre-Check Authenticity</dt>
                        <dd className="font-mono text-indigo-700 font-bold">
                          {Number(sub.humanized_score).toFixed(1)}% Humanized / {Number(sub.ai_score ?? 100 - sub.humanized_score).toFixed(1)}% AI
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenMentorModal && onOpenMentorModal(sub)}
                      className="min-h-[44px] px-3 py-2 rounded-xl btn-indigo text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Allocate Marks</span>
                    </button>

                    {hasFile ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocumentViewer &&
                          onOpenDocumentViewer(cacheBustedUrl, sub.filename || 'Document', sub.student_name, sub.reg_no, sub.id)
                        }
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View File</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocumentViewer && onOpenDocumentViewer('', 'Deleted File', sub.student_name, sub.reg_no, sub.id)
                        }
                        className="min-h-[44px] px-3 py-2 rounded-xl glass-nested text-[#475569] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>No File</span>
                      </button>
                    )}

                    {hasFile && (
                      <button
                        type="button"
                        onClick={() => handleAuthenticatedDownload(sub)}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-[#1E293B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Download</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenFeedbackModal && onOpenFeedbackModal(sub)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-[#1E293B] text-xs font-semibold flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      Rubrics
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenOverrideModal && onOpenOverrideModal(sub)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-xs font-semibold flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    >
                      Override
                    </button>

                    <button
                      type="button"
                      onClick={() => (onOpenDualCellModal ? onOpenDualCellModal(sub) : onOpenMentorModal(sub))}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <span>40M Entry</span>
                    </button>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds(new Set([sub.id]));
                          setShowConfirmModal(true);
                        }}
                        aria-label={`Delete submission for ${sub.student_name}`}
                        className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Submission</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )
        ) : pagedPending.length === 0 ? (
          <div className="glass p-8 text-center text-emerald-800 text-xs font-semibold">
            {searchQuery
              ? `No pending students match "${searchQuery}".`
              : 'All students in this cohort have submitted for this assignment.'}
          </div>
        ) : (
          pagedPending.map((st) => (
            <article key={st.reg_no} className="glass p-4 space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2.5 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={st.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'}
                    alt={st.name}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#090D16] break-words">{st.name}</h3>
                    <p className="text-xs font-mono text-indigo-700 font-bold break-all">{st.reg_no}</p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold badge-glass-amber shrink-0">
                  Awaiting
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-2 p-2.5 rounded-xl glass-nested text-xs">
                <div className="min-w-0">
                  <dt className="text-[10px] text-[#334155] font-bold uppercase">Department</dt>
                  <dd className="text-[#1E293B] font-medium break-words">{st.department || 'Artificial Intelligence & Data Science'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[10px] text-[#334155] font-bold uppercase">Added By</dt>
                  <dd className="text-indigo-700 font-mono font-bold">{st.added_by || 'MENTOR'}</dd>
                </div>
              </dl>
            </article>
          ))
        )}
      </div>

      {/* DESKTOP (>= 768px): Semantic Table */}
      <div className="hidden md:block glass-table-wrap">
        <div className="overflow-x-auto">
          {subTab === 'submitted' ? (
            <table className="w-full text-left text-xs text-[#1E293B]">
              <thead className="sticky top-0 z-10 bg-white/85 backdrop-blur-md border-b border-slate-200/80 text-[11px] uppercase text-[#334155] tracking-wider font-extrabold">
                <tr>
                  {canManage && (
                    <th className="p-3 w-12 text-center">
                      <button
                        type="button"
                        onClick={handleToggleSelectAll}
                        aria-label={isAllSelected ? 'Deselect all matching' : 'Select all matching'}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#334155] hover:text-indigo-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                      >
                        {isAllSelected ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                      </button>
                    </th>
                  )}
                  <th className="py-3 px-3">
                    <button type="button" onClick={() => toggleSortColumn('reg_no')} className="inline-flex items-center gap-1 hover:text-[#090D16] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded px-1">
                      Reg Number <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button type="button" onClick={() => toggleSortColumn('student_name')} className="inline-flex items-center gap-1 hover:text-[#090D16] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded px-1">
                      Student Name <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">Activity</th>
                  <th className="py-3 px-3 text-right tabular-nums font-mono">Base Score</th>
                  <th className="py-3 px-3 text-right tabular-nums font-mono">Penalty</th>
                  <th className="py-3 px-3 text-right tabular-nums font-mono">
                    <button type="button" onClick={() => toggleSortColumn('final_mark')} className="inline-flex items-center gap-1 hover:text-[#090D16] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded px-1">
                      Final Mark <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">Timestamp</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Faculty Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {pagedSubmitted.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 10 : 9} className="py-12 text-center text-[#334155] text-xs font-medium">
                      {searchQuery
                        ? `No submissions match "${searchQuery}".`
                        : 'No submissions recorded yet for this activity selection.'}
                    </td>
                  </tr>
                ) : (
                  pagedSubmitted.map((sub) => {
                    const isSelected = selectedIds.has(sub.id);
                    const hasFile = Boolean(
                      sub.file_url && sub.verification_status !== 'NOT_SUBMITTED' && sub.verification_status !== 'FILE_REMOVED'
                    );
                    const cacheBustedUrl = `${sub.file_url || ''}?v=${encodeURIComponent(sub.updated_at || sub.updatedAt || Date.now())}`;
                    return (
                      <tr
                        key={sub.id}
                        className={`hover:bg-white/60 transition-colors ${
                          isSelected ? 'bg-indigo-50/75 border-l-2 border-l-indigo-600' : ''
                        }`}
                      >
                        {canManage && (
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleSelectRow(sub.id)}
                              aria-label={`Select submission ${sub.reg_no}`}
                              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#334155] hover:text-indigo-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                            >
                              {isSelected ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                            </button>
                          </td>
                        )}
                        <td className="py-3 px-3 font-mono text-indigo-700 font-bold text-xs">{sub.reg_no}</td>
                        <td className="py-3 px-3 font-semibold text-[#090D16] text-xs">{sub.student_name}</td>
                        <td className="py-3 px-3 text-[#334155] text-xs font-semibold">{sub.assignment_id}</td>
                        <td className="py-3 px-3 text-right text-[#090D16] font-mono text-xs font-semibold tabular-nums">
                          {sub.evaluation?.base_score !== undefined && sub.evaluation?.base_score !== null
                            ? Math.round(Number(sub.evaluation.base_score))
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-right text-rose-700 font-mono font-bold text-xs tabular-nums">
                          -{Math.round(Number(sub.evaluation?.format_penalty || 0))}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-emerald-700 font-mono text-sm tabular-nums">
                          {Math.round(Number(sub.evaluation?.final_mark || 0))} / 100
                        </td>
                        <td className="py-3 px-3 font-mono text-[#334155] text-[11px] whitespace-nowrap">
                          {sub.submitted_at}
                        </td>
                        <td className="py-3 px-3 text-[11px]">{renderStatusBadge(sub)}</td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => onOpenMentorModal && onOpenMentorModal(sub)}
                              className="min-h-[44px] btn-indigo text-white font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
                            >
                              <Award className="w-3.5 h-3.5" />
                              <span>Allocate Marks</span>
                            </button>

                            {hasFile ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenDocumentViewer &&
                                    onOpenDocumentViewer(cacheBustedUrl, sub.filename || 'Document', sub.student_name, sub.reg_no, sub.id)
                                  }
                                  className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View File</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAuthenticatedDownload(sub)}
                                  className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white border border-slate-200 text-[#1E293B] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                >
                                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                                  <span>Download</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenDocumentViewer && onOpenDocumentViewer('', 'Deleted File', sub.student_name, sub.reg_no, sub.id)
                                }
                                className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[#475569] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>No File</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenFeedbackModal && onOpenFeedbackModal(sub)}
                              className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white border border-slate-200 text-[#1E293B] text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              Rubrics
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenOverrideModal && onOpenOverrideModal(sub)}
                              className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                            >
                              Override
                            </button>

                            <button
                              type="button"
                              onClick={() => (onOpenDualCellModal ? onOpenDualCellModal(sub) : onOpenMentorModal(sub))}
                              className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                            >
                              <span>40M Entry</span>
                              <span className="text-[9px] px-1 rounded bg-emerald-200/70 text-emerald-950 font-mono">20+20</span>
                            </button>

                            {canManage && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedIds(new Set([sub.id]));
                                  setShowConfirmModal(true);
                                }}
                                aria-label={`Delete submission ${sub.id}`}
                                className="min-w-[44px] min-h-[44px] rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs text-[#1E293B]">
              <thead className="sticky top-0 z-10 bg-white/85 backdrop-blur-md border-b border-slate-200/80 text-[11px] uppercase text-[#334155] tracking-wider font-extrabold">
                <tr>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Register Number</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Added By</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {pagedPending.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[#334155] text-xs font-medium">
                      {searchQuery ? `No pending students match "${searchQuery}"` : 'All students in this cohort have submitted for this assignment!'}
                    </td>
                  </tr>
                ) : (
                  pagedPending.map((st) => (
                    <tr key={st.reg_no} className="hover:bg-white/60 transition-colors">
                      <td className="py-3 px-4 flex items-center gap-3">
                        <img
                          src={st.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'}
                          alt={st.name}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200"
                        />
                        <span className="font-semibold text-[#090D16] text-xs">{st.name}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-indigo-700 font-bold text-xs">{st.reg_no}</td>
                      <td className="py-3 px-4 text-[#1E293B] text-xs font-medium">
                        {st.department || 'Artificial Intelligence & Data Science'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold badge-glass-indigo">
                          {st.added_by || 'MENTOR'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold badge-glass-amber">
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

      {/* Shared Pagination Footer */}
      {totalPages > 1 && (
        <div className="glass flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[#1E293B]">
          <span className="font-mono text-[11px] font-semibold">
            Page {safePage} of {totalPages} • {activeTotal} records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-white/80 hover:bg-white disabled:opacity-40 border border-slate-200 text-[#090D16] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-white/80 hover:bg-white disabled:opacity-40 border border-slate-200 text-[#090D16] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ResponsiveModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Bulk Deletion"
        icon={<AlertTriangle className="w-5 h-5 text-rose-600" />}
        maxWidth="max-w-sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmBatchDelete}
              className="min-h-[44px] px-4 py-2 text-xs font-bold text-white btn-rose rounded-xl disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              {isDeleting ? 'Deleting...' : `Delete ${selectedIds.size} Submission(s)`}
            </button>
          </div>
        }
      >
        <p className="text-xs text-[#1E293B] leading-relaxed">
          Are you sure you want to delete <span className="text-rose-700 font-bold">{selectedIds.size}</span> selected submission(s)? This permanently removes student evaluation scores, files, and continuous assessment metrics.
        </p>
      </ResponsiveModal>
    </div>
  );
}
