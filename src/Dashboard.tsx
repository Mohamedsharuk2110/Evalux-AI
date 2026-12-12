import React, { useState, useEffect, useRef, FormEvent, ChangeEvent, Suspense, lazy } from 'react';
import { 
  ShieldCheck, UserCheck, GraduationCap, FileText, CheckCircle2, 
  AlertTriangle, Clock, RefreshCw, UploadCloud, Database, Lock, 
  Search, Plus, Trash2, Edit3, ExternalLink, Award, FileSpreadsheet,
  Activity, Layers, ArrowRight, X, UserPlus, Eye, EyeOff, AlertOctagon,
  Calendar, CheckSquare, ListOrdered, Camera, Filter, Check, Building2,
  Download, FileUp, Sparkles, User, Sliders, KeyRound
} from 'lucide-react';
import SpaceCanvasBackground, { SpaceCanvasHandle } from './components/SpaceCanvasBackground';
import StudentFileUploader from './components/StudentFileUploader';
import StudentSubmissionManager, { SubmissionStatus } from './components/StudentSubmissionManager';
import StudentUploadSection from './components/StudentUploadSection';
import HodMentorManager from './components/HodMentorManager';
import StudentDirectoryTable from './components/StudentDirectoryTable';
import EvaluationGradingHub from './components/EvaluationGradingHub';
import DocumentViewer from './components/DocumentViewer';
import MarkAllocationModal, { toWholeInt, toInteger } from './components/MarkAllocationModal';
import ContinuousAssessmentBreakdownModal from './components/ContinuousAssessmentBreakdownModal';
import StudentAiAssistant from './components/StudentAiAssistant';
import AiLiveOrb from './components/AiLiveOrb';
import {
  ASSIGNMENT_RUBRICS_MASTER,
  getRubricSchemaForActivity,
  AssignmentTypeSchema,
  RubricCriterion
} from './config/assignmentRubrics';

const NODE_API_BASE = 'http://localhost:5000/api';
const PYTHON_API_BASE = 'http://localhost:8000/api';
const API_BASE = PYTHON_API_BASE;

export interface User {
  user_id: string;
  role: 'ADMIN' | 'HOD' | 'MENTOR' | 'STUDENT';
  name: string;
  department: string;
  reg_no?: string;
  dob?: string;
  photo_url?: string;
}

export interface Student {
  reg_no: string;
  name: string;
  dob: string;
  department: string;
  photo_url?: string;
  added_by?: string;
  created_at?: string;
}

export interface Assignment {
  id: string;
  subject_name: string;
  assignment_number: string;
  activity_type: string;
  topic_title: string;
  description: string;
  announcement_date?: string;
  deadline: string;
  reference_key: string;
  sheet_url: string;
  turnout_metric?: string;
  turnout_percentage?: number;
  is_closed?: boolean;
  status_badge?: string;
}

export interface CriterionScore {
  id?: string;
  name: string;
  score: number;
  level: string;
  evaluator?: 'AI' | 'MENTOR';
  justification?: string;
  max_score?: number;
}

export const AI_CRITERIA_SPECS = [
  { id: "title_and_problem", name: "Title & Problem Formulation", max_score: 5, description: "Clarity of research title, objective boundaries, and problem statement." },
  { id: "executive_summary", name: "Executive Summary & Abstract", max_score: 5, description: "Synthesis, problem context, proposed methodology, and key quantitative takeaways." },
  { id: "literature_survey", name: "Literature Survey & Academic Citations", max_score: 10, description: "Critical survey of related works, academic citations, and gap identification." },
  { id: "formatting_structure", name: "Structural Layout & Document Formatting", max_score: 5, description: "Institutional document template compliance, hierarchy, and layout integrity." },
  { id: "algorithmic_rigor", name: "Mathematical Modeling & Algorithmic Rigor", max_score: 10, description: "Formal equations, algorithmic pseudocode, and mathematical derivations." },
  { id: "technical_architecture", name: "Technical Architecture & Module Separation", max_score: 15, description: "System architecture diagrams, data flow models, and design patterns." },
  { id: "results_analysis", name: "Results, Experimental Analysis & Metrics", max_score: 10, description: "Quantitative performance benchmarks, data telemetry, and metric validation." },
  { id: "language_and_rigor", name: "Language Syntax, Grammar & Scholarly Rigor", max_score: 5, description: "Academic tone, syntactic accuracy, grammatical precision, and technical vocabulary." }
];

export const FACULTY_CRITERIA_SPECS = [
  { id: "domain_innovation", name: "Domain Innovation & Engineering Novelty", max_score: 10, description: "Originality of the conceptual approach and novelty compared to baselines." },
  { id: "viva_voce", name: "Viva Voce & Oral Defense Articulation", max_score: 10, description: "Depth of technical defense during viva and spontaneous faculty queries." },
  { id: "submission_discipline", name: "Submission Discipline, Ethics & Timeliness", max_score: 5, description: "Punctuality of submission, academic integrity, and adherence to deadlines." },
  { id: "practical_viability", name: "Practical Viability & Industry Readiness", max_score: 10, description: "Feasibility of real-world deployment, resource constraints, and commercial viability." }
];

export interface EvaluationResult {
  activity_type: string;
  criteria_scores: Record<string, CriterionScore>;
  base_score: number;
  format_penalty: number;
  final_mark: number;
  is_mentor_evaluated?: boolean;
  strengths: string[];
  weaknesses: string[];
  missing_concepts: string[];
  format_violations: string[];
}

export interface Submission {
  id: string;
  assignment_id: string;
  reg_no: string;
  student_name: string;
  filename: string;
  file_url: string;
  submitted_at: string;
  evaluation: EvaluationResult;
  verification_status: string;
  is_mentor_evaluated?: boolean;
  human_override?: any;
  mentor_evaluation?: any;
}

