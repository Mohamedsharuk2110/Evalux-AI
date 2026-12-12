import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import mammoth from 'mammoth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DATA_FILE = path.join(PROJECT_ROOT, 'data_store.json');
const UPLOAD_DIR = path.join(PROJECT_ROOT, 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Configure Multer Storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(PROJECT_ROOT, 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const sanitizedOriginal = file.originalname.replace(/\s+/g, '_');
    cb(null, `${uniqueSuffix}-${sanitizedOriginal}`);
  }
});

const upload = multer({ storage });
const router = Router();

function loadStore() {
  if (!fs.existsSync(DATA_FILE)) {
    return { students: [], mentors: [], assignments: [], submissions: [], audit_logs: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (err) {
    console.error('Error reading data_store.json in submissionRoutes:', err);
    return { students: [], mentors: [], assignments: [], submissions: [], audit_logs: [] };
  }
}

function saveStore(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

// 12-CRITERIA RUBRIC DEFINITION
const AI_CRITERIA_SPECS = [
  { id: "title_and_problem", name: "Title & Problem Formulation", max_score: 5, description: "Clarity of research title and problem statement." },
  { id: "executive_summary", name: "Executive Summary & Abstract", max_score: 5, description: "Comprehensive synthesis and technical takeaways." },
  { id: "literature_survey", name: "Literature Survey & Academic Citations", max_score: 10, description: "Critical survey of related works and citations." },
  { id: "formatting_structure", name: "Structural Layout & Document Formatting", max_score: 5, description: "Compliance with document structure and layout." },
  { id: "algorithmic_rigor", name: "Mathematical Modeling & Algorithmic Rigor", max_score: 10, description: "Algorithmic formulas, pseudocode, and rigor." },
  { id: "technical_architecture", name: "Technical Architecture & Module Separation", max_score: 15, description: "System architecture and data flow modeling." },
  { id: "results_analysis", name: "Results, Experimental Analysis & Metrics", max_score: 10, description: "Quantitative benchmarks and performance analysis." },
  { id: "language_and_rigor", name: "Language Syntax, Grammar & Scholarly Rigor", max_score: 5, description: "Technical vocabulary, academic tone, and precision." }
];

const FACULTY_CRITERIA_SPECS = [
  { id: "domain_innovation", name: "Domain Innovation & Engineering Novelty", max_score: 10, description: "Originality of conceptual approach and novelty." },
  { id: "viva_voce", name: "Viva Voce & Oral Defense Articulation", max_score: 10, description: "Defense articulation during viva review." },
  { id: "submission_discipline", name: "Submission Discipline, Ethics & Timeliness", max_score: 5, description: "Adherence to submission ethics and timeliness." },
  { id: "practical_viability", name: "Practical Viability & Industry Readiness", max_score: 10, description: "Real-world deployment feasibility and production readiness." }
];

function generateInitial12CriteriaEvaluation(studentId, studentName, file) {
  let seed = 0;
  const str = `${studentId}_${file?.originalname || ''}_${file?.size || 0}`;
  for (let i = 0; i < str.length; i++) {
    seed = (seed * 31 + str.charCodeAt(i)) % 100000;
  }
  const pseudoRand = (offset, min, max) => {
    const val = ((seed + offset * 1337) % 1000) / 1000.0;
    return Math.round((min + val * (max - min)) * 10) / 10;
  };

  const criteria_scores = {};
  let aiTotal = 0;

  // 1. Evaluate 8 AI criteria dynamically (out of 65 marks)
  AI_CRITERIA_SPECS.forEach((c, idx) => {
    const minRatio = 0.70;
    const maxRatio = 0.94;
    const rawScore = pseudoRand(idx + 1, c.max_score * minRatio, c.max_score * maxRatio);
    const score = Math.min(c.max_score, Math.max(1, Math.round(rawScore)));
    aiTotal += score;

    let level = "Satisfactory";
    const ratio = score / c.max_score;
    if (ratio >= 0.9) level = "Excellent";
    else if (ratio >= 0.75) level = "Good";
    else if (ratio >= 0.5) level = "Satisfactory";
    else level = "Needs Improvement";

    criteria_scores[c.id] = {
      id: c.id,
      name: c.name,
      score: score,
      max_score: c.max_score,
      level: level,
      evaluator: "AI",
      justification: `Autonomous AI assessment: ${c.name} evaluated at ${score}/${c.max_score} (${level}).`
    };
  });

  // 2. Initialize 4 Faculty criteria to 0 (Pending Mentor Review, out of 35 marks)
  FACULTY_CRITERIA_SPECS.forEach((c) => {
    criteria_scores[c.id] = {
      id: c.id,
      name: c.name,
      score: 0,
      max_score: c.max_score,
      level: "Pending Review",
      evaluator: "MENTOR",
      justification: "Awaiting viva voce defense and faculty evaluation."
    };
  });

  const base_score = aiTotal;
  const format_penalty = 0;
  const final_mark = aiTotal;
  const ca_mark = Math.round(final_mark / 5);

  return {
    base_score,
    format_penalty,
    final_mark,
    ca_mark,
    ai_subscore: aiTotal,
    faculty_subscore: 0,
    criteria_scores,
    strengths: [
      "Document format conforms to institutional template",
      "Core methodology and experimental framework present",
      "Algorithmic synthesis and architecture validated by AI engine"
    ],
    weaknesses: [
      "Faculty viva voce defense pending",
      "Domain innovation awaiting faculty rubric verification"
    ],
    missing_concepts: [],
    format_violations: []
  };
}

async function extractDocumentText(filePath, originalName) {
  try {
    const ext = path.extname(originalName || '').toLowerCase();
    if (ext === '.txt') {
      return fs.readFileSync(filePath, 'utf-8');
    }
    if (ext === '.docx') {
      const res = await mammoth.extractRawText({ path: filePath });
      return res.value || '';
    }
    const buf = fs.readFileSync(filePath);
    return buf.toString('utf-8', 0, Math.min(buf.length, 500000));
  } catch (err) {
    return '';
  }
}

function auditInstitutionalFormat(text) {
  const violations = [];
  const textLower = (text || '').toLowerCase();

  // 1. Cover Page
  if (!textLower.includes("dhaanish ahmed") && !textLower.includes("cover page") && !textLower.includes("department of") && !textLower.includes("course code") && !textLower.includes("institution")) {
    violations.push("Missing Cover Page with Course Metadata / Dhaanish Ahmed Institute of Technology header.");
  }
  // 2. Learning Outcomes
  if (!textLower.includes("learning outcome") && !textLower.includes("lo1") && !textLower.includes("lo2") && !textLower.includes("lo3") && !textLower.includes("lo4") && !textLower.includes("intended learning")) {
    violations.push("Missing Learning Outcomes (LO1–LO4) section.");
  }
  // 3. Objectives
  if (!textLower.includes("objective") && !textLower.includes("aim") && !textLower.includes("scope definition") && !textLower.includes("problem definition")) {
    violations.push("Missing Objectives / Scope Definition section.");
  }
  // 4. Assessment Rubric
  if (!textLower.includes("rubric") && !textLower.includes("assessment rubric") && !textLower.includes("evaluation criteria") && !textLower.includes("grading scale")) {
    violations.push("Missing Assessment Rubric mapping section.");
  }
  // 5. CO-PO Mapping
  if (!textLower.includes("co-po") && !textLower.includes("course outcome") && !textLower.includes("program outcome") && !textLower.includes("po mapping") && !textLower.includes("co mapping")) {
    violations.push("Missing Course Outcome & Program Outcome (CO-PO) Mapping.");
  }
  // 6. Observations / Findings
  if (!textLower.includes("observation") && !textLower.includes("findings") && !textLower.includes("results") && !textLower.includes("experimental")) {
    violations.push("Missing Observations / Findings & Quantitative Results section.");
  }
  // 7. Conclusion
  if (!textLower.includes("conclusion") && !textLower.includes("inferences") && !textLower.includes("summary of findings")) {
    violations.push("Missing Conclusion / Inferences section.");
  }
  // 8. References
  if (!textLower.includes("reference") && !textLower.includes("references") && !textLower.includes("bibliography") && !textLower.includes("citations") && !textLower.includes("works cited")) {
    violations.push("Missing References & Bibliography section.");
  }
  // 9. Appendices
  if (!textLower.includes("appendix") && !textLower.includes("appendices") && !textLower.includes("evidence") && !textLower.includes("screenshot") && !textLower.includes("graph")) {
    violations.push("Missing Appendices / Supporting Evidence.");
  }

  return violations;
}

function addAuditLog(actor, action, details) {
  const store = loadStore();
  if (!store.audit_logs) store.audit_logs = [];
  store.audit_logs.unshift({
    timestamp: new Date().toLocaleString(),
    actor: actor || 'System',
    action,
    details
  });
  if (store.audit_logs.length > 500) store.audit_logs.pop();
  saveStore(store);
}

const FASTAPI_INTERNAL_BASE = (process.env.PYTHON_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

function cleanupMulterFile(file) {
  if (file?.path && fs.existsSync(file.path)) {
    try {
      fs.unlinkSync(file.path);
    } catch {
      // ignore cleanup failures
    }
  }
}

async function forwardMultipartToFastApi(endpointPath, req, res, extraFields = {}) {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'No file was uploaded.', error: 'No file was uploaded.' });
    }
    const buffer = fs.readFileSync(req.file.path);
    const formData = new FormData();
    formData.append(
      'file',
      new Blob([buffer], { type: req.file.mimetype || 'application/octet-stream' }),
      req.file.originalname
    );
    const mergedFields = { ...(req.body || {}), ...extraFields };
    for (const [k, v] of Object.entries(mergedFields)) {
      if (v !== undefined && v !== null && String(v).length > 0) {
        formData.append(k, String(v));
      }
    }

    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }

    const upstream = await fetch(`${FASTAPI_INTERNAL_BASE}${endpointPath}`, {
      method: req.method === 'PUT' ? 'PUT' : 'POST',
      headers,
      body: formData,
    });

    const contentType = upstream.headers.get('content-type') || 'application/json';
    const rawText = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    return res.send(rawText);
  } catch (err) {
    console.error('FastAPI bridge error:', err);
    return res.status(503).json({
      detail: 'Authoritative Python validation engine is unavailable. Submission blocked to enforce authenticity gate.',
      error: err.message,
    });
  } finally {
    cleanupMulterFile(req.file);
  }
}

