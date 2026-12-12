import React, { useState, useMemo } from 'react';
import { Award, AlertTriangle, CheckCircle2, FileText, Eye } from 'lucide-react';
import DocumentPreviewer from './DocumentPreviewer';
import ResponsiveModal from './ResponsiveModal';

export const toInteger = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  const parsed = typeof val === 'string' ? parseFloat(val) : val;
  return isNaN(parsed) || parsed === null || parsed === undefined ? 0 : Math.round(parsed);
};

export const toWholeInt = toInteger;

export default function ContinuousAssessmentBreakdownModal({
  isOpen,
  onClose,
  data,
  userRole,
  onSaveFacultyMarks,
}) {
  const crit4Obj = (data?.criteria || []).find((c) => c.id === 'crit_4');
  const crit5Obj = (data?.criteria || []).find((c) => c.id === 'crit_5');

  const [criterion4Score, setCriterion4Score] = useState(toInteger(crit4Obj?.score ?? 0));
  const [criterion5Score, setCriterion5Score] = useState(toInteger(crit5Obj?.score ?? 0));
  const [isSaving, setIsSaving] = useState(false);
  const [showDocPreview, setShowDocPreview] = useState(false);

  const aiCriteria = useMemo(() => {
    const matched = (data?.criteria || []).filter(
      (c) => c.id === 'crit_1' || c.id === 'crit_2' || c.id === 'crit_3' || (c.evaluator === 'AI' && c.id !== 'crit_4' && c.id !== 'crit_5')
    );
    if (matched.length > 0) return matched;
    return (data?.criteria || []).slice(0, 3);
  }, [data?.criteria]);

  if (!isOpen) return null;

  const mentorTotal = Math.round(Number(criterion4Score || 0) + Number(criterion5Score || 0));
  const aiTotal = Math.round(aiCriteria.reduce((sum, c) => sum + toInteger(c.score || 0), 0));

  const totalBaseScore = aiTotal + mentorTotal;
  const penalty = Math.round(toInteger(data?.penaltyMarks || 0));
  const finalMark100 = Math.max(0, totalBaseScore - penalty);
  const caFinalMark20 = Math.round(finalMark100 / 5);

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
    <>
      <ResponsiveModal
        isOpen={isOpen}
        onClose={onClose}
        title="Continuous Assessment (CA) Evaluation Breakdown"
        subtitle="Autonomous ABL 100-Mark Rubric & 20-Mark CA Conversion"
        icon={
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
            <Award className="w-5 h-5" />
          </div>
        }
        maxWidth="max-w-2xl"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 rounded-xl bg-white border border-slate-200 cursor-pointer"
            >
              Close
            </button>
            {userRole !== 'STUDENT' && onSaveFacultyMarks && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="min-h-[44px] px-5 py-2.5 text-xs font-bold text-white btn-indigo rounded-xl shadow-md active:scale-[0.97] cursor-pointer disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save & Finalize Assessment'}
              </button>
            )}
          </div>
        }
      >
        <div className="space-y-5 min-w-0">
          {/* ABL Activity Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 min-w-0">
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                ABL Activity Type
              </span>
              <h3 className="text-sm font-bold text-slate-950 break-words">
                {data?.activityType || 'Case Study Analysis'}
              </h3>
              {data?.studentName && (
                <p className="text-[11px] text-slate-700 font-medium mt-0.5 break-words">
                  Student: <span className="font-bold text-slate-950">{data.studentName}</span>
                  {data.registerNumber && ` (${data.registerNumber})`}
                </p>
              )}
              {(data?.submissionId || data?.fileUrl) && (
                <button
                  type="button"
                  onClick={() => setShowDocPreview(true)}
                  className="mt-2.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
                >
                  <Eye className="w-4 h-4" />
                  <span>Inspect Student Document</span>
                </button>
              )}
            </div>
            <div className="sm:text-right shrink-0">
              <span className="text-[10px] font-bold text-slate-600 block">Submission Timestamp</span>
              <span className="text-xs font-mono font-bold text-slate-800">
                {data?.submissionTimestamp || 'Recently recorded'}
              </span>
            </div>
          </div>

          {/* 5-Criteria Rubric Section */}
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                5-Criteria Rubric Breakdown (20 Marks Each)
              </span>
              <span className="text-[11px] font-bold text-slate-600">Standardized 100-Mark Scale</span>
            </div>

            {aiCriteria.map((crit, idx) => {
              const currentVal = toInteger(crit.score || 0);
              const percentage = Math.min(100, Math.max(0, (currentVal / 20) * 100));

              return (
                <div key={crit.id || idx} className="p-4 rounded-2xl bg-white/75 border border-slate-200/80 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-bold text-slate-900 break-words">{crit.name}</h4>
                        <span className="bg-cyan-50 text-cyan-800 border border-cyan-200 px-2 py-0.5 rounded-md text-[9px] font-extrabold">
                          AI Evaluated (20M)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 font-medium mt-1 leading-normal break-words">
                        {crit.feedback || 'Autonomous technical and contextual AI evaluation.'}
                      </p>
                    </div>

                    <div className="flex flex-col items-end shrink-0">
                      <div className="flex items-baseline gap-1 font-mono">
                        <span className="text-sm font-black text-indigo-700">{currentVal}</span>
                        <span className="text-xs font-semibold text-slate-600">/ 20</span>
                      </div>
                      <span
                        className={`mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          crit.gradeBadge === 'Excellent' || currentVal >= 18
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                        }`}
                      >
                        {crit.gradeBadge || (currentVal >= 18 ? 'Excellent' : currentVal >= 14 ? 'Good' : 'Satisfactory')}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {/* Criteria 4 & 5 */}
            {[
              {
                title: crit4Obj?.name || 'Presentation, Communication & Visual Clarity',
                score: criterion4Score,
                setScore: setCriterion4Score,
              },
              {
                title: crit5Obj?.name || 'Report Quality, Evidence & Timely Submission',
                score: criterion5Score,
                setScore: setCriterion5Score,
              },
            ].map((item, cIdx) => (
              <div key={cIdx} className="p-4 rounded-2xl bg-white/75 border border-slate-200/80 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-bold text-slate-900 break-words">{item.title}</h4>
                      <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Faculty Assessed (20M)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 font-medium mt-1">
                      To be assessed directly by Faculty Mentor.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 font-mono shrink-0">
                    {userRole === 'STUDENT' ? (
                      <span className="text-sm font-black text-indigo-700">{item.score}</span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={item.score}
                        onChange={(e) => item.setScore(Math.min(20, Math.max(0, Math.round(Number(e.target.value)))))}
                        className="w-14 min-h-[44px] py-1 bg-slate-50 border border-indigo-200 rounded-lg text-center text-xs font-bold text-indigo-700 focus:outline-none"
                      />
                    )}
                    <span className="text-xs font-semibold text-slate-600">/ 20</span>
                  </div>
                </div>

                {userRole !== 'STUDENT' && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold text-slate-600 mr-1">Quick Mark:</span>
                    {[0, 5, 10, 15, 20].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => item.setScore(val)}
                        className={`min-w-[44px] min-h-[44px] px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          item.score === val
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
                    style={{ width: `${Math.min(100, Math.max(0, (item.score / 20) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Light Liquid Glass Computation Strip */}
          <div className="p-4 sm:p-5 rounded-2xl glass space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wide text-[#090D16] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-indigo-600" />
                Continuous Assessment Mark Computation
              </span>
              <span className="px-2.5 py-0.5 rounded-full badge-glass-emerald text-[10px] font-extrabold">
                Continuous Assessment (CA) Weightage: 20 Marks
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1 text-center">
              <div className="p-3 rounded-xl bg-white/75 border border-slate-200/85">
                <span className="text-[9px] font-bold text-[#334155] uppercase tracking-wider block">TOTAL BASE SCORE</span>
                <span className="text-base font-black font-mono text-[#090D16] mt-1 block">
                  {totalBaseScore} <span className="text-xs font-semibold text-[#334155]">/ 100</span>
                </span>
              </div>

              <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200/80">
                <span className="text-[9px] font-bold text-rose-800 uppercase tracking-wider block">FORMAT PENALTY</span>
                <span className="text-base font-black font-mono text-rose-700 mt-1 block">-{penalty}</span>
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200/80">
                <span className="text-[9px] font-bold text-indigo-800 uppercase tracking-wider block">FINAL MARK (100)</span>
                <span className="text-base font-black font-mono text-indigo-700 mt-1 block">
                  {finalMark100} <span className="text-xs font-semibold text-indigo-600">/ 100</span>
                </span>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/80">
                <span className="text-[9px] font-bold text-emerald-800 uppercase tracking-wider block">CA FINAL (20)</span>
                <span className="text-base font-black font-mono text-emerald-700 mt-1 block">
                  {caFinalMark20} <span className="text-xs font-semibold text-emerald-600">/ 20</span>
                </span>
              </div>
            </div>
          </div>

          {data?.formatViolations && data.formatViolations.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-rose-700 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Format Audit Violations (Institutional Template)</span>
              </div>
              <ul className="space-y-1 pl-6 list-disc text-[11px] text-slate-700 leading-relaxed">
                {data.formatViolations.map((v, i) => (
                  <li key={i} className="break-words">{v}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Key Strengths</span>
              </div>
              <ul className="space-y-1.5 pl-4 list-disc text-[11px] text-slate-700 leading-relaxed">
                {data?.strengths && data.strengths.length > 0 ? (
                  data.strengths.map((s, idx) => <li key={idx} className="break-words">{s}</li>)
                ) : (
                  <li className="text-slate-600 italic">No specific strengths recorded.</li>
                )}
              </ul>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Missing Concepts</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-center">
                <span className="text-[11px] font-mono text-slate-700 font-semibold break-words">
                  {data?.missingConcepts && data.missingConcepts.length > 0
                    ? data.missingConcepts.join(', ')
                    : 'Full core concept coverage achieved.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </ResponsiveModal>

      {showDocPreview && (
        <DocumentPreviewer
          submissionId={data?.submissionId}
          fileName={data?.fileName}
          fileUrl={data?.fileUrl}
          studentName={data?.studentName}
          registerNumber={data?.registerNumber}
          userRole={userRole}
          onClose={() => setShowDocPreview(false)}
        />
      )}
    </>
  );
}
