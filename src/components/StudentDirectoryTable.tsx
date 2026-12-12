import React, { useState, useMemo } from "react";
import { Search, Trash2, X, CheckSquare, Square, AlertTriangle, Edit3, UserCheck, Sparkles } from "lucide-react";

export interface StudentRecord {
  reg_no: string;
  name: string;
  dob?: string;
  department?: string;
  photo_url?: string;
  added_by?: string;
  submissionStatus?: "SUBMITTED" | "UNDER_REVIEW" | "EVALUATED" | "PENDING";
  score?: number;
}

interface StudentDirectoryTableProps {
  students: StudentRecord[];
  onDeleteStudents: (regNos: string[]) => Promise<void>;
  onEditStudent?: (student: StudentRecord) => void;
  canManage?: boolean;
}

export default function StudentDirectoryTable({
  students,
  onDeleteStudents,
  onEditStudent,
  canManage = true,
}: StudentDirectoryTableProps): JSX.Element {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // 1. Natural Alphanumeric Sorting by Register Number (Ascending)
  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => {
      const regA = a.reg_no || (a as any).registerNumber || "";
      const regB = b.reg_no || (b as any).registerNumber || "";
      return regA.localeCompare(regB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });
  }, [students]);

  // 2. Instantaneous Search Filtering by Name, Register No, and Department
  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return sortedStudents;
    return sortedStudents.filter((s) => {
      const name = (s.name || "").toLowerCase();
      const reg = (s.reg_no || (s as any).registerNumber || "").toLowerCase();
      const dept = (s.department || "").toLowerCase();
      const addedBy = (s.added_by || "").toLowerCase();
      return name.includes(q) || reg.includes(q) || dept.includes(q) || addedBy.includes(q);
    });
  }, [sortedStudents, searchQuery]);

  // 2. Select All Toggle matching currently filtered search results
  const isAllSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedIds.has(s.reg_no));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      const allFilteredIds = new Set(filteredStudents.map((s) => s.reg_no));
      setSelectedIds(allFilteredIds);
    }
  };

  const handleToggleSelectRow = (regNo: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(regNo)) next.delete(regNo);
      else next.add(regNo);
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  // 3. Batch Delete Execution
  const handleConfirmBatchDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleteStudents(Array.from(selectedIds));
      setSelectedIds(new Set());
      setShowConfirmModal(false);
    } catch (err) {
      console.error("Batch delete error:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Search Bar & Header Controls with Liquid Glassmorphism */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.37)]">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, reg no, department..."
            className="w-full pl-10 pr-9 py-2.5 bg-slate-950/70 border border-white/10 rounded-xl text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 transition-all font-sans"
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

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <span className="text-xs text-slate-400 font-mono">
            Showing <strong className="text-cyan-300 font-bold">{filteredStudents.length}</strong> of {students.length}
          </span>

          {/* Floating Contextual Bulk Delete Bar */}
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 animate-fade-in">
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
      </div>

      {/* Directory Table with Multi-Selection */}
      <div className="overflow-hidden rounded-2xl bg-slate-900/60 backdrop-blur-2xl border border-white/10 shadow-2xl">
        <div className="overflow-x-auto">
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
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Register Number (Login ID)</th>
                <th className="py-3 px-4">Date of Birth (Passcode)</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Added By</th>
                {canManage && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 5} className="py-12 text-center text-slate-400 text-xs">
                    {searchQuery ? (
                      <div>
                        <p className="font-semibold text-slate-300">No students match "{searchQuery}"</p>
                        <p className="text-slate-500 mt-1">Try searching by a different name, reg no, or department.</p>
                      </div>
                    ) : (
                      "No registered students found."
                    )}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const isSelected = selectedIds.has(student.reg_no);
                  return (
                    <tr
                      key={student.reg_no}
                      className={`hover:bg-white/[0.03] transition-colors ${
                        isSelected ? "bg-cyan-950/25 border-l-2 border-l-cyan-400" : ""
                      }`}
                    >
                      {canManage && (
                        <td className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleSelectRow(student.reg_no)}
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
                      <td className="py-3 px-4 flex items-center gap-3">
                        <img
                          src={student.photo_url || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                          alt={student.name}
                          className="w-8 h-8 rounded-full object-cover border border-white/10"
                        />
                        <span className="font-semibold text-white text-xs">{student.name}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-cyan-300 font-bold text-xs">
                        {student.reg_no}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300 text-xs">
                        {student.dob || "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-200 text-xs font-medium">
                        {student.department || "Artificial Intelligence & Data Science"}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-950 border border-white/10 text-cyan-300">
                          {student.added_by || "MENTOR"}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {onEditStudent && (
                            <button
                              onClick={() => onEditStudent(student)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-950/50 hover:bg-indigo-900/60 border border-indigo-500/30 text-indigo-300 hover:text-white transition-all text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Edit Student Record"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSelectedIds(new Set([student.reg_no]));
                              setShowConfirmModal(true);
                            }}
                            className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-600/40 text-rose-300 hover:text-white transition-all inline-flex items-center cursor-pointer"
                            title="Delete Student Record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
              Are you sure you want to delete <span className="text-rose-400 font-bold">{selectedIds.size}</span> selected student record(s)? This action permanently purges their registration, uploaded files, and evaluation data.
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
                {isDeleting ? "Deleting..." : `Delete ${selectedIds.size} Record(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