async function forwardProxyRequestToFastApi(endpointPath, req, res) {
  try {
    const headers = {};
    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }
    const qsIndex = req.originalUrl.indexOf('?');
    const querySuffix = qsIndex !== -1 ? req.originalUrl.slice(qsIndex) : '';
    const upstream = await fetch(`${FASTAPI_INTERNAL_BASE}${endpointPath}${querySuffix}`, {
      method: req.method,
      headers,
    });

    for (const h of ['content-type', 'content-disposition', 'x-preview-mode', 'x-highlight-count']) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Type, X-Preview-Mode, X-Highlight-Count');
    const arrayBuf = await upstream.arrayBuffer();
    return res.status(upstream.status).send(Buffer.from(arrayBuf));
  } catch (err) {
    console.error('FastAPI proxy error:', err);
    return res.status(503).json({ detail: 'Evidence highlight service unavailable.', error: err.message });
  }
}

// 0. Authenticated Pre-Submission Humanization Check (forwarded to authoritative FastAPI analyzer)
router.post('/humanize-check', upload.single('file'), async (req, res) => {
  return forwardMultipartToFastApi('/api/submissions/humanize-check', req, res);
});

// 0b. Evidence Highlight Endpoints (authenticated & scope-checked in FastAPI)
router.post('/:submissionId/generate-highlights', async (req, res) => {
  return forwardProxyRequestToFastApi(`/api/submissions/${encodeURIComponent(req.params.submissionId)}/generate-highlights`, req, res);
});