export default function Dashboard(): JSX.Element {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('evalux_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loginRole, setLoginRole] = useState<'MENTOR' | 'STUDENT' | 'HOD' | 'ADMIN'>('MENTOR');
  const [userIdInput, setUserIdInput] = useState<string>('7240');
  const [passwordInput, setPasswordInput] = useState<string>('AIDS2024');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const spaceCanvasRef = useRef<SpaceCanvasHandle | null>(null);

  const triggerShake = () => {
    setIsShaking(true);
    setTimeout(() => {
      setIsShaking(false);
    }, 500);
  };

  const handleBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (spaceCanvasRef.current) {
      spaceCanvasRef.current.triggerCosmicBurst(e.clientX, e.clientY);
    }
  };

  // App Data
  const [students, setStudents] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [systemStats, setSystemStats] = useState<any>(null);
  const [activityTypes, setActivityTypes] = useState<string[]>([
    "Case Study Analysis",
    "Mini Project",
    "Group Discussion (GD)",
    "Seminar / Technical Presentation",
    "Poster Presentation",
    "Online / Offline Quiz",
    "Virtual Laboratory / Simulation",
    "Problem-Based Learning (PBL) / GATE Question Solving",
    "Peer Teaching / Flipped Classroom",
    "Model Development / Prototype Design",
    "Research Paper Review / Literature Survey",
    "Industrial Case Study / Field Visit Report"
  ]);

  // Mentor / HOD Navigation Tabs
  const [activeTab, setActiveTab] = useState<'assignments' | 'students' | 'evaluations' | 'mentors'>('assignments');
  const [adminTab, setAdminTab] = useState<'audit' | 'settings'>('audit');
  const [selectedAssignmentFilter, setSelectedAssignmentFilter] = useState<string>('ALL');

  // Submissions Tab Split (Submitted vs. Pending)
  const [evaluationSubTab, setEvaluationSubTab] = useState<'submitted' | 'pending'>('submitted');

  // Modals state
  const [showCreateAssignmentModal, setShowCreateAssignmentModal] = useState<boolean>(false);
  const [showEditAssignmentModal, setShowEditAssignmentModal] = useState<Assignment | null>(null);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState<Assignment | null>(null);
  const [showOnboardStudentModal, setShowOnboardStudentModal] = useState<boolean>(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState<boolean>(false);
  const [showEditStudentModal, setShowEditStudentModal] = useState<Student | null>(null);
  const [showSubmissionModal, setShowSubmissionModal] = useState<Assignment | null>(null);
  const [showMentorModal, setShowMentorModal] = useState<Submission | null>(null);
  const [showOverrideModal, setShowOverrideModal] = useState<Submission | null>(null);
  const [showFeedbackModal, setShowFeedbackModal] = useState<Submission | null>(null);

  // Dedicated Dual-Cell 40-Mark Entry Modal State (20 + 20)
  const [showDualCellModal, setShowDualCellModal] = useState<Submission | null>(null);
  const [dualCellScores, setDualCellScores] = useState<{ c4: number; c5: number }>({ c4: 16, c5: 16 });
  const [dualCellPenalty, setDualCellPenalty] = useState<number>(0);
  const [dualCellFeedback, setDualCellFeedback] = useState<string>('Dual-cell continuous assessment allocation (20+20) verified by faculty.');
  const [dualCellSubmitting, setDualCellSubmitting] = useState<boolean>(false);

  // Consolidated Master Grade Ledger Preview Modal
  const [showMasterLedgerModal, setShowMasterLedgerModal] = useState<boolean>(false);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [ledgerSearch, setLedgerSearch] = useState<string>('');
  const [loadingLedger, setLoadingLedger] = useState<boolean>(false);

  // In-App Document Viewer Modal State
  const [isViewerOpen, setIsViewerOpen] = useState<boolean>(false);
  const [selectedDocumentUrl, setSelectedDocumentUrl] = useState<string>('');
  const [selectedDocumentName, setSelectedDocumentName] = useState<string>('');
  const [selectedDocumentStudent, setSelectedDocumentStudent] = useState<string>('');
  const [selectedDocumentRegNo, setSelectedDocumentRegNo] = useState<string>('');
  const [selectedDocumentSubId, setSelectedDocumentSubId] = useState<string>('');
  const [renderedHtml, setRenderedHtml] = useState<string>('');
  const [isLoadingDoc, setIsLoadingDoc] = useState<boolean>(false);

  const openDocumentViewer = async (fileUrl: string, filename: string, studentName?: string, regNo?: string, subId?: string) => {
    // Ensure absolute or proxy-accessible URL
    let resolvedUrl = fileUrl || '';
    if (resolvedUrl && !resolvedUrl.startsWith('http://') && !resolvedUrl.startsWith('https://') && !resolvedUrl.startsWith('blob:')) {
      if (resolvedUrl.startsWith('/uploads')) {
        resolvedUrl = `${API_BASE.replace('/api', '')}${resolvedUrl}`;
      } else if (resolvedUrl.startsWith('uploads')) {
        resolvedUrl = `${API_BASE.replace('/api', '')}/${resolvedUrl}`;
      }
    }

    // Cache-Busting: Append timestamp parameter ?t=Date.now()
    let cacheBustedUrl = resolvedUrl;
    if (resolvedUrl && !resolvedUrl.startsWith('blob:')) {
      const sep = resolvedUrl.includes('?') ? '&' : '?';
      cacheBustedUrl = `${resolvedUrl}${sep}t=${Date.now()}`;
    }

    setSelectedDocumentUrl(cacheBustedUrl);
    setSelectedDocumentName(filename || 'Document');
    setSelectedDocumentStudent(studentName || '');
    setSelectedDocumentRegNo(regNo || '');
    setSelectedDocumentSubId(subId || '');
    setIsViewerOpen(true);
    setRenderedHtml('');

    const ext = (filename || '').split('.').pop()?.toLowerCase() || '';

    if (ext === 'docx') {
      setIsLoadingDoc(true);
      try {
        const res = await fetch(cacheBustedUrl);
        const arrayBuffer = await res.arrayBuffer();
        const mammothModule = await import('mammoth');
        const mammoth = mammothModule.default || mammothModule;
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (result.value && result.value.trim().length > 0) {
          setRenderedHtml(result.value);
        } else {
          // Fallback to server-side preview-html or parse-document
          const backendRes = await fetch(`${API_BASE}/documents/preview-html?file_url=${encodeURIComponent(cacheBustedUrl)}`);
          const data = await backendRes.json();
          if (data.html_content && data.html_content.trim().length > 0) {
            setRenderedHtml(data.html_content);
          } else {
            // Trigger python parsing endpoint
            const parseRes = await fetch(`${API_BASE}/parse-document?file_url=${encodeURIComponent(cacheBustedUrl)}`);
            const parseData = await parseRes.json();
            if (parseData.text_content) {
              const esc = parseData.text_content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
              setRenderedHtml(`<pre class="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 p-4 bg-slate-50 rounded-xl border border-slate-200">${esc}</pre>`);
            } else {
              setRenderedHtml('<p class="text-slate-500 italic">No content available.</p>');
            }
          }
        }
      } catch (err) {
        console.warn('Client mammoth conversion error, falling back to server-side preview:', err);
        try {
          const backendRes = await fetch(`${API_BASE}/documents/preview-html?file_url=${encodeURIComponent(cacheBustedUrl)}`);
          const data = await backendRes.json();
          if (data.html_content && !data.html_content.includes("Failed to render")) {
            setRenderedHtml(data.html_content);
          } else {
            // Trigger python parsing endpoint
            const parseRes = await fetch(`${API_BASE}/parse-document?file_url=${encodeURIComponent(cacheBustedUrl)}`);
            const parseData = await parseRes.json();
            if (parseData.text_content) {
              const esc = parseData.text_content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
              setRenderedHtml(`<pre class="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 p-4 bg-slate-50 rounded-xl border border-slate-200">${esc}</pre>`);
            } else {
              setRenderedHtml('<div class="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">Failed to render document preview.</div>');
            }
          }
        } catch (serverErr) {
          setRenderedHtml('<div class="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">Failed to render document preview.</div>');
        }
      } finally {
        setIsLoadingDoc(false);
      }
    } else if (ext === 'pptx' || ext === 'ppt') {
      setIsLoadingDoc(true);
      try {
        const backendRes = await fetch(`${API_BASE}/documents/preview-html?file_url=${encodeURIComponent(cacheBustedUrl)}`);
        const data = await backendRes.json();
        if (data.html_content) {
          setRenderedHtml(data.html_content);
        } else {
          const parseRes = await fetch(`${API_BASE}/parse-document?file_url=${encodeURIComponent(cacheBustedUrl)}`);
          const parseData = await parseRes.json();
          if (parseData.text_content) {
            const esc = parseData.text_content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            setRenderedHtml(`<pre class="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 p-4 bg-slate-50 rounded-xl border border-slate-200">${esc}</pre>`);
          } else {
            setRenderedHtml('<p class="text-slate-500 italic">No slides available.</p>');
          }
        }
      } catch (err) {
        setRenderedHtml('<div class="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">Failed to render presentation preview.</div>');
      } finally {
        setIsLoadingDoc(false);
      }
    } else if (ext === 'txt') {
      setIsLoadingDoc(true);
      try {
        const res = await fetch(cacheBustedUrl);
        const text = await res.text();
        const escaped = text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        setRenderedHtml(`<pre class="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 p-4 bg-slate-50 rounded-xl border border-slate-200">${escaped}</pre>`);
      } catch (err) {
        try {
          const parseRes = await fetch(`${API_BASE}/parse-document?file_url=${encodeURIComponent(cacheBustedUrl)}`);
          const parseData = await parseRes.json();
          if (parseData.text_content) {
            const esc = parseData.text_content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            setRenderedHtml(`<pre class="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 p-4 bg-slate-50 rounded-xl border border-slate-200">${esc}</pre>`);
          } else {
            setRenderedHtml('<p class="text-rose-600">Failed to load text document.</p>');
          }
        } catch (e) {
          setRenderedHtml('<p class="text-rose-600">Failed to load text document.</p>');
        }
      } finally {
        setIsLoadingDoc(false);
      }
    } else {
      setIsLoadingDoc(false);
    }
  };

  // Form States
  const [newAsg, setNewAsg] = useState({
    subject_name: 'Artificial Intelligence & Data Science',
    assignment_number: 'Activity 1',
    activity_type: 'Case Study Analysis',
    topic_title: 'Autonomous Evaluation Systems Architecture',
    description: 'Activity-Based Learning evaluation for RAG architecture and format validation.',
    deadline: '2026-12-31T23:59:59',
    reference_key: '',
    sheet_url: 'https://docs.google.com/spreadsheets/d/1_MARK_ALLOCATOR_PRIMARY_SHEET/edit'
  });

  const [newStudent, setNewStudent] = useState({
    name: '',
    reg_no: '',
    dob: '',
    department: 'Artificial Intelligence & Data Science',
    photo_url: '',
    added_by: 'MENTOR'
  });

  const [editStudentData, setEditStudentData] = useState({
    name: '',
    reg_no: '',
    dob: '',
    department: 'Artificial Intelligence & Data Science',
    photo_url: ''
  });

  const [photoUploading, setPhotoUploading] = useState<boolean>(false);
  const [editPhotoUploading, setEditPhotoUploading] = useState<boolean>(false);
  const [bulkCsvFile, setBulkCsvFile] = useState<File | null>(null);
  const [bulkUploading, setBulkUploading] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<boolean>(false);

  // Mentor Assessment State
  const [mentorScores, setMentorScores] = useState<Record<string, number>>({});
  const [mentorFeedbackNote, setMentorFeedbackNote] = useState<string>('');
  const [mentorFormatPenalty, setMentorFormatPenalty] = useState<number>(0);
  const [mentorSubmitting, setMentorSubmitting] = useState<boolean>(false);

  const [overrideData, setOverrideData] = useState({
    new_base_score: 90,
    new_format_penalty: 0,
    new_final_mark: 90,
    mentor_feedback: 'Score verified by Faculty.'
  });

  const handleRoleSelect = (role: 'MENTOR' | 'STUDENT' | 'HOD' | 'ADMIN') => {
    setLoginRole(role);
    setLoginError('');
    if (role === 'ADMIN') {
      setUserIdInput('7240');
      setPasswordInput('DAIT2349');
    } else if (role === 'HOD') {
      setUserIdInput('7240');
      setPasswordInput('AIDSHOD2349');
    } else if (role === 'MENTOR') {
      setUserIdInput('7240');
      setPasswordInput('AIDS2024');
    } else {
      setUserIdInput('714021104001');
      setPasswordInput('15082003');
    }
  };

  const fetchData = async () => {
    try {
      const [resSt, resAsg, resSub, resLogs, resStats] = await Promise.all([
        fetch(`${API_BASE}/students`).then(r => r.json()),
        fetch(`${API_BASE}/assignments`).then(r => r.json()),
        fetch(`${API_BASE}/submissions`).then(r => r.json()),
        fetch(`${API_BASE}/audit-logs`).then(r => r.json()),
        fetch(`${API_BASE}/system/stats`).then(r => r.json())
      ]);

      if (resSt.students) setStudents(resSt.students);
      if (resAsg.assignments) setAssignments(resAsg.assignments);
      if (resAsg.activity_types) setActivityTypes(resAsg.activity_types);
      if (resSub.submissions) setSubmissions(resSub.submissions);
      if (resLogs.logs) setAuditLogs(resLogs.logs);
      if (resStats) setSystemStats(resStats);
    } catch (err) {
      console.error('Fetch error:', err);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleLogin = async (e: FormEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    setLoading(true);
    setLoginError('');

    const targetRole = loginRole;
    const payload = {
      user_id: userIdInput ? userIdInput.trim() : '',
      password: passwordInput,
      role: targetRole,
      role_claim: targetRole
    };

    try {
      // Primary backend target is FastAPI on API_BASE (http://localhost:8000/api), with fallback to /api/auth/login and NODE_API_BASE
      let res: Response | null = null;
      try {
        res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (primaryErr) {
        try {
          res = await fetch(`/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        } catch (secErr) {
          res = await fetch(`${NODE_API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        }
      }

      // Step 1: Explicitly verify HTTP status immediately (401, 403, 422, etc.)
      if (!res || !res.ok) {
        let errorDetail = '';
        try {
          const errData = await res.json();
          errorDetail = errData?.detail || errData?.message || '';
        } catch {
          errorDetail = '';
        }

        let formattedMsg = errorDetail;
        if (!formattedMsg) {
          if (targetRole === 'STUDENT') {
            formattedMsg = 'Invalid student credentials. Please check your password.';
          } else {
            formattedMsg = `Invalid ${targetRole.toLowerCase()} credentials. Please check your password.`;
          }
        }

        // Trigger Apple-grade haptic shake animation
        triggerShake();
        setLoginError(formattedMsg);
        setLoading(false);

        // STRICT REQUIREMENT: Immediately abort!
        // Do NOT write anything to localStorage
        // Do NOT mutate active role or portal state
        // User remains locked on the exact selected role tab
        return;
      }

      const data = await res.json();

      // Step 2: Strict portal/role verification
      const returnedRole = data?.user?.role?.toUpperCase() || '';
      if (!returnedRole || returnedRole !== targetRole.toUpperCase()) {
        triggerShake();
        setLoginError(`Role mismatch: returned role '${returnedRole}' does not match active portal '${targetRole}'.`);
        setLoading(false);
        return;
      }

      // Step 3: Only upon verified 200 OK with matching role, persist session
      if (data.token) {
        localStorage.setItem('evalux_token', data.token);
      }
      if (data.user) {
        localStorage.setItem('evalux_user', JSON.stringify(data.user));
      }
      localStorage.setItem('evalux_has_seen_welcome', 'true');

      setCurrentUser(data.user);
      fetchData();
    } catch (err: any) {
      triggerShake();
      const fallbackMsg = targetRole === 'STUDENT'
        ? 'Invalid student credentials. Please check your password.'
        : (err?.message || 'Authentication failed. Please check credentials.');
      setLoginError(fallbackMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('evalux_user');
      localStorage.removeItem('evalux_token');
    } catch (e) {
      console.error('Error clearing auth storage:', e);
    }
    setCurrentUser(null);
    try {
      window.dispatchEvent(new Event('evalux_logout'));
    } catch (e) {
      console.error('Error dispatching logout event:', e);
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (isEdit) setEditPhotoUploading(true);
    else setPhotoUploading(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API_BASE}/students/upload-photo`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Photo upload failed');

      if (isEdit) {
        setEditStudentData(prev => ({ ...prev, photo_url: data.photo_url }));
      } else {
        setNewStudent(prev => ({ ...prev, photo_url: data.photo_url }));
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      if (isEdit) setEditPhotoUploading(false);
      else setPhotoUploading(false);
    }
  };

  const handleOnboardStudent = async (e: FormEvent) => {
    e.preventDefault();
    const cleanReg = (newStudent.reg_no || '').trim().toLowerCase();
    if (!cleanReg) {
      alert('Register Number is required.');
      return;
    }

    if (students.some(s => (s.reg_no || '').trim().toLowerCase() === cleanReg)) {
      alert('Conflict: Register Number already exists in student directory.');
      return;
    }

    try {
      const payload = {
        ...newStudent,
        added_by: currentUser?.role === 'HOD' ? 'HOD' : 'MENTOR'
      };

      const res = await fetch(`${API_BASE}/students`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 || (data.detail && data.detail.includes('already exists'))) {
          throw new Error('Register Number already exists.');
        }
        throw new Error(data.detail || 'Failed to onboard student');
      }

      setShowOnboardStudentModal(false);
      setNewStudent({ name: '', reg_no: '', dob: '', department: 'Artificial Intelligence & Data Science', photo_url: '', added_by: 'MENTOR' });
      fetchData();
      alert(`Student ${payload.name} (${payload.reg_no}) onboarded successfully!`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleBulkUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!bulkCsvFile) return;

    setBulkUploading(true);
    const formData = new FormData();
    formData.append('file', bulkCsvFile);
    formData.append('added_by', currentUser?.role === 'HOD' ? 'HOD' : 'MENTOR');

    try {
      const res = await fetch(`${API_BASE}/students/bulk-upload`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Bulk student upload failed');

      setShowBulkUploadModal(false);
      setBulkCsvFile(null);
      fetchData();
      alert(`Bulk Import Complete: ${data.imported_count} students added successfully (${data.skipped_count} skipped/duplicates).`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setBulkUploading(false);
    }
  };

  const handleOpenEditStudentModal = (student: Student) => {
    setShowEditStudentModal(student);
    setEditStudentData({
      name: student.name,
      reg_no: student.reg_no,
      dob: student.dob,
      department: student.department || 'Artificial Intelligence & Data Science',
      photo_url: student.photo_url || ''
    });
  };

  const handleEditStudentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/students/${editStudentData.reg_no}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editStudentData.name,
          dob: editStudentData.dob,
          department: editStudentData.department,
          photo_url: editStudentData.photo_url
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to update student profile');

      setShowEditStudentModal(null);
      fetchData();
      alert(`Student profile for ${editStudentData.name} updated successfully!`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteStudent = async (regNo: string) => {
    if (!confirm(`Are you sure you want to remove student record for ${regNo}?`)) return;
    try {
      const res = await fetch(`${API_BASE}/students/${regNo}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
        alert(`Student ${regNo} removed.`);
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteMultipleStudents = async (regNos: string[]) => {
    if (!regNos || regNos.length === 0) return;
    try {
      const res = await fetch(`${API_BASE}/students/bulk-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reg_nos: regNos })
      });
      if (res.ok) {
        fetchData();
        alert(`Successfully removed ${regNos.length} student record(s).`);
      } else {
        await Promise.all(regNos.map(r => fetch(`${API_BASE}/students/${r}`, { method: 'DELETE' })));
        fetchData();
        alert(`Successfully removed ${regNos.length} student record(s).`);
      }
    } catch (err: any) {
      console.error('Failed to bulk delete students:', err);
      await Promise.all(regNos.map(r => fetch(`${API_BASE}/students/${r}`, { method: 'DELETE' })));
      fetchData();
      alert(`Processed deletion for ${regNos.length} student record(s).`);
    }
  };

  const handleDeleteMultipleSubmissions = async (subIds: string[]) => {
    if (!subIds || subIds.length === 0) return;
    try {
      const res = await fetch(`${API_BASE}/submissions/bulk-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_ids: subIds })
      });
      if (res.ok) {
        fetchData();
        alert(`Successfully deleted ${subIds.length} submission(s).`);
      } else {
        await Promise.all(subIds.map(id => fetch(`${API_BASE}/submissions/${id}`, { method: 'DELETE' })));
        fetchData();
        alert(`Successfully deleted ${subIds.length} submission(s).`);
      }
    } catch (err: any) {
      console.error('Failed to bulk delete submissions:', err);
      await Promise.all(subIds.map(id => fetch(`${API_BASE}/submissions/${id}`, { method: 'DELETE' })));
      fetchData();
      alert(`Processed deletion for ${subIds.length} submission(s).`);
    }
  };

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAsg)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to create assignment');

      setShowCreateAssignmentModal(false);
      fetchData();
      alert(`Assignment ${newAsg.assignment_number}: ${newAsg.topic_title} published!`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleEditAssignmentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!showEditAssignmentModal) return;

    try {
      const res = await fetch(`${API_BASE}/assignments/${showEditAssignmentModal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_name: showEditAssignmentModal.subject_name,
          assignment_number: showEditAssignmentModal.assignment_number,
          activity_type: showEditAssignmentModal.activity_type,
          topic_title: showEditAssignmentModal.topic_title,
          description: showEditAssignmentModal.description,
          deadline: showEditAssignmentModal.deadline,
          reference_key: showEditAssignmentModal.reference_key,
          sheet_url: showEditAssignmentModal.sheet_url
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to update assignment');

      setShowEditAssignmentModal(null);
      fetchData();
      alert(`Assignment updated successfully!`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleConfirmDeleteAssignment = async () => {
    if (!showDeleteConfirmModal) return;

    try {
      const res = await fetch(`${API_BASE}/assignments/${showDeleteConfirmModal.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to delete assignment');

      setShowDeleteConfirmModal(null);
      fetchData();
      alert(`Assignment deleted successfully.`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleUploadSubmission = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !showSubmissionModal || !currentUser) return;

    const isDeadlinePassed = Boolean(showSubmissionModal.is_closed || (showSubmissionModal.deadline && new Date() > new Date(showSubmissionModal.deadline)));
    if (isDeadlinePassed) {
      alert("Portal Closed: The deadline for this assignment has expired. New submissions are no longer accepted.");
      return;
    }

    setUploadProgress(true);
    const formData = new FormData();
    formData.append('assignment_id', showSubmissionModal.id);
    formData.append('reg_no', currentUser.reg_no || currentUser.user_id);
    formData.append('student_name', currentUser.name);
    formData.append('file', selectedFile);

    try {
      const res = await fetch(`${API_BASE}/submissions/upload`, {
        method: 'POST',
        body: formData
      });
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const textResponse = await res.text();
        console.error("Non-JSON Response received:", textResponse);
        throw new Error(`Server returned HTML instead of JSON (${res.status} ${res.statusText})`);
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || 'Submission evaluation failed');

      setShowSubmissionModal(null);
      setSelectedFile(null);
      fetchData();
      alert("Assignment Submitted Successfully! Your submission has been securely recorded and is pending faculty verification.");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUploadProgress(false);
    }
  };

  // Open Mentor Allocation Modal
  const handleOpenMentorModal = (sub: Submission) => {
    setShowMentorModal(sub);
    const asg = assignments.find(a => a.id === sub.assignment_id);
    const schema = getRubricSchemaForActivity(asg?.activity_type || sub.evaluation?.activity_type);
    const initialScores: Record<string, number> = {};
    schema.criteria.forEach((fc) => {
      if (fc.evaluator === 'MENTOR') {
        const existingScore = sub.evaluation?.criteria_scores?.[fc.id]?.score;
        initialScores[fc.id] = existingScore !== undefined && existingScore !== null && existingScore > 0
          ? Number(existingScore)
          : Math.round(fc.maxMarks * 0.8);
      }
    });
    setMentorScores(initialScores);
    setMentorFeedbackNote(sub.mentor_evaluation?.mentor_feedback || 'Criteria verified and evaluated during review.');
    setMentorFormatPenalty(sub.evaluation?.format_penalty || 0);
  };

  // Open Dedicated Dual-Cell 40-Mark Entry Modal (20 + 20)
  const handleOpenDualCellModal = (sub: Submission) => {
    setShowDualCellModal(sub);
    const asg = assignments.find(a => a.id === sub.assignment_id);
    const schema = getRubricSchemaForActivity(asg?.activity_type || sub.evaluation?.activity_type);
    const crit4 = schema.criteria[3] || schema.criteria[schema.criteria.length - 2];
    const crit5 = schema.criteria[4] || schema.criteria[schema.criteria.length - 1];

    const score4 = sub.evaluation?.criteria_scores?.[crit4.id]?.score;
    const score5 = sub.evaluation?.criteria_scores?.[crit5.id]?.score;

    setDualCellScores({
      c4: score4 !== undefined && score4 !== null ? Number(score4) : 16,
      c5: score5 !== undefined && score5 !== null ? Number(score5) : 16
    });
    setDualCellPenalty(sub.evaluation?.format_penalty || 0);
    setDualCellFeedback(sub.mentor_evaluation?.mentor_feedback || 'Dual-cell continuous assessment allocation (20+20) verified by faculty.');
  };

  // Submit Dual-Cell 40-Mark Allocation
  const handleDualCellSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!showDualCellModal) return;

    setDualCellSubmitting(true);
    try {
      const asg = assignments.find(a => a.id === showDualCellModal.assignment_id);
      const schema = getRubricSchemaForActivity(asg?.activity_type || showDualCellModal.evaluation?.activity_type);
      const crit4 = schema.criteria[3] || schema.criteria[schema.criteria.length - 2];
      const crit5 = schema.criteria[4] || schema.criteria[schema.criteria.length - 1];

      const res = await fetch(`${API_BASE}/evaluations/mentor-mark`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: showDualCellModal.id,
          mentor_scores: {
            [crit4.id]: dualCellScores.c4,
            [crit5.id]: dualCellScores.c5
          },
          mentor_feedback: dualCellFeedback,
          format_penalty: dualCellPenalty
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to allocate dual-cell marks');

      setShowDualCellModal(null);
      fetchData();
      alert(`40-Mark Allocation Saved! Final Mark: ${data.submission?.evaluation?.final_mark ?? 'Updated'}/100 (Continuous Assessment: ${data.submission?.evaluation?.ca_mark ?? Math.round((data.submission?.evaluation?.final_mark || 0) / 5)}/20)`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDualCellSubmitting(false);
    }
  };

  // Submit Mentor Criteria Marks
  const handleMentorMarkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!showMentorModal) return;

    setMentorSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/evaluations/mentor-mark`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: showMentorModal.id,
          mentor_scores: mentorScores,
          mentor_feedback: mentorFeedbackNote,
          format_penalty: mentorFormatPenalty
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Faculty evaluation submission failed');

      setShowMentorModal(null);
      fetchData();
      alert(`Faculty Marks Allocated! Final Mark: ${data.submission.evaluation.final_mark}/100 (Continuous Assessment: ${data.submission.evaluation.ca_mark || Math.round(data.submission.evaluation.final_mark / 5)}/20)`);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setMentorSubmitting(false);
    }
  };

  const handleOverrideSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!showOverrideModal) return;

    try {
      const res = await fetch(`${API_BASE}/evaluations/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: showOverrideModal.id,
          new_base_score: overrideData.new_base_score,
          new_format_penalty: overrideData.new_format_penalty,
          new_final_mark: overrideData.new_final_mark,
          mentor_feedback: overrideData.mentor_feedback
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Override failed');

      setShowOverrideModal(null);
      fetchData();
      alert(`Mark override applied successfully! New Score: ${overrideData.new_final_mark} / 100`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleExportCSV = () => {
    const targetId = selectedAssignmentFilter || 'ALL';
    window.open(`${API_BASE}/export/submissions-csv/${targetId}`, '_blank');
  };

  // Open Consolidated Master Grade Ledger Preview Modal
  const handleOpenMasterLedgerModal = async () => {
    setShowMasterLedgerModal(true);
    setLoadingLedger(true);
    try {
      const res = await fetch(`${API_BASE}/reports/consolidated-ledger`);
      const data = await res.json();
      setLedgerData(data);
    } catch (err) {
      console.error('Failed to load consolidated ledger:', err);
    } finally {
      setLoadingLedger(false);
    }
  };

  // Helper descriptor function
  const getDescriptorForScore = (s: number) => {
    if (s >= 20) return 'Excellent';
    if (s >= 15) return 'Good';
    if (s >= 10) return 'Satisfactory';
    if (s >= 5) return 'Needs Improvement';
    return 'Unsatisfactory';
  };

  // -------------------------------------------------------------
  // LOGIN SCREEN WITH LIVE AMBIENT SPACE CANVAS BACKGROUND & PASSWORD TOGGLE
  // -------------------------------------------------------------
  if (!currentUser) {
    return (
      <div 
        onClick={handleBackgroundClick}
        className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden font-sans cursor-default select-none"
      >
        {/* High-Performance Live Ambient Space & Starfield Canvas Background */}
        <SpaceCanvasBackground ref={spaceCanvasRef} />

        {/* Refraction Fluid Blobs behind Liquid Glass Card */}
        <div className="absolute w-72 h-72 bg-cyan-500/20 rounded-full blur-[90px] -top-10 -left-10 animate-pulse pointer-events-none z-0" />
        <div className="absolute w-80 h-80 bg-indigo-600/25 rounded-full blur-[100px] -bottom-10 -right-10 animate-pulse pointer-events-none z-0" />
        <div className="absolute w-64 h-64 bg-pink-500/15 rounded-full blur-[80px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-0" />

        {/* Liquid Glassmorphism Login Card */}
        <div 
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 w-full max-w-md p-8 liquid-card-dark rounded-[2.2rem] shadow-[0_16px_48px_0_rgba(0,0,0,0.5),0_0_32px_0_rgba(0,245,255,0.12)] overflow-hidden cursor-default select-text transition-all duration-300 hover:border-white/20 ${isShaking ? 'animate-shake' : ''}`}
        >
          {/* Liquid Highlight Shimmer Overlay */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-cyan-500/5 opacity-60 pointer-events-none" />

          {/* Brand Header */}
          <div className="relative z-20 text-center mb-7">
            <div className="relative inline-flex items-center justify-center mb-3">
              <div className="absolute -inset-1.5 bg-gradient-to-r from-cyan-500 to-indigo-500 rounded-2xl blur opacity-30 group-hover:opacity-100 transition duration-1000" />
              <img 
                src="/evalux-final-logo.png" 
                alt="EVALUX AI" 
                className="relative w-16 h-16 object-contain rounded-2xl drop-shadow-[0_8px_20px_rgba(0,180,216,0.3)]" 
              />
            </div>
            <div className="flex items-center justify-center">
              <span className="text-2xl font-black tracking-tight text-white">EVALU</span>
              <span className="text-2xl font-black text-cyan-400 drop-shadow-[0_0_12px_rgba(0,245,255,0.8)]">X</span>
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 rounded-md">AI</span>
            </div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-slate-400 mt-1 uppercase">
              Autonomous ABL Evaluation Engine
            </p>
          </div>

          {/* Minimalist Role Selector Tabs */}
          <div className="relative z-20 grid grid-cols-4 gap-1.5 p-1 bg-black/30 backdrop-blur-md rounded-2xl border border-white/5 mb-6">
            {(['MENTOR', 'STUDENT', 'HOD', 'ADMIN'] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => handleRoleSelect(role)}
                className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  loginRole === role
                    ? 'bg-gradient-to-r from-cyan-500/80 to-indigo-600/80 text-white shadow-[0_0_15px_rgba(6,182,212,0.4)] border border-cyan-400/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          {/* Minimalist Icon-Driven Login Form */}
          <form onSubmit={handleLogin} className="relative z-20 space-y-4">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={userIdInput}
                onChange={(e) => setUserIdInput(e.target.value)}
                required
                className="w-full bg-black/30 backdrop-blur-md border border-white/10 rounded-2xl pl-11 pr-4 py-3 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-500/20 transition-all font-mono"
                placeholder={loginRole === 'STUDENT' ? 'Register Number' : 'Staff ID / Access ID'}
              />
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
                className="w-full bg-black/30 backdrop-blur-md border border-white/10 rounded-2xl pl-11 pr-11 py-3 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-500/20 transition-all font-mono"
                placeholder={loginRole === 'STUDENT' ? 'Passcode / DOB (DDMMYYYY)' : 'Secret Passcode'}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                title={showPassword ? 'Hide passcode' : 'Show passcode'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {loginError && (
              <div className="p-3.5 bg-rose-950/60 border border-rose-500/40 text-rose-300 rounded-2xl text-xs flex items-center gap-2.5 font-medium backdrop-blur-xl shadow-[0_4px_20px_rgba(244,63,94,0.18)] animate-shake">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span className="leading-snug">{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600 hover:from-cyan-400 hover:via-indigo-500 hover:to-purple-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(6,182,212,0.35)] transition-all duration-300 active:scale-[0.98] disabled:opacity-50 mt-3"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Authenticating...
                </span>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Enter {loginRole} Portal</span>
                  <ArrowRight className="w-4 h-4 ml-1 opacity-75" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // COHORT CALCULATIONS FOR EVALUATIONS TAB (SUBMITTED VS PENDING)
  // -------------------------------------------------------------
  const filteredSubmissions = submissions.filter(
    s => selectedAssignmentFilter === 'ALL' || s.assignment_id === selectedAssignmentFilter
  );

  const submittedRegSet = new Set(filteredSubmissions.map(s => s.reg_no.trim().toLowerCase()));
  const pendingStudents = students.filter(st => !submittedRegSet.has(st.reg_no.trim().toLowerCase()));

  const totalCohortCount = students.length;
  const submittedCohortCount = submittedRegSet.size;
  const pendingCohortCount = Math.max(0, totalCohortCount - submittedCohortCount);

  return (
    <div className="min-h-screen flex flex-col font-sans bg-[#F8FAFC] text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-slate-950 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center">
            <img 
              src="/evalux-final-logo.png" 
              alt="EVALUX AI" 
              className="w-10 h-10 object-contain rounded-xl drop-shadow-[0_0_12px_rgba(0,245,255,0.4)]" 
            />
          </div>
          <div>
            <div className="flex items-center">
              <span className="text-xl font-black tracking-tight text-white">EVALU</span>
              <span className="text-xl font-black text-cyan-400 drop-shadow-[0_0_10px_rgba(0,245,255,0.7)]">X</span>
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold text-indigo-400 bg-indigo-950/70 border border-indigo-800/60 rounded-md">AI</span>
            </div>
            <p className="text-[9px] font-bold tracking-[0.18em] text-slate-400 uppercase">
              Autonomous ABL Evaluation & Continuous Assessment Grading
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
              <div className="text-xs font-bold text-slate-100">{currentUser.name}</div>
              <div className="text-[10px] text-slate-400 flex items-center justify-end gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                Role: <strong className="text-cyan-400 font-mono">{currentUser.role}</strong>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="p-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-rose-400 hover:border-rose-900/50 hover:bg-rose-950/20 transition-all text-xs font-bold cursor-pointer"
              title="Sign Out"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-8">
        {/* Metric Cards Banner */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="slate-card p-5 rounded-2xl flex items-center justify-between shadow-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Enrolled Students</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{students.length}</p>
            </div>
            <div className="p-3 rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-200">
              <GraduationCap className="w-6 h-6" />
            </div>
          </div>

          <div className="slate-card p-5 rounded-2xl flex items-center justify-between shadow-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500">Active ABL Activities</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{assignments.length}</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200">
              <FileText className="w-6 h-6" />
            </div>
          </div>

          <div className="slate-card p-5 rounded-2xl flex items-center justify-between shadow-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500">Evaluations Processed</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{submissions.length}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="slate-card p-5 rounded-2xl flex items-center justify-between shadow-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500">Class Average (out of 100)</p>
              <p className="text-2xl font-black text-slate-900 mt-1">
                {systemStats?.average_evaluation_mark || '80'} <span className="text-xs font-normal text-slate-500">/ 100</span>
              </p>
            </div>
            <div className="p-3 rounded-xl bg-purple-50 text-purple-600 border border-purple-200">
              <Activity className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* MENTOR & HOD VIEW */}
        {(currentUser.role === 'MENTOR' || currentUser.role === 'HOD') && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  onClick={() => setActiveTab('assignments')}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === 'assignments' ? 'bg-white text-indigo-600 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  Assignment Hub & Creator
                </button>
                <button
                  onClick={() => setActiveTab('students')}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === 'students' ? 'bg-white text-indigo-600 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  Student Management & Directory
                </button>
                <button
                  onClick={() => setActiveTab('evaluations')}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === 'evaluations' ? 'bg-white text-indigo-600 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Evaluation & Grading Hub
                </button>
                {currentUser.role === 'HOD' && (
                  <button
                    onClick={() => setActiveTab('mentors')}
                    className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                      activeTab === 'mentors' ? 'bg-white text-cyan-600 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-cyan-600" />
                    Mentor Whitelist & Provisioning
                  </button>
                )}
              </div>

              {activeTab === 'assignments' && (
                <button
                  onClick={() => setShowCreateAssignmentModal(true)}
                  className="px-4 py-2.5 rounded-xl btn-indigo text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Assignment
                </button>
              )}

              {/* Requirement 4: Button Renamed strictly to "Add a Student Data" */}
              {activeTab === 'students' && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowBulkUploadModal(true)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 border border-slate-200 transition-all cursor-pointer shadow-sm"
                    title="Import or Onboard Student Records from CSV File"
                  >
                    <UploadCloud className="w-4 h-4 text-cyan-600" />
                    Add a Student Data
                  </button>
                  <button
                    onClick={() => setShowOnboardStudentModal(true)}
                    className="px-4 py-2.5 rounded-xl btn-cyan text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add New Student
                  </button>
                </div>
              )}
            </div>

            {/* TAB 1: ASSIGNMENT HUB */}
            {activeTab === 'assignments' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {assignments.map((asg) => (
                  <div key={asg.id} className="slate-card slate-card-hover p-6 rounded-2xl space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {asg.subject_name}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-200">
                            {asg.activity_type}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 mt-2">{asg.assignment_number}: {asg.topic_title}</h3>
                        {asg.description && <p className="text-xs text-slate-500 mt-1">{asg.description}</p>}
                      </div>

                      <span className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border ${
                        asg.is_closed ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      }`}>
                        {asg.status_badge}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div className="flex justify-between">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" /> Announced:
                        </span>
                        <span className="font-mono text-slate-800">{asg.announcement_date || '2026-08-25'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-indigo-600" /> Deadline:
                        </span>
                        <span className="font-mono text-indigo-900 font-bold">{new Date(asg.deadline).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200">
                        <span className="text-slate-500">Turnout Metric:</span>
                        <span className="font-semibold text-cyan-700">{asg.turnout_metric} ({asg.turnout_percentage}%)</span>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setShowEditAssignmentModal(asg)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 hover:bg-indigo-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Assignment
                        </button>
                        <button
                          onClick={() => {
                            setSelectedAssignmentFilter(asg.id);
                            setActiveTab('evaluations');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Submissions
                        </button>
                      </div>

                      <button
                        onClick={() => setShowDeleteConfirmModal(asg)}
                        className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 transition-all cursor-pointer"
                        title="Delete Assignment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 2: STUDENT MANAGEMENT DIRECTORY */}
            {activeTab === 'students' && (
              <StudentDirectoryTable
                students={students}
                onDeleteStudents={handleDeleteMultipleStudents}
                onEditStudent={handleOpenEditStudentModal}
                canManage={currentUser.role === 'MENTOR' || currentUser.role === 'HOD' || currentUser.role === 'ADMIN'}
              />
            )}

            {/* TAB 3: EVALUATION & GRADING HUB (SUBMISSION STATUS SPLIT & MASTER REPORT) */}
            {activeTab === 'evaluations' && (
              <EvaluationGradingHub
                submissions={submissions}
                students={students}
                assignments={assignments}
                selectedAssignmentFilter={selectedAssignmentFilter}
                onSelectAssignmentFilter={setSelectedAssignmentFilter}
                onOpenMentorModal={handleOpenMentorModal}
                onOpenDocumentViewer={(fileUrl, filename, studentName, regNo, subId) =>
                  openDocumentViewer(fileUrl, filename, studentName, regNo, subId)
                }
                onOpenFeedbackModal={setShowFeedbackModal}
                onOpenOverrideModal={(sub) => {
                  setShowOverrideModal(sub);
                  setOverrideData({
                    new_base_score: sub.evaluation?.base_score || 90,
                    new_format_penalty: sub.evaluation?.format_penalty || 0,
                    new_final_mark: sub.evaluation?.final_mark || 90,
                    mentor_feedback: sub.evaluation?.mentor_feedback || 'Calibrated mark allocated by faculty reviewer.'
                  });
                }}
                onOpenDualCellModal={handleOpenDualCellModal}
                onOpenMasterLedgerModal={handleOpenMasterLedgerModal}
                onExportCSV={handleExportCSV}
                onDeleteSubmissions={handleDeleteMultipleSubmissions}
                apiBase={PYTHON_API_BASE}
                canManage={currentUser.role === 'MENTOR' || currentUser.role === 'HOD' || currentUser.role === 'ADMIN'}
              />
            )}

            {/* 4. HOD MENTOR WHITELIST & PROVISIONING TAB */}
            {activeTab === 'mentors' && currentUser.role === 'HOD' && (
              <HodMentorManager apiBase={NODE_API_BASE} />
            )}
          </div>
        )}

        {/* ADMIN VIEW */}
        {currentUser.role === 'ADMIN' && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200 w-fit">
              <button
                onClick={() => setAdminTab('audit')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  adminTab === 'audit' ? 'bg-white text-indigo-600 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Global Audit Logs
              </button>
              <button
                onClick={() => setAdminTab('settings')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  adminTab === 'settings' ? 'bg-white text-indigo-600 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                System Information & Records
              </button>
            </div>

            {adminTab === 'audit' && (
              <div className="slate-card p-6 rounded-2xl border border-slate-200">
                <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-600" /> System Activity Audit Logs
                </h3>

                <div className="space-y-2 max-h-96 overflow-y-auto pr-2">
                  {auditLogs.map((log, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                      <div className="space-y-0.5">
                        <span className="font-bold text-slate-900">{log.action}</span>
                        <p className="text-slate-600 text-[11px]">{log.details}</p>
                      </div>
                      <div className="text-right font-mono text-[10px] text-slate-500">
                        <div>User: {log.user}</div>
                        <div>{log.timestamp}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {adminTab === 'settings' && (
              <div className="slate-card p-6 rounded-2xl border border-slate-200 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Database className="w-4 h-4 text-indigo-600" /> Institutional Continuous Assessment System Settings
                </h3>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2 font-mono">
                  <div>Institution: <span className="text-indigo-700 font-bold">Dhaanish Ahmed Institute of Technology</span></div>
                  <div>Department: <span className="text-indigo-700 font-bold">Artificial Intelligence & Data Science</span></div>
                  <div>Backend Engine: <span className="text-emerald-700 font-bold">FastAPI Hybrid ABL Evaluator v3.2.0</span></div>
                  <div>Server Time: <span className="text-cyan-700 font-bold">{systemStats?.server_time || '2026-09-01'}</span></div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STUDENT VIEW */}
        {currentUser.role === 'STUDENT' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-indigo-600" /> Active ABL Activity Submissions
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {assignments.map((asg) => {
                const studentSub = submissions.find(
                  (s) => s.assignment_id === asg.id && s.reg_no.toLowerCase() === (currentUser.reg_no || currentUser.user_id).toLowerCase()
                );
                const isPastDeadline = Boolean(asg.is_closed || (asg.deadline && new Date() > new Date(asg.deadline)));

                return (
                  <div key={asg.id} className="slate-card p-6 rounded-2xl space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {asg.subject_name}
                          </span>
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-200">
                            {asg.activity_type}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 mt-2">{asg.assignment_number}: {asg.topic_title}</h3>
                        {asg.description && <p className="text-xs text-slate-500 mt-1">{asg.description}</p>}
                      </div>

                      {isPastDeadline ? (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Portal Closed
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-1">
                          <Clock className="w-3 h-3 animate-pulse" /> Active Submission
                        </span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span>Submission Deadline:</span>
                        <span className="font-mono text-indigo-900 font-bold">{new Date(asg.deadline).toLocaleString()}</span>
                      </div>
                    </div>

                    {/* Student Upload Section with Active File, Atomic Replace & Deletion Safeguard */}
                    <div className="space-y-4">
                      <StudentUploadSection
                        studentId={currentUser.reg_no || currentUser.user_id}
                        studentName={currentUser.name}
                        assignmentId={asg.id}
                        assignmentTitle={asg.topic_title}
                        isDeadlinePassed={isPastDeadline}
                        submission={studentSub}
                        apiBase={NODE_API_BASE}
                        onRefresh={fetchData}
                        onOpenViewer={(url, fname) => {
                          const cacheBusted = `${url}?v=${encodeURIComponent(studentSub?.updated_at || (studentSub as any)?.updatedAt || Date.now())}`;
                          openDocumentViewer(cacheBusted, fname, currentUser.name, currentUser.reg_no || currentUser.user_id, studentSub?.id);
                        }}
                      />

                      {/* If evaluated and verified by faculty, show score summary cards underneath */}
                      {studentSub && (studentSub.is_mentor_evaluated || studentSub.verification_status?.includes("Verified") || studentSub.human_override) && (
                        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-indigo-900 font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Evaluated & Verified by Faculty
                            </span>
                            <span className="font-mono text-slate-500 text-[11px]">Submitted at: {studentSub.submitted_at}</span>
                          </div>

                          <div className="grid grid-cols-4 gap-2 text-center p-3 rounded-lg bg-white border border-indigo-100 shadow-sm">
                            <div>
                              <div className="text-[10px] text-slate-500">Base Score</div>
                              <div className="text-sm font-bold text-slate-900 font-mono">{studentSub.evaluation?.base_score}</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Format Penalty</div>
                              <div className="text-sm font-bold text-rose-600 font-mono">-{studentSub.evaluation?.format_penalty}</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Final Mark (100)</div>
                              <div className="text-sm font-bold text-indigo-700 font-mono">{studentSub.evaluation?.final_mark}</div>
                            </div>
                            <div className="bg-emerald-50 rounded p-0.5 border border-emerald-100">
                              <div className="text-[10px] text-emerald-800 font-bold">CA Mark (20)</div>
                              <div className="text-sm font-black text-emerald-700 font-mono">
                                {Math.round((studentSub.evaluation?.final_mark || 0) / 5)} / 20
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => setShowFeedbackModal(studentSub)}
                            className="w-full py-2 rounded-lg btn-indigo text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> View Detailed 100-Mark Rubric Breakdown
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Student RAG AI Assistant Floating Core & Panel */}
            <StudentAiAssistant assignments={assignments} apiBase={API_BASE} />
          </div>
        )}
      </main>

      {/* ==========================================
          MODALS & DRAWERS
      ========================================== */}

      {/* 1. CONSOLIDATED MASTER GRADE LEDGER PREVIEW MODAL */}
      {showMasterLedgerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-5xl rounded-3xl p-6 md:p-8 border border-slate-200 space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl animate-modal-enter">
            {/* Modal Header with Title and CSV Download Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white flex items-center justify-center shadow-md">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    Consolidated Grade Ledger Preview (Activities 1 to 5)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dhaanish Ahmed Institute of Technology • Department of Artificial Intelligence & Data Science
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.open(`${API_BASE}/export/consolidated-master-csv`, '_blank')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-2 text-xs transition-all cursor-pointer"
                  title="Export Master Continuous Assessment Ledger to Excel Safe CSV"
                >
                  <Download className="w-4 h-4" />
                  <span>Confirm & Download Spreadsheet (.CSV)</span>
                </button>
                <button
                  onClick={() => setShowMasterLedgerModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {loadingLedger ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
                <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
                <p className="text-xs font-semibold">Aggregating 5-Activity Continuous Assessment Ledger...</p>
              </div>
            ) : ledgerData ? (
              <div className="space-y-4">
                {/* Cohort Stats Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Total Enrolled Cohort:</span>
                    <span className="font-mono font-bold text-slate-900">{ledgerData.stats?.total_students} Students</span>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs flex items-center justify-between">
                    <span className="text-indigo-800 font-medium">Class CA Average:</span>
                    <span className="font-mono font-black text-indigo-900">{ledgerData.stats?.class_average_ca} / 100</span>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs flex items-center justify-between">
                    <span className="text-emerald-800 font-medium">Continuous Assessment Scale:</span>
                    <span className="font-bold text-emerald-900">5 Activities × 20 Marks = 100</span>
                  </div>
                </div>

                {/* Real-time Student Search */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search by student name or register number in ledger..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl slate-input text-xs"
                  />
                </div>

                {/* Ledger Matrix Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-2xl max-h-[50vh]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-100 shadow-xs">
                      <tr className="border-b border-slate-200 text-slate-700">
                        <th className="py-3 px-3 whitespace-nowrap font-bold">Student Details</th>
                        {[1, 2, 3, 4, 5].map((i) => {
                          const act = ledgerData.activity_map?.[`Activity ${i}`];
                          return (
                            <th key={i} className="py-3 px-3 whitespace-nowrap text-center">
                              <div className="font-bold text-slate-900">Activity {i} (20 Scale)</div>
                              <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[9px] font-semibold bg-white border border-slate-200 text-indigo-700 truncate max-w-[140px]">
                                {act?.activity_type || 'Rubric'}
                              </span>
                            </th>
                          );
                        })}
                        <th className="py-3 px-3 whitespace-nowrap text-center font-bold bg-emerald-100/60 text-emerald-900">
                          Total CA (100 Scale)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {ledgerData.students_ledger
                        ?.filter((st: any) => 
                          !ledgerSearch.trim() ||
                          st.name.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
                          st.reg_no.toLowerCase().includes(ledgerSearch.toLowerCase())
                        )
                        .map((st: any) => (
                          <tr key={st.reg_no} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <img src={st.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'} alt={st.name} className="w-7 h-7 rounded-full object-cover border border-slate-200" />
                                <div>
                                  <div className="font-bold text-slate-900">{st.name}</div>
                                  <div className="font-mono text-cyan-700 text-[11px]">{st.reg_no}</div>
                                </div>
                              </div>
                            </td>

                            {/* 5 Activity Marks Columns */}
                            {[1, 2, 3, 4, 5].map((i) => {
                              const score = st.scores?.[`act_${i}`] ?? 0;
                              const status = st.statuses?.[`act_${i}_status`];
                              const isSubmitted = status && status !== 'Not Submitted';

                              return (
                                <td key={i} className="py-2.5 px-3 text-center whitespace-nowrap">
                                  {isSubmitted ? (
                                    <div className="inline-flex flex-col items-center">
                                      <span className="font-mono font-extrabold text-slate-900 text-xs">
                                        {score} <span className="text-[10px] font-normal text-slate-400">/ 20</span>
                                      </span>
                                      <span className="text-[9px] font-semibold text-emerald-700">{getDescriptorForScore(score)}</span>
                                    </div>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                      Pending
                                    </span>
                                  )}
                                </td>
                              );
                            })}

                            {/* Aggregated Total CA Column */}
                            <td className="py-2.5 px-3 text-center whitespace-nowrap bg-emerald-50/40">
                              <span className="inline-block px-3 py-1 rounded-xl bg-emerald-600 text-white font-mono font-black text-xs shadow-xs">
                                {st.total_ca_score} / 100
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 text-xs italic">
                No ledger records available.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. FACULTY CRITERIA ASSESSMENT MODAL (LIGHT INSTITUTIONAL THEME & STRICT INTEGER ROUNDING) */}
      {showMentorModal && (() => {
        const asg = assignments.find(a => a.id === showMentorModal.assignment_id);
        const schema = getRubricSchemaForActivity(asg?.activity_type || showMentorModal.evaluation?.activity_type);

        const modalData = {
          studentName: showMentorModal.student_name,
          registerNumber: showMentorModal.reg_no,
          submissionId: showMentorModal.id,
          fileName: showMentorModal.filename || (showMentorModal as any).fileName || (showMentorModal as any).original_filename,
          fileUrl: showMentorModal.file_url || (showMentorModal as any).fileUrl,
          activityType: schema.title || showMentorModal.evaluation?.activity_type || 'Case Study Analysis',
          submissionTimestamp: showMentorModal.submitted_at || 'Recently submitted',
          criteria: schema.criteria.map((c) => {
            const existing = showMentorModal.evaluation?.criteria_scores?.[c.id] || {};
            const isFaculty = c.evaluator === 'MENTOR';
            const scoreVal = isFaculty
              ? (mentorScores[c.id] !== undefined ? mentorScores[c.id] : (existing.score !== undefined ? existing.score : 16))
              : (existing.score !== undefined && existing.score !== null ? existing.score : 16);
            return {
              id: c.id,
              name: c.name,
              score: toWholeInt(scoreVal),
              maxScore: toWholeInt(c.maxMarks || 20),
              evaluator: (isFaculty ? 'FACULTY' : 'AI') as ('AI' | 'FACULTY'),
              feedback: existing.justification || existing.feedback || (isFaculty ? 'Faculty continuous assessment rubric criterion.' : 'Autonomous natural language and technical AI evaluation.'),
              gradeBadge: existing.level || (toWholeInt(scoreVal) >= 18 ? 'Excellent' : 'Good')
            };
          }),
          formatViolations: showMentorModal.evaluation?.format_violations || [],
          penaltyMarks: toWholeInt(showMentorModal.evaluation?.format_penalty || mentorFormatPenalty || 0),
          strengths: showMentorModal.evaluation?.strengths || [],
          missingConcepts: showMentorModal.evaluation?.missing_concepts || []
        };

        const handleSave = async (marks: Record<string, number>) => {
          try {
            const res = await fetch(`${API_BASE}/evaluations/mentor-mark`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                submission_id: showMentorModal.id,
                mentor_scores: marks,
                mentor_feedback: mentorFeedbackNote || 'Continuous assessment marks allocated by faculty.',
                format_penalty: toWholeInt(mentorFormatPenalty || showMentorModal.evaluation?.format_penalty || 0)
              })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to save mentor evaluation');
            setShowMentorModal(null);
            fetchData();
            alert(`Assessment finalized! Final mark: ${toWholeInt(data.submission?.evaluation?.final_mark ?? 0)}/100 (CA Mark: ${toWholeInt(data.submission?.evaluation?.ca_mark ?? Math.round((data.submission?.evaluation?.final_mark || 0) / 5))}/20)`);
          } catch (err: any) {
            alert(err.message);
          }
        };

        return (
          <MarkAllocationModal
            isOpen={Boolean(showMentorModal)}
            onClose={() => setShowMentorModal(null)}
            data={modalData}
            userRole={currentUser.role as any}
            onSaveFacultyMarks={handleSave}
          />
        );
      })()}

      {/* 3. CREATE ASSIGNMENT MODAL */}
      {showCreateAssignmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-xl rounded-3xl p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Create New ABL Activity Entry</h3>
              <button onClick={() => setShowCreateAssignmentModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAssignment} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Subject Name</label>
                <input
                  type="text"
                  value={newAsg.subject_name}
                  onChange={(e) => setNewAsg({ ...newAsg, subject_name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Activity Number</label>
                  <select
                    value={newAsg.assignment_number}
                    onChange={(e) => setNewAsg({ ...newAsg, assignment_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl slate-input font-semibold bg-white"
                  >
                    <option value="Activity 1">Activity 1</option>
                    <option value="Activity 2">Activity 2</option>
                    <option value="Activity 3">Activity 3</option>
                    <option value="Activity 4">Activity 4</option>
                    <option value="Activity 5">Activity 5</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">ABL Activity Type (12 Rubrics)</label>
                  <select
                    value={newAsg.activity_type}
                    onChange={(e) => setNewAsg({ ...newAsg, activity_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl slate-input font-semibold bg-white"
                  >
                    {activityTypes.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Topic Title</label>
                <input
                  type="text"
                  value={newAsg.topic_title}
                  onChange={(e) => setNewAsg({ ...newAsg, topic_title: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Topic Description</label>
                <textarea
                  rows={2}
                  value={newAsg.description}
                  onChange={(e) => setNewAsg({ ...newAsg, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl slate-input"
                  placeholder="Enter assignment brief and instructions..."
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Submission Deadline</label>
                <input
                  type="datetime-local"
                  value={newAsg.deadline.slice(0, 16)}
                  onChange={(e) => setNewAsg({ ...newAsg, deadline: e.target.value + ':00' })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Mentor Reference Key & Solution Standard</label>
                <textarea
                  rows={4}
                  value={newAsg.reference_key}
                  onChange={(e) => setNewAsg({ ...newAsg, reference_key: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono text-[11px]"
                  placeholder="Enter model answer, key concepts, or rubrics reference here..."
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl btn-indigo font-bold cursor-pointer"
              >
                Publish ABL Assignment Entry
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 4. EDIT ASSIGNMENT MODAL */}
      {showEditAssignmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-xl rounded-3xl p-6 border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600" /> Edit Assignment Details
              </h3>
              <button onClick={() => setShowEditAssignmentModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditAssignmentSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Subject Name</label>
                <input
                  type="text"
                  value={showEditAssignmentModal.subject_name}
                  onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, subject_name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Activity Number</label>
                  <select
                    value={showEditAssignmentModal.assignment_number}
                    onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, assignment_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl slate-input font-semibold bg-white"
                  >
                    <option value="Activity 1">Activity 1</option>
                    <option value="Activity 2">Activity 2</option>
                    <option value="Activity 3">Activity 3</option>
                    <option value="Activity 4">Activity 4</option>
                    <option value="Activity 5">Activity 5</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Activity Type</label>
                  <select
                    value={showEditAssignmentModal.activity_type}
                    onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, activity_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl slate-input font-semibold bg-white"
                  >
                    {activityTypes.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Topic Title</label>
                <input
                  type="text"
                  value={showEditAssignmentModal.topic_title}
                  onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, topic_title: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Submission Deadline</label>
                <input
                  type="datetime-local"
                  value={showEditAssignmentModal.deadline.slice(0, 16)}
                  onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, deadline: e.target.value + ':00' })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Reference Key</label>
                <textarea
                  rows={4}
                  value={showEditAssignmentModal.reference_key}
                  onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, reference_key: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono text-[11px]"
                  placeholder="Enter model answer, key concepts, or rubrics reference here..."
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditAssignmentModal(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl btn-indigo font-bold cursor-pointer"
                >
                  Save Assignment Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. DELETE CONFIRMATION MODAL */}
      {showDeleteConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-md rounded-3xl p-6 border border-slate-200 space-y-4 shadow-2xl animate-modal-enter">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-full bg-rose-100 border border-rose-200">
                <AlertOctagon className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Confirm Assignment Deletion</h3>
                <p className="text-xs text-slate-500">This action will delete the assignment and associated submissions.</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1 font-mono">
              <div>ID: {showDeleteConfirmModal.id}</div>
              <div>Topic: {showDeleteConfirmModal.topic_title}</div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setShowDeleteConfirmModal(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeleteAssignment}
                className="flex-1 py-2.5 rounded-xl btn-rose text-xs font-bold cursor-pointer"
              >
                Delete Assignment Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. ONBOARD STUDENT MODAL */}
      {showOnboardStudentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-md rounded-3xl p-6 border border-slate-200 space-y-4 shadow-2xl animate-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Onboard New Student Profile</h3>
              <button onClick={() => setShowOnboardStudentModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleOnboardStudent} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Student Full Name</label>
                <input
                  type="text"
                  value={newStudent.name}
                  onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                  placeholder="e.g. Aarav Sharma"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Register Number (Login User ID)</label>
                <input
                  type="text"
                  value={newStudent.reg_no}
                  onChange={(e) => setNewStudent({ ...newStudent, reg_no: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono"
                  placeholder="714021104001"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Date of Birth (Login Password - DDMMYYYY)</label>
                <input
                  type="text"
                  value={newStudent.dob}
                  onChange={(e) => setNewStudent({ ...newStudent, dob: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono"
                  placeholder="15082003"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Department</label>
                <input
                  type="text"
                  value={newStudent.department}
                  onChange={(e) => setNewStudent({ ...newStudent, department: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                  placeholder="Artificial Intelligence & Data Science"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Upload Student Profile Photo</label>
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(e, false)}
                    className="flex-1 p-1.5 rounded-xl slate-input text-[11px] file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700"
                  />
                  {photoUploading && <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />}
                </div>

                {newStudent.photo_url && (
                  <div className="mt-2 flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <img src={newStudent.photo_url} alt="Preview" className="w-10 h-10 rounded-full object-cover border border-slate-300" />
                    <span className="text-[10px] text-slate-500 font-mono truncate">{newStudent.photo_url}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl btn-cyan font-bold cursor-pointer"
              >
                Register & Onboard Student
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 7. BULK UPLOAD STUDENTS MODAL (Add a Student Data) */}
      {showBulkUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-md rounded-3xl p-6 border border-slate-200 space-y-4 shadow-2xl animate-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-cyan-600" /> Add a Student Data (Bulk Onboarding)
              </h3>
              <button onClick={() => setShowBulkUploadModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkUpload} className="space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 space-y-2">
                <p className="font-semibold text-slate-800">CSV Template Requirements:</p>
                <p className="text-[11px] leading-relaxed">
                  Your CSV should contain the following column headers:
                  <code className="block font-mono bg-white p-1.5 rounded border border-slate-200 mt-1 text-indigo-700 font-bold">
                    Register Number, Full Name, DOB, Department
                  </code>
                </p>
                <div className="pt-1">
                  <a
                    href={`${API_BASE}/students/sample-csv`}
                    download="Sample_Student_Onboarding_Template.csv"
                    className="text-indigo-600 hover:text-indigo-800 font-semibold underline inline-flex items-center gap-1 text-[11px]"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Sample CSV Template
                  </a>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Select Student List CSV File</label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setBulkCsvFile(e.target.files?.[0] || null)}
                  required
                  className="w-full p-2 rounded-xl slate-input text-[11px] file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-cyan-50 file:text-cyan-700"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkUploadModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkUploading || !bulkCsvFile}
                  className="flex-1 py-2.5 rounded-xl btn-cyan font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {bulkUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Import Students'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. EDIT STUDENT MODAL */}
      {showEditStudentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-md rounded-3xl p-6 border border-slate-200 space-y-4 shadow-2xl animate-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600" /> Edit Student Profile
              </h3>
              <button onClick={() => setShowEditStudentModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditStudentSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Student Full Name</label>
                <input
                  type="text"
                  value={editStudentData.name}
                  onChange={(e) => setEditStudentData({ ...editStudentData, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Register Number (Read-only ID)</label>
                <input
                  type="text"
                  value={editStudentData.reg_no}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 font-mono text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Date of Birth (Login Password - DDMMYYYY)</label>
                <input
                  type="text"
                  value={editStudentData.dob}
                  onChange={(e) => setEditStudentData({ ...editStudentData, dob: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Department</label>
                <input
                  type="text"
                  value={editStudentData.department}
                  onChange={(e) => setEditStudentData({ ...editStudentData, department: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Update Profile Photo</label>
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(e, true)}
                    className="flex-1 p-1.5 rounded-xl slate-input text-[11px] file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700"
                  />
                  {editPhotoUploading && <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />}
                </div>

                {editStudentData.photo_url && (
                  <div className="mt-2 flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <img src={editStudentData.photo_url} alt="Preview" className="w-10 h-10 rounded-full object-cover border border-slate-300" />
                    <span className="text-[10px] text-slate-500 font-mono truncate">{editStudentData.photo_url}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditStudentModal(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl btn-indigo font-bold cursor-pointer"
                >
                  Save Profile Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. STUDENT SUBMISSION UPLOAD MODAL */}
      {showSubmissionModal && (() => {
        const isModalPastDeadline = Boolean(showSubmissionModal.is_closed || (showSubmissionModal.deadline && new Date() > new Date(showSubmissionModal.deadline)));
        const existingSub = currentUser ? submissions.find(s => s.assignment_id === showSubmissionModal.id && s.reg_no === (currentUser.reg_no || currentUser.user_id)) : null;
        const isLocked = isModalPastDeadline || Boolean(existingSub && (existingSub.is_locked || existingSub.status === 'EVALUATED'));

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="slate-card w-full max-w-md rounded-3xl p-6 border border-slate-200 space-y-4 shadow-2xl animate-modal-enter">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">Upload Activity Submission</h3>
                <button onClick={() => { setShowSubmissionModal(null); setSelectedFile(null); }} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUploadSubmission} className="space-y-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
                  <div className="font-bold text-slate-900">{showSubmissionModal.topic_title}</div>
                  <div className="text-[11px] text-indigo-700 font-semibold">{showSubmissionModal.activity_type}</div>
                </div>

                {isModalPastDeadline && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span className="font-medium">The submission window for this assignment has officially closed. Submissions are no longer allowed.</span>
                  </div>
                )}

                <div>
                  <label className="block text-slate-700 font-semibold mb-1.5">Document File Submission</label>
                  <StudentFileUploader
                    file={selectedFile}
                    onFileChange={(file) => setSelectedFile(file)}
                    isLocked={isLocked}
                  />
                </div>

                {isLocked ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-3 rounded-xl bg-gray-400 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-not-allowed shadow-none"
                  >
                    <Lock className="w-4 h-4" /> {isModalPastDeadline ? 'Portal Closed (Deadline Passed)' : 'Submission Finalized (Locked)'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={uploadProgress || !selectedFile}
                    className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${
                      !selectedFile || uploadProgress
                        ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                        : 'btn-indigo cursor-pointer shadow-lg active:scale-95'
                    }`}
                  >
                    {uploadProgress ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <UploadCloud className="w-4 h-4" /> Run Autonomous AI Assessment & Submit
                      </>
                    )}
                  </button>
                )}
              </form>
            </div>
          </div>
        );
      })()}

      {/* 10. EVALUATION RUBRIC BREAKDOWN MODAL */}
      {showFeedbackModal && (() => {
        const asg = assignments.find(a => a.id === showFeedbackModal.assignment_id);
        const schema = getRubricSchemaForActivity(asg?.activity_type || showFeedbackModal.evaluation?.activity_type);

        const modalData = {
          studentName: showFeedbackModal.student_name,
          registerNumber: showFeedbackModal.reg_no,
          activityType: schema.title || showFeedbackModal.evaluation?.activity_type || 'Case Study Analysis',
          submissionTimestamp: showFeedbackModal.submitted_at || 'Recently submitted',
          criteria: schema.criteria.map((c) => {
            const existing = showFeedbackModal.evaluation?.criteria_scores?.[c.id] || {};
            const isFaculty = c.evaluator === 'MENTOR';
            const rawScore = existing.score !== undefined && existing.score !== null ? existing.score : (isFaculty ? 0 : 16);
            return {
              id: c.id,
              name: c.name,
              score: toWholeInt(rawScore),
              maxScore: toWholeInt(c.maxMarks || 20),
              evaluator: (isFaculty ? 'FACULTY' : 'AI') as ('AI' | 'FACULTY'),
              feedback: existing.justification || existing.feedback || (isFaculty ? 'Faculty continuous assessment rubric criterion.' : 'Autonomous natural language and technical AI evaluation.'),
              gradeBadge: existing.level || (toWholeInt(rawScore) >= 18 ? 'Excellent' : 'Good')
            };
          }),
          formatViolations: showFeedbackModal.evaluation?.format_violations || [],
          penaltyMarks: toWholeInt(showFeedbackModal.evaluation?.format_penalty || 0),
          strengths: showFeedbackModal.evaluation?.strengths || [],
          missingConcepts: showFeedbackModal.evaluation?.missing_concepts || []
        };

        const handleSaveFacultyMarks = async (marks: Record<string, number>) => {
          try {
            const res = await fetch(`${API_BASE}/evaluations/mentor-mark`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                submission_id: showFeedbackModal.id,
                mentor_scores: marks,
                mentor_feedback: 'Continuous assessment breakdown marks finalized by faculty.',
                format_penalty: toWholeInt(showFeedbackModal.evaluation?.format_penalty || 0)
              })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Failed to save faculty marks');
            setShowFeedbackModal(null);
            fetchData();
            alert(`Assessment finalized! Final mark: ${toWholeInt(data.submission?.evaluation?.final_mark ?? 0)}/100`);
          } catch (err: any) {
            alert(err.message);
          }
        };

        return (
          <ContinuousAssessmentBreakdownModal
            isOpen={Boolean(showFeedbackModal)}
            onClose={() => setShowFeedbackModal(null)}
            data={modalData}
            userRole={currentUser.role as any}
            onSaveFacultyMarks={currentUser.role !== 'STUDENT' ? handleSaveFacultyMarks : undefined}
          />
        );
      })()}

      {/* 11. OVERRIDE SCORE MODAL */}
      {showOverrideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="slate-card w-full max-w-md rounded-3xl p-6 border border-slate-200 space-y-4 shadow-2xl animate-modal-enter">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Human-in-the-Loop 100-Mark Override</h3>
              <button onClick={() => setShowOverrideModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleOverrideSubmit} className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700">
                Student: {showOverrideModal.student_name} ({showOverrideModal.reg_no})
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">New Base Score (out of 100)</label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  max="100"
                  value={overrideData.new_base_score}
                  onChange={(e) => {
                    const base = parseInt(e.target.value) || 0;
                    const pen = parseInt(overrideData.new_format_penalty.toString()) || 0;
                    setOverrideData({
                      ...overrideData,
                      new_base_score: base,
                      new_final_mark: Math.max(0, base - pen)
                    });
                  }}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">New Format Penalty</label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  max="20"
                  value={overrideData.new_format_penalty}
                  onChange={(e) => {
                    const pen = parseInt(e.target.value) || 0;
                    const base = parseInt(overrideData.new_base_score.toString()) || 0;
                    setOverrideData({
                      ...overrideData,
                      new_format_penalty: pen,
                      new_final_mark: Math.max(0, base - pen)
                    });
                  }}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input font-mono text-rose-600 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Calculated Final Mark (out of 100)</label>
                <input
                  type="number"
                  readOnly
                  value={overrideData.new_final_mark}
                  className="w-full px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono font-extrabold text-sm"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Faculty Override Note</label>
                <textarea
                  rows={2}
                  value={overrideData.mentor_feedback}
                  onChange={(e) => setOverrideData({ ...overrideData, mentor_feedback: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl slate-input"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl btn-emerald font-bold cursor-pointer"
              >
                Save & Push Override
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 11B. DEDICATED DUAL-CELL 40-MARK ENTRY ALLOCATOR (20 + 20) */}
      {showDualCellModal && (() => {
        const asg = assignments.find(a => a.id === showDualCellModal.assignment_id);
        const schema = getRubricSchemaForActivity(asg?.activity_type || showDualCellModal.evaluation?.activity_type);
        const crit4 = schema.criteria[3] || schema.criteria[schema.criteria.length - 2] || { id: 'crit_4', name: 'Presentation & Defense', maxMarks: 20 };
        const crit5 = schema.criteria[4] || schema.criteria[schema.criteria.length - 1] || { id: 'crit_5', name: 'Report & Documentation', maxMarks: 20 };

        // Calculate AI baseline from Criteria 1-3
        const aiCriteria = schema.criteria.filter(c => c.evaluator === 'AI');
        const aiSum = aiCriteria.reduce((acc, c) => {
          const s = showDualCellModal.evaluation?.criteria_scores?.[c.id]?.score;
          return acc + (s !== undefined && s !== null ? Number(s) : 16);
        }, 0);

        const dualCellSum = (Number(dualCellScores.c4) || 0) + (Number(dualCellScores.c5) || 0);
        const totalBase = aiSum + dualCellSum;
        const finalMarkCalc = Math.max(0, totalBase - dualCellPenalty);
        const caMarkCalc = Math.round(finalMarkCalc / 5);

        const stepOptions = [0, 5, 10, 15, 20];

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xl animate-fade-in">
            <div className="w-full max-w-2xl rounded-3xl bg-slate-900/95 backdrop-blur-2xl border border-white/10 p-6 md:p-8 space-y-5 shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] animate-modal-enter text-white">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.25)]">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                      Dual-Cell 40-Mark Entry <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">20 + 20</span>
                    </h3>
                    <p className="text-xs text-slate-300">
                      Student: <span className="font-bold text-white">{showDualCellModal.student_name}</span> ({showDualCellModal.reg_no})
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowDualCellModal(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleDualCellSubmit} className="space-y-4 text-xs">
                {/* Assignment & Schema Context Banner */}
                <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/10 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Assignment Schema</div>
                    <div className="text-sm font-bold text-cyan-300">{schema.title}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">AI Baseline Subscore</div>
                    <div className="text-sm font-mono font-bold text-indigo-400">{aiSum} / {aiCriteria.length * 20} Marks</div>
                  </div>
                </div>

                {/* The Two Dedicated 20-Mark Cells */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Cell 1: Criterion 4 */}
                  <div className="p-4 rounded-2xl bg-slate-950/80 border border-emerald-500/30 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/40">
                          Criterion 4 (20M)
                        </span>
                        <h4 className="font-bold text-white text-xs mt-1.5 leading-snug">{crit4.name}</h4>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-lg font-black font-mono text-emerald-300">
                          {dualCellScores.c4} <span className="text-xs text-slate-400 font-normal">/ 20</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      {stepOptions.map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => setDualCellScores(prev => ({ ...prev, c4: step }))}
                          className={`flex-1 min-w-[28px] py-1.5 text-center rounded-xl font-bold transition-all text-[11px] cursor-pointer ${
                            dualCellScores.c4 === step
                              ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)] ring-1 ring-emerald-400'
                              : 'bg-slate-900 text-slate-300 border border-white/10 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          {step}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] text-slate-400">Direct Entry:</span>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={dualCellScores.c4}
                        onChange={(e) => {
                          const val = Math.min(20, Math.max(0, parseInt(e.target.value) || 0));
                          setDualCellScores(prev => ({ ...prev, c4: val }));
                        }}
                        className="w-16 px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-emerald-300 font-mono font-bold text-center text-xs"
                      />
                    </div>
                  </div>

                  {/* Cell 2: Criterion 5 */}
                  <div className="p-4 rounded-2xl bg-slate-950/80 border border-emerald-500/30 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/40">
                          Criterion 5 (20M)
                        </span>
                        <h4 className="font-bold text-white text-xs mt-1.5 leading-snug">{crit5.name}</h4>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-lg font-black font-mono text-emerald-300">
                          {dualCellScores.c5} <span className="text-xs text-slate-400 font-normal">/ 20</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      {stepOptions.map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => setDualCellScores(prev => ({ ...prev, c5: step }))}
                          className={`flex-1 min-w-[28px] py-1.5 text-center rounded-xl font-bold transition-all text-[11px] cursor-pointer ${
                            dualCellScores.c5 === step
                              ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)] ring-1 ring-emerald-400'
                              : 'bg-slate-900 text-slate-300 border border-white/10 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          {step}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] text-slate-400">Direct Entry:</span>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={dualCellScores.c5}
                        onChange={(e) => {
                          const val = Math.min(20, Math.max(0, parseInt(e.target.value) || 0));
                          setDualCellScores(prev => ({ ...prev, c5: val }));
                        }}
                        className="w-16 px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-emerald-300 font-mono font-bold text-center text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Format Penalty & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Format Penalty Adjustment</label>
                    <select
                      value={dualCellPenalty}
                      onChange={(e) => setDualCellPenalty(parseInt(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-rose-400 font-bold font-mono focus:outline-none focus:border-rose-500"
                    >
                      <option value="0" className="bg-slate-900 text-white">0 Marks (No Penalty)</option>
                      <option value="5" className="bg-slate-900 text-rose-400">-5 Marks (Minor Violation)</option>
                      <option value="10" className="bg-slate-900 text-rose-400">-10 Marks (Moderate Violation)</option>
                      <option value="15" className="bg-slate-900 text-rose-400">-15 Marks (Major Violation)</option>
                      <option value="20" className="bg-slate-900 text-rose-400">-20 Marks (Severe Violation)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Faculty Verification Note</label>
                    <input
                      type="text"
                      value={dualCellFeedback}
                      onChange={(e) => setDualCellFeedback(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                      placeholder="Observation and grading notes..."
                    />
                  </div>
                </div>

                {/* Live Real-time Continuous Assessment Banner */}
                <div className="p-4 rounded-2xl bg-slate-950/90 text-white space-y-2 border border-white/10 shadow-xl">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>AI Subscore: <strong className="text-indigo-400 font-mono">{aiSum} / {aiCriteria.length * 20}</strong></span>
                    <span>+ Dual 40M: <strong className="text-emerald-400 font-mono">{dualCellSum} / 40</strong></span>
                    <span>- Penalty: <strong className="text-rose-400 font-mono">-{dualCellPenalty}</strong></span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-center">
                    <div className="p-2.5 rounded-xl bg-slate-900/80 border border-white/10">
                      <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Total Final Mark (100 Scale)</div>
                      <div className="text-xl font-black font-mono text-cyan-300 mt-0.5">{finalMarkCalc} / 100</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30">
                      <div className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider">Continuous Assessment (20 Scale)</div>
                      <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">{caMarkCalc} / 20</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDualCellModal(null)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={dualCellSubmitting}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                  >
                    {dualCellSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Save 40M Allocation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* 12. IN-APP DOCUMENT PREVIEW MODAL */}
      {isViewerOpen && (
        <DocumentViewer
          fileUrl={selectedDocumentUrl}
          fileName={selectedDocumentName}
          studentName={selectedDocumentStudent}
          registerNumber={selectedDocumentRegNo}
          submissionId={selectedDocumentSubId}
          renderedHtml={renderedHtml}
          isLoading={isLoadingDoc}
          onClose={() => setIsViewerOpen(false)}
        />
      )}
    </div>
  );
}
