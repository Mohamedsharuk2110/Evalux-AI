import React, { useState, useMemo } from 'react';
import {
  Search,
  Trash2,
  X,
  CheckSquare,
  Square,
  AlertTriangle,
  Edit3,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import ResponsiveModal from './ResponsiveModal';

const PAGE_SIZE = 12;

export default function StudentDirectoryTable({
  students = [],
  onDeleteStudents,
  onEditStudent,
  canManage = true,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('reg_no');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = !q
      ? [...students]
      : students.filter((s) => {
          const name = (s.name || '').toLowerCase();
          const reg = (s.reg_no || s.registerNumber || '').toLowerCase();
          const dept = (s.department || '').toLowerCase();
          const addedBy = (s.added_by || '').toLowerCase();
          return name.includes(q) || reg.includes(q) || dept.includes(q) || addedBy.includes(q);
        });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
      } else if (sortBy === 'department') {
        cmp = (a.department || '').localeCompare(b.department || '', undefined, { sensitivity: 'base' });
      } else {
        const regA = a.reg_no || a.registerNumber || '';
        const regB = b.reg_no || b.registerNumber || '';
        cmp = regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [students, searchQuery, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedStudents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, safePage]);

  const isAllSelected =
    filteredStudents.length > 0 && filteredStudents.every((s) => selectedIds.has(s.reg_no));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredStudents.map((s) => s.reg_no)));
    }
  };

  const handleToggleSelectRow = (regNo) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(regNo)) next.delete(regNo);
      else next.add(regNo);
      return next;
    });
  };

  const handleClearSelection = () => setSelectedIds(new Set());

  const handleConfirmBatchDelete = async () => {
    setIsDeleting(true);
    try {
      if (onDeleteStudents) {
        await onDeleteStudents(Array.from(selectedIds));
      }
      setSelectedIds(new Set());
      setShowConfirmModal(false);
    } catch (err) {
      console.error('Batch delete error:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="w-full space-y-4 min-w-0 text-[#1E293B]">
      {/* Toolbar */}
      <div className="glass flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#475569] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, reg no, department..."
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

          <div className="flex items-center gap-1.5 glass-nested rounded-xl px-2.5 min-h-[44px] focus-within:ring-2 focus-within:ring-indigo-500">
            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <select
              aria-label="Sort students"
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
              <option value="name:asc">Name (A-Z)</option>
              <option value="department:asc">Department (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 justify-between md:justify-end">
          <span className="text-xs text-[#334155] font-mono">
            Showing <strong className="text-[#090D16] font-bold">{filteredStudents.length}</strong> of {students.length}
          </span>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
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
                  className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-800 hover:text-rose-950 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MOBILE (< 768px): Stacked Light Liquid Glass Cards */}
      <div className="md:hidden space-y-3" data-testid="student-mobile-cards">
        {pagedStudents.length === 0 ? (
          <div className="glass p-8 text-center text-[#334155] text-xs font-medium">
            {searchQuery ? `No students match "${searchQuery}".` : 'No registered students found.'}
          </div>
        ) : (
          pagedStudents.map((student) => {
            const isSelected = selectedIds.has(student.reg_no);
            return (
              <article
                key={student.reg_no}
                className={`glass p-4 space-y-3 min-w-0 ${
                  isSelected ? 'ring-2 ring-indigo-500' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleToggleSelectRow(student.reg_no)}
                        aria-label={`Select ${student.name}`}
                        className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-[#334155] hover:text-indigo-700 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl"
                      >
                        {isSelected ? <CheckSquare className="w-5 h-5 text-indigo-600" /> : <Square className="w-5 h-5" />}
                      </button>
                    )}
                    <img
                      src={student.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'}
                      alt={student.name}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#090D16] break-words">{student.name}</h3>
                      <p className="text-xs font-mono text-indigo-700 font-bold break-all">{student.reg_no}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold badge-glass-indigo shrink-0">
                    {student.added_by || 'MENTOR'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-2 p-2.5 rounded-xl glass-nested text-xs">
                  <div className="min-w-0">
                    <dt className="text-[10px] uppercase font-bold text-[#334155]">Passcode (DOB)</dt>
                    <dd className="font-mono text-[#090D16] font-semibold break-all">{student.dob || '—'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[10px] uppercase font-bold text-[#334155]">Department</dt>
                    <dd className="text-[#1E293B] font-medium break-words">
                      {student.department || 'Artificial Intelligence & Data Science'}
                    </dd>
                  </div>
                </dl>

                {canManage && (
                  <div className="flex items-center gap-2 pt-1">
                    {onEditStudent && (
                      <button
                        type="button"
                        onClick={() => onEditStudent(student)}
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIds(new Set([student.reg_no]));
                        setShowConfirmModal(true);
                      }}
                      aria-label={`Delete ${student.name}`}
                      className="min-w-[44px] min-h-[44px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* DESKTOP (>= 768px): Semantic Table */}
      <div className="hidden md:block glass-table-wrap">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#1E293B]">
            <thead className="sticky top-0 z-10 bg-white/85 backdrop-blur-md border-b border-slate-200/80 text-[11px] uppercase text-[#334155] tracking-wider font-extrabold">
              <tr>
                {canManage && (
                  <th className="p-2 w-12 text-center">
                    <button
                      type="button"
                      onClick={handleToggleSelectAll}
                      aria-label={isAllSelected ? 'Deselect all students' : 'Select all students'}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#334155] hover:text-indigo-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                    >
                      {isAllSelected ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                    </button>
                  </th>
                )}
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Register Number (Login ID)</th>
                <th className="py-3 px-4">Date of Birth (Passcode)</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Added By</th>
                {canManage && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {pagedStudents.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 5} className="py-12 text-center text-[#334155] text-xs font-medium">
                    {searchQuery ? `No students match "${searchQuery}".` : 'No registered students found.'}
                  </td>
                </tr>
              ) : (
                pagedStudents.map((student) => {
                  const isSelected = selectedIds.has(student.reg_no);
                  return (
                    <tr
                      key={student.reg_no}
                      className={`hover:bg-white/60 transition-colors ${
                        isSelected ? 'bg-indigo-50/75 border-l-2 border-l-indigo-600' : ''
                      }`}
                    >
                      {canManage && (
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleSelectRow(student.reg_no)}
                            aria-label={`Select ${student.name}`}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#334155] hover:text-indigo-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                          >
                            {isSelected ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                          </button>
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={student.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'}
                            alt={student.name}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200"
                          />
                          <span className="font-semibold text-[#090D16] text-xs">{student.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-indigo-700 font-bold text-xs">{student.reg_no}</td>
                      <td className="py-3 px-4 font-mono text-[#090D16] text-xs font-medium">{student.dob || '—'}</td>
                      <td className="py-3 px-4 text-[#1E293B] text-xs font-medium">
                        {student.department || 'Artificial Intelligence & Data Science'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold badge-glass-indigo">
                          {student.added_by || 'MENTOR'}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {onEditStudent && (
                              <button
                                type="button"
                                onClick={() => onEditStudent(student)}
                                className="min-h-[44px] px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedIds(new Set([student.reg_no]));
                                setShowConfirmModal(true);
                              }}
                              aria-label={`Delete ${student.name}`}
                              className="min-w-[44px] min-h-[44px] rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="glass flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[#1E293B]">
          <span className="font-mono text-[11px] font-semibold">
            Page {safePage} of {totalPages} • {filteredStudents.length} students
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

      {/* Confirm Delete Modal */}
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
              {isDeleting ? 'Deleting...' : `Delete ${selectedIds.size} Record(s)`}
            </button>
          </div>
        }
      >
        <p className="text-xs text-[#1E293B] leading-relaxed">
          Are you sure you want to delete <span className="text-rose-700 font-bold">{selectedIds.size}</span> selected student record(s)? This permanently purges their registration, uploaded files, and evaluation data.
        </p>
      </ResponsiveModal>
    </div>
  );
}
