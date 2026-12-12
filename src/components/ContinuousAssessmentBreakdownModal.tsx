import React, { useState, useMemo } from "react";
import { X, Award, AlertTriangle, CheckCircle2, FileText, Eye } from "lucide-react";
import DocumentPreviewer from "./DocumentPreviewer";

// Strict Whole-Integer Rounding Formatter Utility
export const toInteger = (val: number | string | null | undefined): number => {
  if (val === null || val === undefined || val === "") return 0;
  const parsed = typeof val === "string" ? parseFloat(val) : val;
  return isNaN(parsed as number) ? 0 : Math.round(parsed as number);
};

export const toWholeInt = toInteger;

export interface ModalCriterion {
  id: string;
  name: string;
  score: number;
  maxScore?: number;
  evaluator: "AI" | "FACULTY" | "MENTOR";
  feedback?: string;
  gradeBadge?: string;
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: {
    studentName?: string;
    registerNumber?: string;
    submissionId?: string;
    fileName?: string;
    fileUrl?: string;
    activityType: string;
    submissionTimestamp: string;
    criteria: ModalCriterion[];
    formatViolations?: string[];
    penaltyMarks?: number;
    strengths?: string[];
    missingConcepts?: string[];
  };
  userRole: "STUDENT" | "MENTOR" | "HOD" | "ADMIN";
  onSaveFacultyMarks?: (marks: Record<string, number>) => Promise<void>;
}