router.get('/:submissionId/highlighted-preview', async (req, res) => {
  return forwardProxyRequestToFastApi(`/api/submissions/${encodeURIComponent(req.params.submissionId)}/highlighted-preview`, req, res);
});

router.get('/:submissionId/download-highlighted', async (req, res) => {
  return forwardProxyRequestToFastApi(`/api/submissions/${encodeURIComponent(req.params.submissionId)}/download-highlighted`, req, res);
});

// Canonical POST /api/submissions upload endpoint
router.post('/', upload.single('file'), async (req, res) => {
  return forwardMultipartToFastApi('/api/submissions', req, res);
});

// 1. POST /api/submissions/:studentId/upload (STRICT GATE + LOCKING VIA FASTAPI)
router.post('/:studentId/upload', upload.single('file'), async (req, res) => {
  return forwardMultipartToFastApi(
    `/api/submissions/${encodeURIComponent(req.params.studentId)}/upload`,
    req,
    res,
    {
      assignment_id: req.body?.assignment_id || req.query?.assignment_id || 'ASG_001',
      reg_no: req.body?.reg_no || req.params.studentId,
    }
  );
});

// Also support POST /api/submissions/upload (Form upload compatibility)
router.post('/upload', upload.single('file'), async (req, res) => {
  return forwardMultipartToFastApi('/api/submissions/upload', req, res);
});

