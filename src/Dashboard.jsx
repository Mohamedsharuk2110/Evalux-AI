import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { 
  ShieldCheck, UserCheck, GraduationCap, FileText, CheckCircle2, 
  AlertTriangle, Clock, RefreshCw, UploadCloud, Database, Lock, 
  Search, Plus, Trash2, Edit3, ExternalLink, Award, FileSpreadsheet,
  Activity, Layers, ArrowRight, X, UserPlus, Eye, EyeOff, AlertOctagon,
  Calendar, CheckSquare, ListOrdered, Camera, Filter, Check, Building2,
  Download, FileUp, Sparkles, User, Sliders, KeyRound, Menu
} from 'lucide-react';
import StudentFileUploader from './components/StudentFileUploader';
import ResponsiveModal from './components/ResponsiveModal';
import MobileNavDrawer from './components/MobileNavDrawer';
import PortalSegmentedTabs from './components/PortalSegmentedTabs';
import AuthenticityMeter from './components/AuthenticityMeter';
import { useHumanizeCheck } from './hooks/useHumanizeCheck';
import { authFetch, resolvePythonApiBase } from './utils/authFetch';
import {
  AnimatedBackground,
  GlassCard,
  RoleSwitcher,
  GlassInput,
  GlassButton,
  LiquidGlassFilters,
  RobotShowcase
} from './login';
import {
  SkeletonBlock,
  SkeletonStatCard,
  SkeletonTable,
  SkeletonList,
  useSkeletonLoading
} from './components/SkeletonLoaders';
import {
  ASSIGNMENT_RUBRICS_MASTER,
  getRubricSchemaForActivity
} from './config/assignmentRubrics';

export function toInteger(val, fallback = 0) {
  const n = Math.round(Number(val));
  return Number.isFinite(n) ? n : fallback;
}
export function toWholeInt(val, fallback = 0) {
  return toInteger(val, fallback);
}

// Route & Feature-Level Lazy Modules (Eliminating heavy bundle footprint on login)
const StudentUploadSection = lazy(() => import('./components/StudentUploadSection'));
const HodMentorManager = lazy(() => import('./components/HodMentorManager'));
const StudentDirectoryTable = lazy(() => import('./components/StudentDirectoryTable'));
const EvaluationGradingHub = lazy(() => import('./components/EvaluationGradingHub'));
const DocumentViewer = lazy(() => import('./components/DocumentViewer'));
const ContinuousAssessmentBreakdownModal = lazy(() => import('./components/ContinuousAssessmentBreakdownModal'));
const MarkAllocationModal = ContinuousAssessmentBreakdownModal;
const StudentAiAssistant = lazy(() => import('./components/StudentAiAssistant'));

const NODE_API_BASE = '/api/node';
const PYTHON_API_BASE = resolvePythonApiBase('');
const API_BASE = PYTHON_API_BASE;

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