export default function ContinuousAssessmentBreakdownModal({
  isOpen,
  onClose,
  data,
  userRole,
  onSaveFacultyMarks,
}: ModalProps): JSX.Element | null {
  if (!isOpen) return null;

  // Criteria 4 & 5 initial scores
  const crit4Obj = data.criteria.find((c) => c.id === "crit_4");
  const crit5Obj = data.criteria.find((c) => c.id === "crit_5");

  const [criterion4Score, setCriterion4Score] = useState<number>(
    toInteger(crit4Obj?.score ?? 0)
  );
  const [criterion5Score, setCriterion5Score] = useState<number>(
    toInteger(crit5Obj?.score ?? 0)
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showDocPreview, setShowDocPreview] = useState<boolean>(false);

  // Criteria 1 to 3 (AI-Evaluated, 60 Marks Max)
  const aiCriteria = useMemo(() => {
    const matched = data.criteria.filter(
      (c) => c.id === "crit_1" || c.id === "crit_2" || c.id === "crit_3" || (c.evaluator === "AI" && c.id !== "crit_4" && c.id !== "crit_5")
    );
    if (matched.length > 0) return matched;
    return data.criteria.slice(0, 3);
  }, [data.criteria]);

  // Calculation: AI (60M max) + Mentor (40M max)
  const mentorTotal = Math.round(Number(criterion4Score || 0) + Number(criterion5Score || 0)); // Max 40
  const aiTotal = Math.round(
    aiCriteria.reduce((sum, c) => sum + toInteger(c.score || 0), 0)
  ); // Max 60

  const totalBaseScore = aiTotal + mentorTotal; // Max 100
  const penalty = Math.round(toInteger(data.penaltyMarks || 0));
  const finalMark100 = Math.max(0, totalBaseScore - penalty);
  const caFinalMark20 = Math.round(finalMark100 / 5); // Whole integer

  const handleSave = async () => {
    if (!onSaveFacultyMarks) return;
    setIsSaving(true);
    try {
      await onSaveFacultyMarks({
        crit_4: criterion4Score,
        crit_5: criterion5Score,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Outer Modal Wrapper: Light Institutional Theme */}
      <div className="relative w-full max-w-2xl my-8 rounded-3xl bg-white text-slate-900 border border-slate-200 shadow-2xl overflow-hidden animate-modal-enter">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-600">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                Continuous Assessment (CA) Evaluation Breakdown
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Autonomous ABL 100-Mark Rubric &amp; 20-Mark CA Conversion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {/* ABL Activity Strip */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-500">
                ABL ACTIVITY TYPE
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                {data.activityType || "Case Study Analysis"}
              </h3>
              {data.studentName && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Student: <span className="font-semibold text-slate-800">{data.studentName}</span>
                  {data.registerNumber && ` (${data.registerNumber})`}
                </p>
              )}
              {(data.submissionId || data.fileUrl) && (
                <button
                  type="button"
                  onClick={() => setShowDocPreview(true)}
                  className="mt-2.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-sm cursor-pointer active:scale-95"
                  title="Inspect exact student document in full format"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Inspect Student Document</span>
                </button>
              )}
            </div>
            <div className="text-right">
              <span className="text-[10px] font-semibold text-slate-400 block">
                Submission Timestamp
              </span>
              <span className="text-xs font-mono font-bold text-slate-700">
                {data.submissionTimestamp || "Recently recorded"}
              </span>
            </div>
          </div>

          {/* 5-Criteria Rubric Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-indigo-500" />
                5-Criteria Rubric Breakdown (20 Marks Each)
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                Standardized 100-Mark Scale
              </span>
            </div>

            {/* Criteria 1 to 3: AI-Evaluated (60 Marks Max) */}
            {aiCriteria.map((crit, idx) => {
              const currentVal = toInteger(crit.score || 0);
              const percentage = Math.min(100, Math.max(0, (currentVal / 20) * 100));

              return (
                <div
                  key={crit.id || idx}
                  className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-bold text-slate-800">{crit.name}</h4>
                        <span className="bg-cyan-50 text-cyan-700 border border-cyan-200 px-2 py-0.5 rounded-md text-[9px] font-extrabold tracking-wide">
                          AI Evaluated (20M)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-normal">
                        {crit.feedback || "Autonomous technical and contextual AI evaluation."}
                      </p>
                    </div>

                    <div className="flex flex-col items-end shrink-0">
                      <div className="flex items-baseline gap-1 font-mono">
                        <span className="text-sm font-black text-indigo-600">
                          {currentVal}
                        </span>
                        <span className="text-xs text-slate-400">/ 20</span>
                      </div>

                      <span
                        className={`mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          crit.gradeBadge === "Excellent" || currentVal >= 18
                            ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                            : "bg-cyan-50 text-cyan-600 border border-cyan-200"
                        }`}
                      >
                        {crit.gradeBadge || (currentVal >= 18 ? "Excellent" : currentVal >= 14 ? "Good" : "Satisfactory")}
                      </span>
                    </div>
                  </div>

                  {/* Gradient Progress Bar */}
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {/* Criterion 4 (Faculty Mentor Assessed - 20M Max) */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-slate-800">
                      {crit4Obj?.name || "Presentation, Communication & Visual Clarity"}
                    </h4>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Faculty Assessed (20M)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">To be assessed directly by Faculty Mentor.</p>
                </div>
                <div className="flex items-center gap-1 font-mono">
                  {userRole === "STUDENT" ? (
                    <span className="text-sm font-black text-indigo-600">{criterion4Score}</span>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={criterion4Score}
                      onChange={(e) => setCriterion4Score(Math.min(20, Math.max(0, Math.round(Number(e.target.value)))))}
                      className="w-12 py-1 bg-slate-50 border border-indigo-200 rounded-lg text-center text-xs font-bold text-indigo-700 focus:outline-none"
                    />
                  )}
                  <span className="text-xs text-slate-400">/ 20</span>
                </div>
              </div>

              {userRole !== "STUDENT" && (
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-semibold text-slate-400">Quick Mark:</span>
                  {[0, 5, 10, 15, 20].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCriterion4Score(val)}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        criterion4Score === val ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              )}

              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-1.5 rounded-full bg-indigo-600 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, (criterion4Score / 20) * 100))}%` }}
                />
              </div>
            </div>

            {/* Criterion 5 (Faculty Mentor Assessed - 20M Max) */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-slate-800">
                      {crit5Obj?.name || "Report Quality, Evidence & Timely Submission"}
                    </h4>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Faculty Assessed (20M)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">To be assessed directly by Faculty Mentor.</p>
                </div>
                <div className="flex items-center gap-1 font-mono">
                  {userRole === "STUDENT" ? (
                    <span className="text-sm font-black text-indigo-600">{criterion5Score}</span>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={criterion5Score}
                      onChange={(e) => setCriterion5Score(Math.min(20, Math.max(0, Math.round(Number(e.target.value)))))}
                      className="w-12 py-1 bg-slate-50 border border-indigo-200 rounded-lg text-center text-xs font-bold text-indigo-700 focus:outline-none"
                    />
                  )}
                  <span className="text-xs text-slate-400">/ 20</span>
                </div>
              </div>

              {userRole !== "STUDENT" && (
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-semibold text-slate-400">Quick Mark:</span>
                  {[0, 5, 10, 15, 20].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCriterion5Score(val)}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        criterion5Score === val ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              )}

              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-1.5 rounded-full bg-indigo-600 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, (criterion5Score / 20) * 100))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Obsidian Computation Strip */}
          <div className="p-5 rounded-2xl bg-[#090d16] text-white shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wide text-cyan-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Continuous Assessment Mark Computation
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-600/40 text-[10px] font-extrabold text-emerald-300">
                Continuous Assessment (CA) Weightage: 20 Marks
              </span>
            </div>

            {/* 4 Modular Metric Cells */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1 text-center">
              {/* Box 1: TOTAL BASE SCORE */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  TOTAL BASE SCORE
                </span>
                <span className="text-base font-black font-mono text-white mt-1 block">
                  {totalBaseScore} <span className="text-xs font-normal text-slate-400">/ 100</span>
                </span>
              </div>

              {/* Box 2: FORMAT PENALTY */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  FORMAT PENALTY
                </span>
                <span className="text-base font-black font-mono text-rose-400 mt-1 block">
                  -{penalty}
                </span>
              </div>

              {/* Box 3: FINAL MARK (100 SCALE) */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  FINAL MARK (100 SCALE)
                </span>
                <span className="text-base font-black font-mono text-cyan-300 mt-1 block">
                  {finalMark100} <span className="text-xs font-normal text-slate-400">/ 100</span>
                </span>
              </div>

              {/* Box 4: CA FINAL MARK (20 SCALE) */}
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40">
                <span className="text-[9px] font-bold text-emerald-300 uppercase tracking-wider block">
                  CA FINAL MARK (20 SCALE)
                </span>
                <span className="text-base font-black font-mono text-emerald-400 mt-1 block">
                  {caFinalMark20} <span className="text-xs font-normal text-emerald-500">/ 20</span>
                </span>
              </div>
            </div>
          </div>

          {/* Format Audit Violations Warning */}
          {data.formatViolations && data.formatViolations.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200/80 space-y-2">
              <div className="flex items-center gap-2 text-rose-600 font-bold text-xs">
                <AlertTriangle className="w-4 h-4" />
                <span>Format Audit Violations (Institutional Template)</span>
              </div>
              <ul className="space-y-1 pl-6 list-disc text-[11px] text-slate-600 leading-relaxed">
                {data.formatViolations.map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Bottom Analytics Split */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left: Key Strengths */}
            <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4" />
                <span>Key Strengths</span>
              </div>
              <ul className="space-y-1.5 pl-4 list-disc text-[11px] text-slate-600 leading-relaxed">
                {data.strengths && data.strengths.length > 0 ? (
                  data.strengths.map((s, idx) => <li key={idx}>{s}</li>)
                ) : (
                  <li className="text-slate-400 italic">No specific strengths recorded.</li>
                )}
              </ul>
            </div>

            {/* Right: Missing Concepts */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Missing Concepts</span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200 text-center">
                <span className="text-[10px] font-mono text-slate-500">
                  {data.missingConcepts && data.missingConcepts.length > 0
                    ? data.missingConcepts.join(", ")
                    : "Full core concept coverage achieved."}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Bar (Interactive for Mentor/HOD, Hidden for Student) */}
        <div className="flex items-center justify-end gap-3 p-4 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Close
          </button>
          {userRole !== "STUDENT" && onSaveFacultyMarks && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSaving ? "Saving..." : "Save & Finalize Assessment"}
            </button>
          )}
        </div>
      </div>

      {/* Exact Original Document Inspector Modal */}
      {showDocPreview && (
        <DocumentPreviewer
          submissionId={data.submissionId}
          fileName={data.fileName}
          fileUrl={data.fileUrl}
          studentName={data.studentName}
          registerNumber={data.registerNumber}
          onClose={() => setShowDocPreview(false)}
        />
      )}
    </div>
  );
}