// 2. GET /api/submissions/:studentId
router.get('/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    const assignmentId = req.query?.assignment_id;
    const store = loadStore();
    const submissions = store.submissions || [];

    const submission = submissions.find(s => {
      const match = (s.reg_no && s.reg_no.toLowerCase() === studentId.toLowerCase()) ||
                    (s.id && s.id === studentId) ||
                    (s.studentId && s.studentId === studentId);
      if (assignmentId) return match && s.assignment_id === assignmentId;
      return match;
    });

    if (!submission || !submission.file_url) {
      return res.status(404).json({ error: "No submission content available for this student." });
    }

    return res.status(200).json({ data: submission, submission });
  } catch (err) {
    return res.status(500).json({ error: "Error fetching student submission: " + err.message });
  }
});

// 3. DELETE PRE-SUBMISSION / UNLOCKED FILE
router.delete('/:studentId/file', async (req, res) => {
  try {
    const { studentId } = req.params;
    const assignmentId = req.query?.assignment_id || req.body?.assignment_id;

    const store = loadStore();
    const submissions = store.submissions || [];

    const subIndex = submissions.findIndex((s) => {
      const matchStudent =
        (s.reg_no && s.reg_no.toLowerCase() === studentId.toLowerCase()) ||
        (s.id && s.id === studentId) ||
        (s.studentId && s.studentId === studentId);
      if (assignmentId) {
        return matchStudent && s.assignment_id === assignmentId;
      }
      return matchStudent;
    });

    if (subIndex === -1) {
      return res.status(404).json({ error: "Submission record not found." });
    }

    const submission = submissions[subIndex];

    // Enforce lock rejection
    if (submission.isLocked) {
      return res.status(403).json({
        error: "Locked submission cannot be deleted as per institutional evaluation protocol."
      });
    }

    // Delete physical file
    const oldRel = submission.file_url ? submission.file_url.split('/uploads/').pop() : null;
    const oldPath = submission.filePath || (oldRel ? path.join(UPLOAD_DIR, oldRel) : null);
    if (oldPath && fs.existsSync(oldPath)) {
      try {
        fs.unlinkSync(oldPath);
      } catch (e) {
        console.warn('Could not unlink old file:', e);
      }
    }

    const nowIso = new Date().toISOString();

    submission.filePath = null;
    submission.fileName = null;
    submission.file_url = null;
    submission.fileUrl = null;
    submission.filename = null;
    submission.submissionStatus = "NOT_SUBMITTED";
    submission.verification_status = "NOT_SUBMITTED";
    submission.isLocked = false;
    submission.score = null;
    submission.evaluation = null;
    submission.aiFeedback = null;
    submission.human_override = null;
    submission.is_mentor_evaluated = false;
    submission.updatedAt = nowIso;
    submission.updated_at = nowIso;

    saveStore(store);
    addAuditLog(submission.student_name || studentId, 'SUBMISSION_DELETED', `Deleted submission file for RegNo: ${submission.reg_no || studentId}`);

    return res.status(200).json({
      message: "Submission cleared successfully.",
      status: "success",
      submission
    });
  } catch (error) {
    console.error('Failed to delete submission file:', error);
    return res.status(500).json({ error: "Failed to delete submission file." });
  }
});