export default function Dashboard({ onLoginSuccess } = {}) {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('evalux_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loginRole, setLoginRole] = useState('MENTOR');
  const [userIdInput, setUserIdInput] = useState('7240');
  const [passwordInput, setPasswordInput] = useState('AIDS2024');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const showSkeletons = useSkeletonLoading(isInitialLoading, 200, 300);
  const roleButtonRefs = useRef([]);
  const spaceCanvasRef = useRef(null);

  const triggerShake = () => {
    setIsShaking(true);
    setTimeout(() => {
      setIsShaking(false);
    }, 500);
  };

  const handleBackgroundClick = (e) => {
    if (spaceCanvasRef.current) {
      spaceCanvasRef.current.triggerCosmicBurst(e.clientX, e.clientY);
    }
  };

  // App Data
  const [students, setStudents] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [systemStats, setSystemStats] = useState(null);
  const [activityTypes, setActivityTypes] = useState([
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
  const [activeTab, setActiveTab] = useState('assignments');
  const [adminTab, setAdminTab] = useState('audit');
  const [selectedAssignmentFilter, setSelectedAssignmentFilter] = useState('ALL');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileMenuBtnRef = useRef(null);

  const {
    status: modalScanStatus,
    result: modalScanResult,
    errorMessage: modalScanError,
    scanFile: scanModalFile,
    resetScan: resetModalScan,
    isScanning: isModalScanning,
    isEligible: isModalEligible,
  } = useHumanizeCheck(API_BASE);

  // Submissions Tab Split (Submitted vs. Pending)
  const [evaluationSubTab, setEvaluationSubTab] = useState('submitted');

  // Modals state
  const [showCreateAssignmentModal, setShowCreateAssignmentModal] = useState(false);
  const [showEditAssignmentModal, setShowEditAssignmentModal] = useState(null);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(null);
  const [showOnboardStudentModal, setShowOnboardStudentModal] = useState(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [showEditStudentModal, setShowEditStudentModal] = useState(null);
  const [showSubmissionModal, setShowSubmissionModal] = useState(null);
  const [showMentorModal, setShowMentorModal] = useState(null);
  const [showOverrideModal, setShowOverrideModal] = useState(null);
  const [showFeedbackModal, setShowFeedbackModal] = useState(null);

  // Dedicated Dual-Cell 40-Mark Entry Modal State (20 + 20)
  const [showDualCellModal, setShowDualCellModal] = useState(null);
  const [dualCellScores, setDualCellScores] = useState({ c4: 16, c5: 16 });
  const [dualCellPenalty, setDualCellPenalty] = useState(0);
  const [dualCellFeedback, setDualCellFeedback] = useState('Dual-cell continuous assessment allocation (20+20) verified by faculty.');
  const [dualCellSubmitting, setDualCellSubmitting] = useState(false);

  // Consolidated Master Grade Ledger Preview Modal
  const [showMasterLedgerModal, setShowMasterLedgerModal] = useState(false);
  const [ledgerData, setLedgerData] = useState(null);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [loadingLedger, setLoadingLedger] = useState(false);

  // In-App Document Viewer Modal State
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [selectedDocumentUrl, setSelectedDocumentUrl] = useState('');
  const [selectedDocumentName, setSelectedDocumentName] = useState('');
  const [selectedDocumentStudent, setSelectedDocumentStudent] = useState('');
  const [selectedDocumentRegNo, setSelectedDocumentRegNo] = useState('');
  const [selectedDocumentSubId, setSelectedDocumentSubId] = useState('');
  const [renderedHtml, setRenderedHtml] = useState('');
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);

  const openDocumentViewer = async (fileUrl, filename, studentName, regNo, subId) => {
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
          const backendRes = await fetch(`${API_BASE}/documents/preview-html?file_url=${encodeURIComponent(cacheBustedUrl)}`);
          const data = await backendRes.json();
          if (data.html_content && data.html_content.trim().length > 0) {
            setRenderedHtml(data.html_content);
          } else {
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

  const [photoUploading, setPhotoUploading] = useState(false);
  const [editPhotoUploading, setEditPhotoUploading] = useState(false);
  const [bulkCsvFile, setBulkCsvFile] = useState(null);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(false);

  // Mentor Assessment State
  const [mentorScores, setMentorScores] = useState({});
  const [mentorFeedbackNote, setMentorFeedbackNote] = useState('');
  const [mentorFormatPenalty, setMentorFormatPenalty] = useState(0);
  const [mentorSubmitting, setMentorSubmitting] = useState(false);

  const [overrideData, setOverrideData] = useState({
    new_base_score: 90,
    new_format_penalty: 0,
    new_final_mark: 90,
    mentor_feedback: 'Score verified by Faculty.'
  });

  const handleRoleSelect = (role) => {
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

  const LOGIN_ROLES = ['MENTOR', 'STUDENT', 'HOD', 'ADMIN'];
  const activeRoleIndex = Math.max(0, LOGIN_ROLES.indexOf(loginRole));

  const handleRoleKeyDown = (e, index) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = (index + 1) % LOGIN_ROLES.length;
      handleRoleSelect(LOGIN_ROLES[nextIndex]);
      roleButtonRefs.current[nextIndex]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = (index - 1 + LOGIN_ROLES.length) % LOGIN_ROLES.length;
      handleRoleSelect(LOGIN_ROLES[prevIndex]);
      roleButtonRefs.current[prevIndex]?.focus();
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
    } finally {
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleLogin = async (e) => {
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
      let res = null;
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
      try {
        localStorage.setItem('evalux_has_seen_welcome', 'true');
        localStorage.setItem('evalux_intro_seen', 'true');
      } catch (e) {
        // Safe fallback
      }

      onLoginSuccess?.();
      setCurrentUser(data.user);
      fetchData();
    } catch (err) {
      triggerShake();
      const fallbackMsg = targetRole === 'STUDENT'
        ? 'Invalid student credentials. Please check your password.'
        : (err.message || 'Authentication failed. Please check credentials.');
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

  const handlePhotoUpload = async (e, isEdit = false) => {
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
    } catch (err) {
      alert(err.message);
    } finally {
      if (isEdit) setEditPhotoUploading(false);
      else setPhotoUploading(false);
    }
  };

  const handleOnboardStudent = async (e) => {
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
    } catch (err) {
      alert(err.message);
    }
  };

  const handleBulkUpload = async (e) => {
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
    } catch (err) {
      alert(err.message);
    } finally {
      setBulkUploading(false);
    }
  };

  const handleOpenEditStudentModal = (student) => {
    setShowEditStudentModal(student);
    setEditStudentData({
      name: student.name,
      reg_no: student.reg_no,
      dob: student.dob,
      department: student.department || 'Artificial Intelligence & Data Science',
      photo_url: student.photo_url || ''
    });
  };

  const handleEditStudentSubmit = async (e) => {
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
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteStudent = async (regNo) => {
    if (!confirm(`Are you sure you want to remove student record for ${regNo}?`)) return;
    try {
      const res = await fetch(`${API_BASE}/students/${regNo}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
        alert(`Student ${regNo} removed.`);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteMultipleStudents = async (regNos) => {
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
    } catch (err) {
      console.error('Failed to bulk delete students:', err);
      await Promise.all(regNos.map(r => fetch(`${API_BASE}/students/${r}`, { method: 'DELETE' })));
      fetchData();
      alert(`Processed deletion for ${regNos.length} student record(s).`);
    }
  };

  const handleDeleteMultipleSubmissions = async (subIds) => {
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
    } catch (err) {
      console.error('Failed to bulk delete submissions:', err);
      await Promise.all(subIds.map(id => fetch(`${API_BASE}/submissions/${id}`, { method: 'DELETE' })));
      fetchData();
      alert(`Processed deletion for ${subIds.length} submission(s).`);
    }
  };

  const handleCreateAssignment = async (e) => {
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
    } catch (err) {
      alert(err.message);
    }
  };

  const handleEditAssignmentSubmit = async (e) => {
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
    } catch (err) {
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
    } catch (err) {
      alert(err.message);
    }
  };

  const handleUploadSubmission = async (e) => {
    e.preventDefault();
    if (!selectedFile || !showSubmissionModal || !currentUser || !isModalEligible || isModalScanning) return;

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
      const res = await authFetch(`${API_BASE}/submissions/upload`, {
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
      resetModalScan();
      fetchData();
      alert("Assignment Submitted Successfully! Your submission has been securely recorded and is pending faculty verification.");
    } catch (err) {
      alert(err.message);
    } finally {
      setUploadProgress(false);
    }
  };

  // Open Mentor Allocation Modal
  const handleOpenMentorModal = (sub) => {
    setShowMentorModal(sub);
    const asg = assignments.find(a => a.id === sub.assignment_id);
    const schema = getRubricSchemaForActivity(asg?.activity_type || sub.evaluation?.activity_type);
    const initialScores = {};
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
  const handleOpenDualCellModal = (sub) => {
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
  const handleDualCellSubmit = async (e) => {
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
    } catch (err) {
      alert(err.message);
    } finally {
      setDualCellSubmitting(false);
    }
  };

  // Submit Mentor Criteria Marks
  const handleMentorMarkSubmit = async (e) => {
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
    } catch (err) {
      alert(err.message);
    } finally {
      setMentorSubmitting(false);
    }
  };

  const handleOverrideSubmit = async (e) => {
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
    } catch (err) {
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
  const getDescriptorForScore = (s) => {
    if (s >= 20) return 'Excellent';
    if (s >= 15) return 'Good';
    if (s >= 10) return 'Satisfactory';
    if (s >= 5) return 'Needs Improvement';
    return 'Unsatisfactory';
  };

  // -------------------------------------------------------------
  // LOGIN SCREEN WITH MODERN ANIMATED BACKGROUND & PASSWORD TOGGLE
  // -------------------------------------------------------------
  if (!currentUser) {
    const portalSubtitle =
      loginRole === 'MENTOR'
        ? 'Faculty & Mentor Assessment Portal'
        : loginRole === 'STUDENT'
        ? 'Student Submission & Progress Portal'
        : loginRole === 'HOD'
        ? 'Department Oversight & Analytics Portal'
        : 'System Administration & Security Ledger';

    const buttonRoleLabel =
      loginRole === 'HOD'
        ? 'HOD'
        : loginRole.charAt(0) + loginRole.slice(1).toLowerCase();

    return (
      <div 
        onClick={handleBackgroundClick}
        className="lg-root min-h-[100dvh] relative flex items-center justify-center p-4 sm:p-6 lg:p-12 overflow-x-hidden overflow-y-auto select-none font-sans cursor-default"
      >
        {/* Optical Refraction SVG Filters */}
        <LiquidGlassFilters />

        {/* Live Aurora Mesh & Grain Animated Background */}
        <AnimatedBackground />

        {/* Executive Split-Screen SaaS Layout (Centered max-w-[1320px]) */}
        <div className="relative z-10 w-full max-w-[1320px] mx-auto py-4 lg:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-16 items-center">
            {/* LEFT COLUMN (lg:col-span-5 xl:col-span-5) — Apple Liquid Glass Login Card */}
            <div className="w-full lg:col-span-5 xl:col-span-5 flex justify-center lg:justify-start">
              <GlassCard isShaking={isShaking} className="max-w-[460px] w-full mx-auto lg:mx-0">
                {/* Brand Header */}
                <div className="lg-reveal lg-delay-1 text-center mb-6">
                  <div className="lg-logo-tile">
                    <img 
                      src="/evalux-final-logo.webp" 
                      alt="EVALUX AI" 
                      width="64"
                      height="64"
                      loading="eager"
                      decoding="sync"
                      className="lg-logo-img lg-logo-float" 
                    />
                  </div>
                  <div className="flex items-center justify-center">
                    <span className="text-2xl font-black tracking-tight text-[#1E293B]">EVALU</span>
                    <span className="text-2xl font-black text-cyan-600 drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]">X</span>
                    <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold text-cyan-700 bg-cyan-500/15 border border-cyan-500/35 rounded-md shadow-sm">AI</span>
                  </div>
                  <div key={loginRole} className="transition-opacity duration-200">
                    <p className="text-xs font-semibold text-[#1E293B] mt-1.5">
                      {portalSubtitle}
                    </p>
                    <p className="text-[10px] font-bold tracking-[0.25em] text-[#334155] mt-0.5 uppercase">
                      Autonomous ABL Evaluation Engine
                    </p>
                  </div>
                </div>

                {/* 4-Option Segmented Role Selector */}
                <div className="lg-reveal lg-delay-2">
                  <RoleSwitcher
                    roles={LOGIN_ROLES}
                    activeRole={loginRole}
                    onSelectRole={handleRoleSelect}
                    isLocked={Boolean(loginError)}
                    formId="lg-login-form"
                  />
                </div>

                {/* Minimalist Icon-Driven Login Form */}
                <form id="lg-login-form" onSubmit={handleLogin} className="space-y-4">
                  <div className="lg-reveal lg-delay-3">
                    <GlassInput
                      id="lg-identifier"
                      name="identifier"
                      label={loginRole === 'STUDENT' ? 'Register Number' : 'Staff ID / Access ID'}
                      value={userIdInput}
                      onChange={(e) => setUserIdInput(e.target.value)}
                      icon={User}
                      required
                      autoComplete="username"
                      autoFocus
                      placeholder={loginRole === 'STUDENT' ? 'Register Number' : 'Staff ID / Access ID'}
                    />
                  </div>

                  <div className="lg-reveal lg-delay-4">
                    <GlassInput
                      id="lg-password"
                      name="password"
                      label={loginRole === 'STUDENT' ? 'Passcode / DOB' : 'Secret Passcode'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      icon={KeyRound}
                      required
                      autoComplete="current-password"
                      showPasswordToggle
                      showPassword={showPassword}
                      onTogglePassword={() => setShowPassword(!showPassword)}
                      placeholder={loginRole === 'STUDENT' ? 'Passcode / DOB (DDMMYYYY)' : 'Secret Passcode'}
                    />
                  </div>

                  {loginError && (
                    <div 
                      role="alert" 
                      aria-live="assertive" 
                      className="lg-reveal lg-error flex items-center gap-2.5 p-3 rounded-2xl animate-shake"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span className="text-xs font-medium leading-snug">{loginError}</span>
                    </div>
                  )}

                  <div className="lg-reveal lg-delay-5 pt-1">
                    <GlassButton
                      type="submit"
                      disabled={loading}
                      loading={loading}
                      loadingText="Authenticating..."
                    >
                      Enter {buttonRoleLabel} Portal
                    </GlassButton>
                  </div>
                </form>
              </GlassCard>
            </div>

            {/* RIGHT COLUMN (lg:col-span-7 xl:col-span-7) — 3D AI Robot Showcase Stage */}
            <div className="hidden lg:flex lg:col-span-7 xl:col-span-7 flex-col items-center justify-center">
              <RobotShowcase />
            </div>
          </div>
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
    <div className="min-h-screen flex flex-col font-sans canvas-atmospheric text-slate-900 relative">
      <div className="canvas-atmospheric-mesh" />

      {/* Top Header */}
      <header className="sticky top-0 z-40 glass-navbar px-3 sm:px-6 py-3 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="relative flex items-center justify-center shrink-0">
            <img 
              src="/evalux-final-logo.webp" 
              alt="EVALUX AI" 
              width="40"
              height="40"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-xl drop-shadow-[0_0_12px_rgba(0,245,255,0.4)]" 
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center">
              <span className="text-lg sm:text-xl font-black tracking-tight text-slate-900">EVALU</span>
              <span className="text-lg sm:text-xl font-black text-indigo-600">X</span>
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md">AI</span>
            </div>
            <p className="hidden sm:block text-[9px] font-bold tracking-[0.16em] text-slate-600 uppercase truncate">
              Autonomous ABL Evaluation & Continuous Assessment Grading
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <div className="hidden md:flex items-center gap-3">
            <div className="text-right">
              <div className="text-xs font-bold text-slate-900">{currentUser.name}</div>
              <div className="text-[10px] text-slate-600 flex items-center justify-end gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Role: <strong className="text-indigo-700 font-mono">{currentUser.role}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-4 py-2 rounded-xl glass border border-white/60 hover:border-rose-300 text-slate-700 hover:text-rose-700 transition-all duration-200 active:scale-[0.97] text-xs font-bold cursor-pointer shadow-sm"
              title="Sign Out"
            >
              Sign Out
            </button>
          </div>

          <button
            ref={mobileMenuBtnRef}
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileNavOpen}
            className="md:hidden min-w-[44px] min-h-[44px] rounded-xl glass border border-white/70 text-slate-900 flex items-center justify-center cursor-pointer shadow-xs"
            data-testid="mobile-menu-toggle"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      <MobileNavDrawer
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        triggerRef={mobileMenuBtnRef}
        user={currentUser}
        onSignOut={handleLogout}
        tabs={
          currentUser.role === 'MENTOR' || currentUser.role === 'HOD'
            ? [
                { id: 'assignments', label: 'Assignment Hub & Creator', icon: FileText, active: activeTab === 'assignments', onClick: () => setActiveTab('assignments') },
                { id: 'students', label: 'Student Management & Directory', icon: UserPlus, active: activeTab === 'students', onClick: () => setActiveTab('students') },
                { id: 'evaluations', label: 'Evaluation & Grading Hub', icon: CheckCircle2, active: activeTab === 'evaluations', onClick: () => setActiveTab('evaluations') },
                ...(currentUser.role === 'HOD'
                  ? [{ id: 'mentors', label: 'Mentor Whitelist & Provisioning', icon: ShieldCheck, active: activeTab === 'mentors', onClick: () => setActiveTab('mentors') }]
                  : []),
              ]
            : currentUser.role === 'ADMIN'
            ? [
                { id: 'audit', label: 'Global Audit Logs', icon: Activity, active: adminTab === 'audit', onClick: () => setAdminTab('audit') },
                { id: 'settings', label: 'System Information & Records', icon: Database, active: adminTab === 'settings', onClick: () => setAdminTab('settings') },
              ]
            : [
                { id: 'submissions', label: 'Active ABL Submissions', icon: GraduationCap, active: true, onClick: () => {} },
              ]
        }
        actions={
          currentUser.role === 'MENTOR' || currentUser.role === 'HOD'
            ? [
                { id: 'new-asg', label: 'Create Assignment', icon: Plus, onClick: () => setShowCreateAssignmentModal(true) },
                { id: 'bulk-st', label: 'Add a Student Data (CSV)', icon: UploadCloud, onClick: () => setShowBulkUploadModal(true) },
                { id: 'new-st', label: 'Add New Student', icon: UserPlus, onClick: () => setShowOnboardStudentModal(true) },
                { id: 'ledger', label: 'Master Assessment Ledger', icon: Layers, onClick: handleOpenMasterLedgerModal },
              ]
            : []
        }
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6 min-w-0">
        {/* Metric Cards Banner */}
        {showSkeletons ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="liquid-card p-5 rounded-2xl flex flex-col justify-between h-full">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 tracking-tight">Total Enrolled Students</p>
                <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-200">
                  <GraduationCap className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-black text-slate-950 tracking-tight font-mono tabular-nums">{students.length}</span>
                <span className="text-xs font-semibold text-slate-500">Students</span>
              </div>
            </div>

            <div className="liquid-card p-5 rounded-2xl flex flex-col justify-between h-full">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 tracking-tight">Active ABL Activities</p>
                <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200">
                  <FileText className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-black text-slate-950 tracking-tight font-mono tabular-nums">{assignments.length}</span>
                <span className="text-xs font-semibold text-slate-500">Activities</span>
              </div>
            </div>

            <div className="liquid-card p-5 rounded-2xl flex flex-col justify-between h-full">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 tracking-tight">Evaluations Processed</p>
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-black text-slate-950 tracking-tight font-mono tabular-nums">{submissions.length}</span>
                <span className="text-xs font-semibold text-slate-500">Submissions</span>
              </div>
            </div>

            <div className="liquid-card p-5 rounded-2xl flex flex-col justify-between h-full">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 tracking-tight">Class Average (out of 100)</p>
                <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 border border-purple-200">
                  <Activity className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-baseline gap-1 mt-2">
                <span className="text-2xl font-black text-slate-950 tracking-tight font-mono tabular-nums">
                  {systemStats?.average_evaluation_mark || '80'}
                </span>
                <span className="text-xs font-semibold text-slate-500">/ 100</span>
              </div>
            </div>
          </div>
        )}

        {/* MENTOR & HOD VIEW */}
        {(currentUser.role === 'MENTOR' || currentUser.role === 'HOD') && (
          <div className="space-y-6">
            <div className={`flex flex-col ${currentUser.role === 'HOD' ? 'xl:flex-row xl:items-center' : 'lg:flex-row lg:items-center'} justify-between gap-3 border-b border-slate-200/80 pb-4 min-w-0`}>
              <PortalSegmentedTabs
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                role={currentUser.role}
              />

              {activeTab === 'assignments' && (
                <button
                  type="button"
                  onClick={() => setShowCreateAssignmentModal(true)}
                  className="min-h-[44px] w-full sm:w-auto px-4 py-2.5 rounded-xl btn-indigo text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.98] transition-transform shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Create Assignment
                </button>
              )}

              {/* Requirement 4: Button Renamed strictly to "Add a Student Data" */}
              {activeTab === 'students' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulkUploadModal(true)}
                    className="min-h-[44px] flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 border border-slate-200 transition-all cursor-pointer shadow-sm"
                    title="Import or Onboard Student Records from CSV File"
                  >
                    <UploadCloud className="w-4 h-4 text-cyan-600 shrink-0" />
                    <span>Add a Student Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOnboardStudentModal(true)}
                    className="min-h-[44px] flex-1 sm:flex-initial px-4 py-2.5 rounded-xl btn-cyan text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-transform"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Add New Student</span>
                  </button>
                </div>
              )}
            </div>

            {/* FLUID TAB PANELS */}
            <div key={activeTab} className="fluid-panel space-y-6">
              {/* TAB 1: ASSIGNMENT HUB */}
              {activeTab === 'assignments' && (
                showSkeletons ? (
                  <SkeletonList count={4} />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {assignments.map((asg) => (
                  <div key={asg.id} className="glass glass-interactive p-6 space-y-4">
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
                        <h3 className="text-base font-black text-slate-950 mt-2">{asg.assignment_number}: {asg.topic_title}</h3>
                        {asg.description && <p className="text-xs text-slate-700 mt-1 font-medium">{asg.description}</p>}
                      </div>

                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                        asg.is_closed ? 'badge-glass-rose' : 'badge-glass-emerald'
                      }`}>
                        {asg.status_badge}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs text-slate-800 bg-white/60 backdrop-blur-md p-3.5 rounded-xl border border-slate-200/80 shadow-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-700 font-bold flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-600" /> Announced:
                        </span>
                        <span className="font-mono text-slate-950 font-bold">{asg.announcement_date || '2026-08-25'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-700 font-bold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-indigo-600" /> Deadline:
                        </span>
                        <span className="font-mono text-indigo-950 font-black">{new Date(asg.deadline).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200">
                        <span className="text-slate-700 font-bold">Turnout Metric:</span>
                        <span className="font-bold text-cyan-900">{asg.turnout_metric} ({asg.turnout_percentage}%)</span>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowEditAssignmentModal(asg)}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Assignment
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAssignmentFilter(asg.id);
                            setActiveTab('evaluations');
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Submissions
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirmModal(asg)}
                        aria-label={`Delete assignment ${asg.topic_title}`}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 flex items-center justify-center transition-all cursor-pointer"
                        title="Delete Assignment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}

            {/* TAB 2: STUDENT MANAGEMENT DIRECTORY */}
            {activeTab === 'students' && (
              showSkeletons ? (
                <SkeletonTable />
              ) : (
                <Suspense fallback={<SkeletonTable />}>
                  <StudentDirectoryTable
                    students={students}
                    onDeleteStudents={handleDeleteMultipleStudents}
                    onEditStudent={handleOpenEditStudentModal}
                    canManage={currentUser.role === 'MENTOR' || currentUser.role === 'HOD' || currentUser.role === 'ADMIN'}
                  />
                </Suspense>
              )
            )}

            {/* TAB 3: EVALUATION & GRADING HUB (SUBMISSION STATUS SPLIT & MASTER REPORT) */}
            {activeTab === 'evaluations' && (
              showSkeletons ? (
                <SkeletonTable />
              ) : (
                <Suspense fallback={<SkeletonTable />}>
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
                </Suspense>
              )
            )}

            {/* 4. HOD MENTOR WHITELIST & PROVISIONING TAB */}
            {activeTab === 'mentors' && currentUser.role === 'HOD' && (
              <Suspense fallback={<SkeletonTable />}>
                <HodMentorManager apiBase={API_BASE} />
              </Suspense>
            )}
            </div>
          </div>
        )}

        {/* ADMIN VIEW */}
        {currentUser.role === 'ADMIN' && (
          <div className="space-y-6 min-w-0">
            <div 
              role="tablist"
              aria-label="Admin tabs"
              className="relative flex items-center gap-1 bg-slate-200/70 backdrop-blur-md p-1.5 rounded-2xl border border-slate-300/70 shadow-inner max-w-full w-fit overflow-x-auto no-scrollbar"
            >
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'audit'}
                onClick={(e) => {
                  setAdminTab('audit');
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                }}
                className={`min-h-[44px] shrink-0 whitespace-nowrap px-4 py-2 text-xs font-bold rounded-xl transition-colors duration-200 cursor-pointer ${
                  adminTab === 'audit' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Global Audit Logs
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'settings'}
                onClick={(e) => {
                  setAdminTab('settings');
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                }}
                className={`min-h-[44px] shrink-0 whitespace-nowrap px-4 py-2 text-xs font-bold rounded-xl transition-colors duration-200 cursor-pointer ${
                  adminTab === 'settings' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                System Information & Records
              </button>
            </div>

            <div key={adminTab} className="fluid-panel space-y-6">
              {adminTab === 'audit' && (
                showSkeletons ? (
                  <SkeletonTable />
                ) : (
                  <div className="glass p-4 sm:p-6 space-y-4 min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-cyan-600 shrink-0" /> System Activity Audit Logs
                    </h3>

                    {/* Mobile (< 768px): Stacked Audit Log Cards */}
                    <div className="md:hidden space-y-2.5 max-h-[60vh] overflow-y-auto" data-testid="audit-mobile-cards">
                      {auditLogs.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-600">No audit entries recorded.</div>
                      ) : (
                        auditLogs.map((log, idx) => (
                          <article key={idx} className="p-3.5 rounded-2xl bg-white/80 border border-slate-200/80 text-xs space-y-1.5 min-w-0">
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <span className="font-bold text-slate-950 break-words">{log.action}</span>
                              <span className="font-mono text-[10px] text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 shrink-0">
                                {log.user || log.actor || 'SYSTEM'}
                              </span>
                            </div>
                            <p className="text-slate-700 text-[11px] break-words leading-relaxed">{log.details}</p>
                            <div className="font-mono text-[10px] text-slate-500">{log.timestamp}</div>
                          </article>
                        ))
                      )}
                    </div>

                    {/* Desktop (>= 768px): Semantic Audit Table */}
                    <div className="hidden md:block overflow-x-auto max-h-96 rounded-xl border border-slate-200/80 bg-white/75">
                      <table className="w-full text-left text-xs text-slate-800">
                        <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-md border-b border-slate-200 text-[11px] uppercase font-extrabold text-slate-700">
                          <tr>
                            <th className="py-2.5 px-3">Action</th>
                            <th className="py-2.5 px-3">Details</th>
                            <th className="py-2.5 px-3">Actor</th>
                            <th className="py-2.5 px-3 text-right">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70">
                          {auditLogs.map((log, idx) => (
                            <tr key={idx} className="hover:bg-white/90">
                              <td className="py-2.5 px-3 font-bold text-slate-950 whitespace-nowrap">{log.action}</td>
                              <td className="py-2.5 px-3 text-slate-700 break-words max-w-md">{log.details}</td>
                              <td className="py-2.5 px-3 font-mono text-indigo-800 whitespace-nowrap">{log.user || log.actor || 'SYSTEM'}</td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 text-right whitespace-nowrap">{log.timestamp}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              )}

              {adminTab === 'settings' && (
                <div className="glass p-4 sm:p-6 space-y-4 min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Database className="w-4 h-4 text-indigo-600 shrink-0" /> Institutional Continuous Assessment System Settings
                  </h3>

                  <div className="p-4 rounded-xl bg-white/75 border border-slate-200 text-xs space-y-2 font-mono break-words">
                    <div>Institution: <span className="text-indigo-700 font-bold">Dhaanish Ahmed Institute of Technology</span></div>
                    <div>Department: <span className="text-indigo-700 font-bold">Artificial Intelligence & Data Science</span></div>
                    <div>Backend Engine: <span className="text-emerald-700 font-bold">FastAPI Hybrid ABL Evaluator v3.2.0</span></div>
                    <div>Server Time: <span className="text-cyan-700 font-bold">{systemStats?.server_time || '2026-09-01'}</span></div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STUDENT VIEW */}
        {currentUser.role === 'STUDENT' && (
          <div className="fluid-panel space-y-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-indigo-600" /> Active ABL Activity Submissions
            </h2>

            {showSkeletons ? (
              <SkeletonList count={2} />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {assignments.map((asg) => {
                const studentSub = submissions.find(
                  (s) => s.assignment_id === asg.id && s.reg_no.toLowerCase() === (currentUser.reg_no || currentUser.user_id).toLowerCase()
                );
                const isPastDeadline = Boolean(asg.is_closed || (asg.deadline && new Date() > new Date(asg.deadline)));

                return (
                  <div key={asg.id} className="glass p-4 sm:p-6 space-y-4 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 break-words">
                            {asg.subject_name}
                          </span>
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-200 break-words">
                            {asg.activity_type}
                          </span>
                        </div>
                        <h3 className="text-base font-black text-slate-950 mt-2 break-words">{asg.assignment_number}: {asg.topic_title}</h3>
                        {asg.description && <p className="text-xs text-slate-700 mt-1 font-medium break-words">{asg.description}</p>}
                      </div>

                      {isPastDeadline ? (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full badge-glass-rose flex items-center gap-1 shrink-0">
                          <Lock className="w-3 h-3" /> Portal Closed
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full badge-glass-emerald flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3 animate-pulse" /> Active Submission
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-white/55 border border-white/70 shadow-xs space-y-1 text-xs text-slate-800">
                      <div className="flex flex-wrap justify-between gap-1">
                        <span className="font-bold text-slate-700">Submission Deadline:</span>
                        <span className="font-mono text-indigo-950 font-black break-words">{new Date(asg.deadline).toLocaleString()}</span>
                      </div>
                    </div>

                    {/* Student Upload Section with Active File, Mandatory Humanization Gate & Pre-submission Preview */}
                    <div className="space-y-4">
                      <Suspense fallback={<div className="h-32 rounded-xl bg-slate-100/50 animate-pulse" />}>
                        <StudentUploadSection
                          studentId={currentUser.reg_no || currentUser.user_id}
                          studentName={currentUser.name}
                          assignmentId={asg.id}
                          assignmentTitle={asg.topic_title}
                          isDeadlinePassed={isPastDeadline}
                          submission={studentSub}
                          apiBase={API_BASE}
                          onRefresh={fetchData}
                          onOpenViewer={(url, fname) => {
                            const cacheBusted = `${url}?v=${encodeURIComponent(studentSub?.updated_at || studentSub?.updatedAt || Date.now())}`;
                            openDocumentViewer(cacheBusted, fname, currentUser.name, currentUser.reg_no || currentUser.user_id, studentSub?.id);
                          }}
                        />
                      </Suspense>

                      {/* If evaluated and verified by faculty, show score summary cards underneath */}
                      {studentSub && (studentSub.is_mentor_evaluated || studentSub.verification_status?.includes("Verified") || studentSub.human_override) && (
                        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-indigo-900 font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> Evaluated & Verified by Faculty
                            </span>
                            <span className="font-mono text-slate-700 font-bold text-[11px]">Submitted at: {studentSub.submitted_at}</span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center p-3 rounded-xl bg-white/65 border border-white/70">
                            <div>
                              <div className="text-[10px] font-bold text-slate-700">Base Score</div>
                              <div className="text-sm font-black text-slate-950 font-mono">{studentSub.evaluation?.base_score}</div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold text-slate-700">Format Penalty</div>
                              <div className="text-sm font-black text-rose-600 font-mono">-{studentSub.evaluation?.format_penalty}</div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold text-slate-700">Final Mark (100)</div>
                              <div className="text-sm font-black text-indigo-700 font-mono">{studentSub.evaluation?.final_mark}</div>
                            </div>
                            <div className="bg-emerald-50 rounded p-0.5 border border-emerald-100">
                              <div className="text-[10px] text-emerald-950 font-black">CA Mark (20)</div>
                              <div className="text-sm font-black text-emerald-700 font-mono">
                                {Math.round((studentSub.evaluation?.final_mark || 0) / 5)} / 20
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setShowFeedbackModal(studentSub)}
                            className="w-full min-h-[44px] py-2.5 rounded-xl btn-indigo text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
            )}

            {/* Student RAG AI Assistant Floating Core & Panel */}
            <Suspense fallback={null}>
              <StudentAiAssistant assignments={assignments} apiBase={API_BASE} />
            </Suspense>
          </div>
        )}
      </main>

      {/* ==========================================
          MODALS & DRAWERS
      ========================================== */}

      {/* 1. CONSOLIDATED MASTER GRADE LEDGER PREVIEW MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showMasterLedgerModal)}
        onClose={() => setShowMasterLedgerModal(false)}
        title="Consolidated Grade Ledger Preview (Activities 1 to 5)"
        subtitle="Dhaanish Ahmed Institute of Technology • Department of Artificial Intelligence & Data Science"
        icon={
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white flex items-center justify-center shadow-md">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
        }
        maxWidth="max-w-5xl"
        headerExtra={
          <button
            type="button"
            onClick={() => window.open(`${API_BASE}/export/consolidated-master-csv`, '_blank')}
            className="min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-2 rounded-xl shadow-sm flex items-center gap-1.5 text-xs cursor-pointer"
            title="Export Master Continuous Assessment Ledger to Excel Safe CSV"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Download Spreadsheet (.CSV)</span>
            <span className="sm:hidden">CSV</span>
          </button>
        }
      >
        {loadingLedger ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-700">
            <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
            <p className="text-xs font-bold">Aggregating 5-Activity Continuous Assessment Ledger...</p>
          </div>
        ) : ledgerData ? (
          <div className="space-y-4 min-w-0">
            {/* Cohort Stats Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 glass rounded-xl text-xs flex items-center justify-between gap-2">
                <span className="text-slate-700 font-bold">Total Enrolled Cohort:</span>
                <span className="font-mono font-black text-slate-950">{ledgerData.stats?.total_students} Students</span>
              </div>
              <div className="p-3.5 glass rounded-xl text-xs flex items-center justify-between gap-2">
                <span className="text-indigo-900 font-bold">Class CA Average:</span>
                <span className="font-mono font-black text-indigo-950">{ledgerData.stats?.class_average_ca} / 100</span>
              </div>
              <div className="p-3.5 glass rounded-xl text-xs flex items-center justify-between gap-2">
                <span className="text-emerald-900 font-bold">Scale:</span>
                <span className="font-black text-emerald-950">5 Activities × 20 Marks = 100</span>
              </div>
            </div>

            {/* Real-time Student Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search by student name or register number in ledger..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl slate-input text-xs"
              />
            </div>

            {(() => {
              const matchedLedger = (ledgerData.students_ledger || []).filter(
                (st) =>
                  !ledgerSearch.trim() ||
                  st.name.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
                  st.reg_no.toLowerCase().includes(ledgerSearch.toLowerCase())
              );
              return (
                <>
                  {/* MOBILE (< 768px): Stacked Ledger Cards */}
                  <div className="md:hidden space-y-3" data-testid="ledger-mobile-cards">
                    {matchedLedger.map((st) => (
                      <article key={st.reg_no} className="p-3.5 rounded-2xl bg-white/80 border border-slate-200 space-y-2.5 min-w-0">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={st.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'} alt={st.name} className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-extrabold text-slate-950 text-xs break-words">{st.name}</div>
                              <div className="font-mono text-cyan-800 font-bold text-[11px] break-all">{st.reg_no}</div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-mono font-black text-xs shrink-0">
                            {st.total_ca_score} / 100
                          </span>
                        </div>
                        <dl className="grid grid-cols-5 gap-1.5 text-center pt-1">
                          {[1, 2, 3, 4, 5].map((i) => {
                            const score = st.scores?.[`act_${i}`] ?? 0;
                            const status = st.statuses?.[`act_${i}_status`];
                            const isSub = status && status !== 'Not Submitted';
                            return (
                              <div key={i} className="p-1.5 rounded-xl bg-slate-50 border border-slate-200">
                                <dt className="text-[9px] font-bold text-slate-500">A{i}</dt>
                                <dd className="font-mono font-black text-[11px] text-slate-900 mt-0.5">
                                  {isSub ? `${score}/20` : 'Pending'}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      </article>
                    ))}
                  </div>

                  {/* DESKTOP (>= 768px): Semantic Table */}
                  <div className="hidden md:block glass-table-wrap overflow-x-auto max-h-[50vh]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur-md shadow-xs">
                        <tr className="border-b border-slate-200 text-slate-900 font-extrabold">
                          <th className="py-3 px-3 whitespace-nowrap font-black">Student Details</th>
                          {[1, 2, 3, 4, 5].map((i) => {
                            const act = ledgerData.activity_map?.[`Activity ${i}`];
                            return (
                              <th key={i} className="py-3 px-3 whitespace-nowrap text-center">
                                <div className="font-black text-slate-950">Activity {i} (20 Scale)</div>
                                <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[9px] font-bold bg-white/60 border border-indigo-100 text-indigo-800 truncate max-w-[140px]">
                                  {act?.activity_type || 'Rubric'}
                                </span>
                              </th>
                            );
                          })}
                          <th className="py-3 px-3 whitespace-nowrap text-center font-black bg-emerald-100/80 text-emerald-950">
                            Total CA (100 Scale)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100/80">
                        {matchedLedger.map((st) => (
                          <tr key={st.reg_no} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <img src={st.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'} alt={st.name} className="w-7 h-7 rounded-full object-cover border border-slate-200" />
                                <div>
                                  <div className="font-extrabold text-slate-950">{st.name}</div>
                                  <div className="font-mono text-cyan-800 font-bold text-[11px]">{st.reg_no}</div>
                                </div>
                              </div>
                            </td>
                            {[1, 2, 3, 4, 5].map((i) => {
                              const score = st.scores?.[`act_${i}`] ?? 0;
                              const status = st.statuses?.[`act_${i}_status`];
                              const isSubmitted = status && status !== 'Not Submitted';
                              return (
                                <td key={i} className="py-2.5 px-3 text-center whitespace-nowrap">
                                  {isSubmitted ? (
                                    <div className="inline-flex flex-col items-center">
                                      <span className="font-mono font-black text-slate-950 text-xs">
                                        {score} <span className="text-[10px] font-bold text-slate-600">/ 20</span>
                                      </span>
                                      <span className="text-[9px] font-bold text-emerald-800">{getDescriptorForScore(score)}</span>
                                    </div>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold badge-glass-amber">
                                      Pending
                                    </span>
                                  )}
                                </td>
                              );
                            })}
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
                </>
              );
            })()}
          </div>
        ) : (
          <div className="py-12 text-center text-slate-600 text-xs font-medium">
            No ledger records available.
          </div>
        )}
      </ResponsiveModal>

      {/* 2. FACULTY CRITERIA ASSESSMENT MODAL (LIGHT INSTITUTIONAL THEME & STRICT INTEGER ROUNDING) */}
      {showMentorModal && (() => {
        const asg = assignments.find(a => a.id === showMentorModal.assignment_id);
        const schema = getRubricSchemaForActivity(asg?.activity_type || showMentorModal.evaluation?.activity_type);

        const modalData = {
          studentName: showMentorModal.student_name,
          registerNumber: showMentorModal.reg_no,
          submissionId: showMentorModal.id,
          fileName: showMentorModal.filename || showMentorModal.fileName || showMentorModal.original_filename,
          fileUrl: showMentorModal.file_url || showMentorModal.fileUrl,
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
              evaluator: isFaculty ? 'FACULTY' : 'AI',
              feedback: existing.justification || existing.feedback || (isFaculty ? 'Faculty continuous assessment rubric criterion.' : 'Autonomous natural language and technical AI evaluation.'),
              gradeBadge: existing.level || (toWholeInt(scoreVal) >= 18 ? 'Excellent' : 'Good')
            };
          }),
          formatViolations: showMentorModal.evaluation?.format_violations || [],
          penaltyMarks: toWholeInt(showMentorModal.evaluation?.format_penalty || mentorFormatPenalty || 0),
          strengths: showMentorModal.evaluation?.strengths || [],
          missingConcepts: showMentorModal.evaluation?.missing_concepts || []
        };

        const handleSave = async (marks) => {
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
          } catch (err) {
            alert(err.message);
          }
        };

        return (
          <Suspense fallback={null}>
            <MarkAllocationModal
              isOpen={Boolean(showMentorModal)}
              onClose={() => setShowMentorModal(null)}
              data={modalData}
              userRole={currentUser.role}
              onSaveFacultyMarks={handleSave}
            />
          </Suspense>
        );
      })()}

      {/* 3. CREATE ASSIGNMENT MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showCreateAssignmentModal)}
        onClose={() => setShowCreateAssignmentModal(false)}
        title="Create New ABL Activity Entry"
        maxWidth="max-w-xl"
        footer={
          <button
            type="submit"
            form="create-assignment-form"
            className="w-full min-h-[44px] py-2.5 rounded-xl btn-indigo font-bold text-xs cursor-pointer"
          >
            Publish ABL Assignment Entry
          </button>
        }
      >
        <form id="create-assignment-form" onSubmit={handleCreateAssignment} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Subject Name</label>
            <input
              type="text"
              value={newAsg.subject_name}
              onChange={(e) => setNewAsg({ ...newAsg, subject_name: e.target.value })}
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Activity Number</label>
              <select
                value={newAsg.assignment_number}
                onChange={(e) => setNewAsg({ ...newAsg, assignment_number: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-semibold"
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-semibold"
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
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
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
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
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
        </form>
      </ResponsiveModal>

      {/* 4. EDIT ASSIGNMENT MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showEditAssignmentModal)}
        onClose={() => setShowEditAssignmentModal(null)}
        title="Edit Assignment Details"
        icon={<Edit3 className="w-4 h-4 text-indigo-600" />}
        maxWidth="max-w-xl"
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEditAssignmentModal(null)}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-assignment-form"
              className="flex-1 min-h-[44px] py-2.5 rounded-xl btn-indigo font-bold cursor-pointer text-xs"
            >
              Save Assignment Changes
            </button>
          </div>
        }
      >
        {showEditAssignmentModal && (
          <form id="edit-assignment-form" onSubmit={handleEditAssignmentSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Subject Name</label>
              <input
                type="text"
                value={showEditAssignmentModal.subject_name}
                onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, subject_name: e.target.value })}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Activity Number</label>
                <select
                  value={showEditAssignmentModal.assignment_number}
                  onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, assignment_number: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-semibold"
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-semibold"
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Submission Deadline</label>
              <input
                type="datetime-local"
                value={showEditAssignmentModal.deadline.slice(0, 16)}
                onChange={(e) => setShowEditAssignmentModal({ ...showEditAssignmentModal, deadline: e.target.value + ':00' })}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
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
          </form>
        )}
      </ResponsiveModal>

      {/* 5. DELETE CONFIRMATION MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showDeleteConfirmModal)}
        onClose={() => setShowDeleteConfirmModal(null)}
        title="Confirm Assignment Deletion"
        subtitle="This action will delete the assignment and associated submissions."
        icon={
          <div className="p-2 rounded-full bg-rose-100 border border-rose-200">
            <AlertOctagon className="w-5 h-5 text-rose-600" />
          </div>
        }
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowDeleteConfirmModal(null)}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteAssignment}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl btn-rose text-xs font-bold cursor-pointer"
            >
              Delete Assignment Permanently
            </button>
          </div>
        }
      >
        {showDeleteConfirmModal && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1 font-mono break-words">
            <div>ID: {showDeleteConfirmModal.id}</div>
            <div>Topic: {showDeleteConfirmModal.topic_title}</div>
          </div>
        )}
      </ResponsiveModal>

      {/* 6. ONBOARD STUDENT MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showOnboardStudentModal)}
        onClose={() => setShowOnboardStudentModal(false)}
        title="Onboard New Student Profile"
        maxWidth="max-w-md"
        footer={
          <button
            type="submit"
            form="onboard-student-form"
            className="w-full min-h-[44px] py-2.5 rounded-xl btn-cyan font-bold text-xs cursor-pointer"
          >
            Register & Onboard Student
          </button>
        }
      >
        <form id="onboard-student-form" onSubmit={handleOnboardStudent} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Student Full Name</label>
            <input
              type="text"
              value={newStudent.name}
              onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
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
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-mono"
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
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-mono"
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
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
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
                className="flex-1 min-h-[44px] p-1.5 rounded-xl slate-input text-[11px] file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700"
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
        </form>
      </ResponsiveModal>

      {/* 7. BULK UPLOAD STUDENTS MODAL (Add a Student Data) */}
      <ResponsiveModal
        isOpen={Boolean(showBulkUploadModal)}
        onClose={() => setShowBulkUploadModal(false)}
        title="Add a Student Data (Bulk Onboarding)"
        icon={<UploadCloud className="w-5 h-5 text-cyan-600" />}
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulkUploadModal(false)}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 cursor-pointer text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="bulk-upload-form"
              disabled={bulkUploading || !bulkCsvFile}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl btn-cyan font-bold flex items-center justify-center gap-2 cursor-pointer text-xs"
            >
              {bulkUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Import Students'}
            </button>
          </div>
        }
      >
        <form id="bulk-upload-form" onSubmit={handleBulkUpload} className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 space-y-2">
            <p className="font-semibold text-slate-800">CSV Template Requirements:</p>
            <p className="text-[11px] leading-relaxed">
              Your CSV should contain the following column headers:
              <code className="block font-mono bg-white/80 p-1.5 rounded-lg border border-slate-200 mt-1 text-indigo-700 font-bold break-words">
                Register Number, Full Name, DOB, Department
              </code>
            </p>
            <div className="pt-1">
              <a
                href={`${API_BASE}/students/sample-csv`}
                download="Sample_Student_Onboarding_Template.csv"
                className="text-indigo-600 hover:text-indigo-800 font-semibold underline inline-flex items-center gap-1 text-[11px] min-h-[44px]"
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
              className="w-full min-h-[44px] p-2 rounded-xl slate-input text-[11px] file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-cyan-50 file:text-cyan-700"
            />
          </div>
        </form>
      </ResponsiveModal>

      {/* 8. EDIT STUDENT MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showEditStudentModal)}
        onClose={() => setShowEditStudentModal(null)}
        title="Edit Student Profile"
        icon={<Edit3 className="w-4 h-4 text-indigo-600" />}
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEditStudentModal(null)}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-student-form"
              className="flex-1 min-h-[44px] py-2.5 rounded-xl btn-indigo font-bold cursor-pointer text-xs"
            >
              Save Profile Changes
            </button>
          </div>
        }
      >
        <form id="edit-student-form" onSubmit={handleEditStudentSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Student Full Name</label>
            <input
              type="text"
              value={editStudentData.name}
              onChange={(e) => setEditStudentData({ ...editStudentData, name: e.target.value })}
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Register Number (Read-only ID)</label>
            <input
              type="text"
              value={editStudentData.reg_no}
              disabled
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 font-mono text-slate-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Date of Birth (Login Password - DDMMYYYY)</label>
            <input
              type="text"
              value={editStudentData.dob}
              onChange={(e) => setEditStudentData({ ...editStudentData, dob: e.target.value })}
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-mono"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Department</label>
            <input
              type="text"
              value={editStudentData.department}
              onChange={(e) => setEditStudentData({ ...editStudentData, department: e.target.value })}
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Update Profile Photo</label>
            <div className="flex items-center gap-2">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e, true)}
                className="flex-1 min-h-[44px] p-1.5 rounded-xl slate-input text-[11px] file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700"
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
        </form>
      </ResponsiveModal>

      {/* 9. STUDENT SUBMISSION UPLOAD MODAL */}
      {showSubmissionModal && (() => {
        const isModalPastDeadline = Boolean(showSubmissionModal.is_closed || (showSubmissionModal.deadline && new Date() > new Date(showSubmissionModal.deadline)));
        const existingSub = currentUser ? submissions.find(s => s.assignment_id === showSubmissionModal.id && s.reg_no === (currentUser.reg_no || currentUser.user_id)) : null;
        const isLocked = isModalPastDeadline || Boolean(existingSub && (existingSub.is_locked || existingSub.status === 'EVALUATED'));

        return (
          <ResponsiveModal
            isOpen={Boolean(showSubmissionModal)}
            onClose={() => {
              setShowSubmissionModal(null);
              setSelectedFile(null);
              resetModalScan();
            }}
            title="Upload Activity Submission"
            maxWidth="max-w-lg"
            footer={
              isLocked ? (
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[44px] py-3 rounded-xl bg-gray-400 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-not-allowed shadow-none"
                >
                  <Lock className="w-4 h-4" /> {isModalPastDeadline ? 'Portal Closed (Deadline Passed)' : 'Submission Finalized (Locked)'}
                </button>
              ) : (
                <button
                  type="submit"
                  form="modal-submission-form"
                  disabled={uploadProgress || !selectedFile || isModalScanning || !isModalEligible}
                  className={`w-full min-h-[44px] py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-xs ${
                    !selectedFile || uploadProgress || isModalScanning || !isModalEligible
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                      : 'btn-indigo cursor-pointer shadow-lg active:scale-95'
                  }`}
                >
                  {uploadProgress ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : isModalScanning ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Scanning Document...
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4" /> Submit Assignment
                    </>
                  )}
                </button>
              )
            }
          >
            <form id="modal-submission-form" onSubmit={handleUploadSubmission} className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
                <div className="font-bold text-slate-900 break-words">{showSubmissionModal.topic_title}</div>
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
                  onFileChange={(file) => {
                    setSelectedFile(file);
                    if (file) {
                      scanModalFile(file);
                    } else {
                      resetModalScan();
                    }
                  }}
                  isLocked={isLocked}
                />
              </div>

              <AuthenticityMeter
                status={modalScanStatus}
                result={modalScanResult}
                errorMessage={modalScanError}
                onRetry={() => selectedFile && scanModalFile(selectedFile)}
              />
            </form>
          </ResponsiveModal>
        );
      })()}

      {/* 10. EVALUATION RUBRIC BREAKDOWN MODAL */}
      {showFeedbackModal && (() => {
        const asg = assignments.find(a => a.id === showFeedbackModal.assignment_id);
        const schema = getRubricSchemaForActivity(asg?.activity_type || showFeedbackModal.evaluation?.activity_type);

        const modalData = {
          studentName: showFeedbackModal.student_name,
          registerNumber: showFeedbackModal.reg_no,
          submissionId: showFeedbackModal.id,
          fileName: showFeedbackModal.filename || showFeedbackModal.fileName || showFeedbackModal.original_filename,
          fileUrl: showFeedbackModal.file_url || showFeedbackModal.fileUrl,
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
              evaluator: isFaculty ? 'FACULTY' : 'AI',
              feedback: existing.justification || existing.feedback || (isFaculty ? 'Faculty continuous assessment rubric criterion.' : 'Autonomous natural language and technical AI evaluation.'),
              gradeBadge: existing.level || (toWholeInt(rawScore) >= 18 ? 'Excellent' : 'Good')
            };
          }),
          formatViolations: showFeedbackModal.evaluation?.format_violations || [],
          penaltyMarks: toWholeInt(showFeedbackModal.evaluation?.format_penalty || 0),
          strengths: showFeedbackModal.evaluation?.strengths || [],
          missingConcepts: showFeedbackModal.evaluation?.missing_concepts || []
        };

        const handleSaveFacultyMarks = async (marks) => {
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
          } catch (err) {
            alert(err.message);
          }
        };

        return (
          <Suspense fallback={null}>
            <ContinuousAssessmentBreakdownModal
              isOpen={Boolean(showFeedbackModal)}
              onClose={() => setShowFeedbackModal(null)}
              data={modalData}
              userRole={currentUser.role}
              onSaveFacultyMarks={currentUser.role !== 'STUDENT' ? handleSaveFacultyMarks : undefined}
            />
          </Suspense>
        );
      })()}

      {/* 11. OVERRIDE SCORE MODAL */}
      <ResponsiveModal
        isOpen={Boolean(showOverrideModal)}
        onClose={() => setShowOverrideModal(null)}
        title="Human-in-the-Loop 100-Mark Override"
        maxWidth="max-w-md"
        footer={
          <button
            type="submit"
            form="override-score-form"
            className="w-full min-h-[44px] py-2.5 rounded-xl btn-emerald font-bold text-xs cursor-pointer"
          >
            Save & Push Override
          </button>
        }
      >
        {showOverrideModal && (
          <form id="override-score-form" onSubmit={handleOverrideSubmit} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700 break-words">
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-mono"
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl slate-input font-mono text-rose-600 font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Calculated Final Mark (out of 100)</label>
              <input
                type="number"
                readOnly
                value={overrideData.new_final_mark}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono font-extrabold text-sm"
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
          </form>
        )}
      </ResponsiveModal>

      {/* 11B. DEDICATED DUAL-CELL 40-MARK ENTRY ALLOCATOR (20 + 20) */}
      {showDualCellModal && (() => {
        const asg = assignments.find(a => a.id === showDualCellModal.assignment_id);
        const schema = getRubricSchemaForActivity(asg?.activity_type || showDualCellModal.evaluation?.activity_type);
        const crit4 = schema.criteria[3] || schema.criteria[schema.criteria.length - 2] || { id: 'crit_4', name: 'Presentation & Defense', maxMarks: 20 };
        const crit5 = schema.criteria[4] || schema.criteria[schema.criteria.length - 1] || { id: 'crit_5', name: 'Report & Documentation', maxMarks: 20 };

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
          <ResponsiveModal
            isOpen={Boolean(showDualCellModal)}
            onClose={() => setShowDualCellModal(null)}
            title={
              <span className="inline-flex items-center gap-2 flex-wrap text-[#090D16]">
                <span>Dual-Cell 40-Mark Entry</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">20 + 20</span>
              </span>
            }
            subtitle={`Student: ${showDualCellModal.student_name} (${showDualCellModal.reg_no})`}
            icon={
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <Award className="w-5 h-5" />
              </div>
            }
            maxWidth="max-w-2xl"
            footer={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDualCellModal(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-white/85 border border-slate-200/90 text-[#1E293B] font-semibold hover:bg-white hover:text-[#090D16] cursor-pointer text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="dual-cell-form"
                  disabled={dualCellSubmitting}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl btn-emerald font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer text-xs"
                >
                  {dualCellSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Save 40M Allocation'}
                </button>
              </div>
            }
          >
            <form id="dual-cell-form" onSubmit={handleDualCellSubmit} className="space-y-4 text-xs text-[#1E293B]">
              <div className="p-3.5 rounded-2xl glass-nested flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#334155] uppercase tracking-wider">Assignment Schema</div>
                  <div className="text-sm font-bold text-[#090D16] break-words">{schema.title}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-semibold text-[#334155]">AI Baseline Subscore</div>
                  <div className="text-sm font-mono font-bold text-indigo-700">{aiSum} / {aiCriteria.length * 20} Marks</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[
                  { key: 'c4', label: 'Criterion 4 (20M)', name: crit4.name, value: dualCellScores.c4 },
                  { key: 'c5', label: 'Criterion 5 (20M)', name: crit5.name, value: dualCellScores.c5 },
                ].map((cell) => (
                  <div key={cell.key} className="p-4 rounded-2xl glass-nested border-emerald-200/80 bg-emerald-50/40 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded border border-emerald-200">
                          {cell.label}
                        </span>
                        <h4 className="font-bold text-[#090D16] text-xs mt-1.5 leading-snug break-words">{cell.name}</h4>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-lg font-black font-mono text-emerald-700">
                          {cell.value} <span className="text-xs text-[#334155] font-normal">/ 20</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {stepOptions.map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => setDualCellScores(prev => ({ ...prev, [cell.key]: step }))}
                          className={`min-w-[44px] min-h-[44px] flex-1 py-1.5 text-center rounded-xl font-bold transition-all text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                            cell.value === step
                              ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500'
                              : 'bg-white/85 text-[#1E293B] border border-slate-200/90 hover:bg-white hover:text-[#090D16]'
                          }`}
                        >
                          {step}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] font-semibold text-[#334155]">Direct Entry:</span>
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={cell.value}
                        onChange={(e) => {
                          const val = Math.min(20, Math.max(0, parseInt(e.target.value) || 0));
                          setDualCellScores(prev => ({ ...prev, [cell.key]: val }));
                        }}
                        className="w-16 min-h-[44px] px-2 py-1 rounded-lg glass-input text-emerald-700 font-mono font-bold text-center text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[#334155] font-semibold mb-1">Format Penalty Adjustment</label>
                  <select
                    value={dualCellPenalty}
                    onChange={(e) => setDualCellPenalty(parseInt(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl glass-input text-rose-700 font-bold font-mono focus:outline-none focus:border-rose-500"
                  >
                    <option value="0" className="bg-white text-[#090D16]">0 Marks (No Penalty)</option>
                    <option value="5" className="bg-white text-rose-700">-5 Marks (Minor Violation)</option>
                    <option value="10" className="bg-white text-rose-700">-10 Marks (Moderate Violation)</option>
                    <option value="15" className="bg-white text-rose-700">-15 Marks (Major Violation)</option>
                    <option value="20" className="bg-white text-rose-700">-20 Marks (Severe Violation)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#334155] font-semibold mb-1">Faculty Verification Note</label>
                  <input
                    type="text"
                    value={dualCellFeedback}
                    onChange={(e) => setDualCellFeedback(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl glass-input text-[#090D16] focus:outline-none"
                    placeholder="Observation and grading notes..."
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl glass space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#334155]">
                  <span>AI Subscore: <strong className="text-indigo-700 font-mono">{aiSum} / {aiCriteria.length * 20}</strong></span>
                  <span>+ Dual 40M: <strong className="text-emerald-700 font-mono">{dualCellSum} / 40</strong></span>
                  <span>- Penalty: <strong className="text-rose-700 font-mono">-{dualCellPenalty}</strong></span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 text-center">
                  <div className="p-2.5 rounded-xl bg-indigo-50/75 border border-indigo-200/80">
                    <div className="text-[10px] text-[#334155] uppercase font-bold tracking-wider">Final Mark (100)</div>
                    <div className="text-xl font-black font-mono text-indigo-700 mt-0.5">{finalMarkCalc} / 100</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80">
                    <div className="text-[10px] text-emerald-800 uppercase font-bold tracking-wider">CA Score (20)</div>
                    <div className="text-xl font-black font-mono text-emerald-700 mt-0.5">{caMarkCalc} / 20</div>
                  </div>
                </div>
              </div>
            </form>
          </ResponsiveModal>
        );
      })()}

      {/* 12. IN-APP DOCUMENT PREVIEW MODAL */}
      {isViewerOpen && (
        <Suspense fallback={null}>
          <DocumentViewer
            fileUrl={selectedDocumentUrl}
            fileName={selectedDocumentName}
            studentName={selectedDocumentStudent}
            registerNumber={selectedDocumentRegNo}
            submissionId={selectedDocumentSubId}
            userRole={currentUser.role}
            apiBase={API_BASE}
            renderedHtml={renderedHtml}
            isLoading={isLoadingDoc}
            onClose={() => setIsViewerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