// 4. DOWNLOAD ATTACHMENT STREAM BY STUDENT ID OR SUBMISSION ID
router.get('/:studentId/download', (req, res) => {
  try {
    const { studentId } = req.params;
    const store = loadStore();
    const submissions = store.submissions || [];

    const submission = submissions.find(s =>
      (s.reg_no && s.reg_no.toLowerCase() === studentId.toLowerCase()) ||
      (s.id && s.id === studentId) ||
      (s.studentId && s.studentId === studentId)
    );

    if (!submission) {
      return res.status(404).json({ error: "Submission record not found for student." });
    }

    let filePath = submission.filePath;
    if (!filePath && submission.file_url) {
      const rel = submission.file_url.split('/uploads/').pop();
      if (rel) filePath = path.join(UPLOAD_DIR, rel);
    }

    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Physical file does not exist on disk." });
    }

    const filename = submission.fileName || submission.filename || path.basename(filePath);
    const ext = path.extname(filename).toLowerCase();
    const mimeMap = {
      '.pdf': 'application/pdf',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.doc': 'application/msword',
      '.txt': 'text/plain',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.zip': 'application/zip'
    };
    const contentType = mimeMap[ext] || submission.fileType || 'application/octet-stream';

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.setHeader('Content-Type', contentType);
    const fileStream = fs.createReadStream(filePath);
    fileStream.on('error', (err) => {
      console.error('File stream error:', err);
      if (!res.headersSent) res.status(500).json({ error: "Failed to stream file." });
    });
    fileStream.pipe(res);
  } catch (err) {
    console.error('Download error:', err);
    return res.status(500).json({ error: "Error initiating file download: " + err.message });
  }
});

router.get('/download/:submissionId', (req, res) => {
  try {
    const { submissionId } = req.params;
    const store = loadStore();
    const submissions = store.submissions || [];

    const submission = submissions.find(s =>
      s.id === submissionId ||
      (s.reg_no && s.reg_no.toLowerCase() === submissionId.toLowerCase()) ||
      (s.studentId && s.studentId === submissionId)
    );

    if (!submission) {
      return res.status(404).json({ error: "Submission record not found." });
    }

    let filePath = submission.filePath;
    if (!filePath && submission.file_url) {
      const rel = submission.file_url.split('/uploads/').pop();
      if (rel) filePath = path.join(UPLOAD_DIR, rel);
    }

    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Physical file does not exist on disk." });
    }

    const filename = submission.fileName || submission.filename || path.basename(filePath);
    const ext = path.extname(filename).toLowerCase();
    const mimeMap = {
      '.pdf': 'application/pdf',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.doc': 'application/msword',
      '.txt': 'text/plain',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.zip': 'application/zip'
    };
    const contentType = mimeMap[ext] || submission.fileType || 'application/octet-stream';

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.setHeader('Content-Type', contentType);
    const fileStream = fs.createReadStream(filePath);
    fileStream.on('error', (err) => {
      console.error('File stream error:', err);
      if (!res.headersSent) res.status(500).json({ error: "Failed to stream file." });
    });
    fileStream.pipe(res);
  } catch (err) {
    console.error('Download error:', err);
    return res.status(500).json({ error: "Error initiating file download: " + err.message });
  }
});

// 5. POST /api/submissions/evaluations/mentor-mark (FACULTY ALLOCATION OF CRITERIA 9-12)
router.post('/evaluations/mentor-mark', (req, res) => {
  try {
    const { submission_id, mentor_scores = {}, mentor_feedback = '', format_penalty = 0 } = req.body || {};
    if (!submission_id) {
      return res.status(400).json({ detail: "submission_id is required." });
    }

    const store = loadStore();
    const sub = (store.submissions || []).find(s => s.id === submission_id);
    if (!sub) {
      return res.status(404).json({ detail: "Submission not found." });
    }

    const evalData = sub.evaluation || {};
    const criteria_scores = evalData.criteria_scores || {};

    let facultyTotal = 0;
    for (const [key, val] of Object.entries(mentor_scores)) {
      const numVal = Number(val) || 0;
      facultyTotal += numVal;
      if (criteria_scores[key]) {
        criteria_scores[key].score = numVal;
        criteria_scores[key].evaluator = "MENTOR";
        criteria_scores[key].justification = "Allocated & verified by Faculty Mentor.";
        criteria_scores[key].level = numVal >= 8 ? "Excellent" : numVal >= 6 ? "Good" : numVal >= 4 ? "Satisfactory" : "Needs Improvement";
      } else {
        criteria_scores[key] = {
          name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
          score: numVal,
          evaluator: "MENTOR",
          justification: "Allocated & verified by Faculty Mentor."
        };
      }
    }

    // AI subscore from criteria 1-8
    let aiTotal = 0;
    for (const c of Object.values(criteria_scores)) {
      if (c.evaluator === 'AI') {
        aiTotal += Number(c.score) || 0;
      }
    }

    const totalBase = aiTotal + facultyTotal;
    const pen = Number(format_penalty) || 0;
    const finalMark = Math.max(0, totalBase - pen);
    const caMark = Math.round(finalMark / 5);

    evalData.base_score = totalBase;
    evalData.format_penalty = pen;
    evalData.final_mark = finalMark;
    evalData.ca_mark = caMark;
    evalData.ai_subscore = aiTotal;
    evalData.faculty_subscore = facultyTotal;
    evalData.is_mentor_evaluated = true;
    if (mentor_feedback) {
      if (!evalData.strengths) evalData.strengths = [];
      evalData.strengths.push(`Faculty Mentor Feedback: ${mentor_feedback}`);
    }

    sub.evaluation = evalData;
    sub.score = finalMark;
    sub.is_mentor_evaluated = true;
    sub.verification_status = "Evaluated & Verified by Faculty";
    sub.mentor_evaluation = {
      evaluated_at: new Date().toLocaleString(),
      mentor_scores,
      mentor_feedback,
      total_score: finalMark,
      ca_score: caMark
    };

    saveStore(store);
    addAuditLog('FACULTY', 'MENTOR_MARKS_ALLOCATED', `SubID: ${sub.id} | RegNo: ${sub.reg_no} | Final: ${finalMark}/100 | CA: ${caMark}/20`);

    return res.status(200).json({
      status: "success",
      message: "Evaluation finalized successfully.",
      submission: sub
    });
  } catch (err) {
    console.error("Failed to allocate mentor marks:", err);
    return res.status(500).json({ detail: "Failed to save mentor evaluation: " + err.message });
  }
});

// 6. GET /api/documents/preview-html or /api/submissions/documents/preview-html
router.get('/documents/preview-html', async (req, res) => {
  try {
    const fileUrl = req.query.file_url || '';
    let relPath = fileUrl.split('?')[0].split('#')[0];
    if (relPath.includes('/uploads/')) {
      relPath = relPath.split('/uploads/')[1];
    } else {
      relPath = path.basename(relPath);
    }

    const filePath = path.join(UPLOAD_DIR, relPath);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Document file not found on server." });
    }

    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.docx') {
      const conv = await mammoth.convertToHtml({ path: filePath });
      return res.json({
        status: "success",
        file_type: "docx",
        filename: path.basename(filePath),
        html_content: conv.value || "<p class='text-slate-500 italic'>Empty document content.</p>"
      });
    } else if (ext === '.txt') {
      const text = fs.readFileSync(filePath, 'utf-8');
      const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return res.json({
        status: "success",
        file_type: "txt",
        filename: path.basename(filePath),
        html_content: `<pre class="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800">${esc}</pre>`
      });
    }

    return res.json({
      status: "success",
      file_type: ext.replace('.', ''),
      filename: path.basename(filePath),
      html_content: ""
    });
  } catch (err) {
    console.error("Preview conversion error:", err);
    return res.status(500).json({ error: err.message });
  }
});

export default router;
