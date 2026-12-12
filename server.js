import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import studentRoutes from './studentRoutes.js';
import submissionRoutes from './server/routes/submissionRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const DATA_FILE = path.join(__dirname, 'data_store.json');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const PHOTOS_DIR = path.join(UPLOAD_DIR, 'photos');

// Ensure directories exist
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true });

app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));

// Helper: Data Store Management
function loadStore() {
  if (!fs.existsSync(DATA_FILE)) {
    const initialStore = {
      students: [],
      mentors: [
        {
          id: 'mentor-7240',
          user_id: '7240',
          name: 'Prof. S. Mentor',
          password: process.env.EVALUX_DEFAULT_MENTOR_PASSWORD || "",
          department: 'Artificial Intelligence & Data Science',
          status: 'ACTIVE',
          created_by: 'HOD',
          created_at: new Date().toISOString()
        }
      ],
      assignments: [],
      submissions: [],
      audit_logs: [],
      gspread_config: {}
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initialStore, null, 2), 'utf-8');
    return initialStore;
  }
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    if (!data.mentors || data.mentors.length === 0) {
      data.mentors = [
        {
          id: 'mentor-7240',
          user_id: '7240',
          name: 'Prof. S. Mentor',
          password: process.env.EVALUX_DEFAULT_MENTOR_PASSWORD || "",
          department: 'Artificial Intelligence & Data Science',
          status: 'ACTIVE',
          created_by: 'HOD',
          created_at: new Date().toISOString()
        }
      ];
      saveStore(data);
    }
    return data;
  } catch (err) {
    console.error('Error reading data_store.json:', err);
    return { students: [], mentors: [], assignments: [], submissions: [], audit_logs: [] };
  }
}

function saveStore(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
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

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'photo') {
      cb(null, PHOTOS_DIR);
    } else {
      cb(null, UPLOAD_DIR);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `${Date.now()}_${Math.random().toString(36).substring(7)}${ext}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ storage });

// ==========================================
// AUTHENTICATION & HOD MENTOR PROVISIONING
// ==========================================

app.post('/api/auth/login', (req, res) => {
  const { user_id = '', password = '', role, role_claim } = req.body;
  const uid = user_id.trim();
  const pwd = password.trim();
  const roleRequested = (role || role_claim || '').toUpperCase().trim();

  const store = loadStore();

  // 1. Strict Student Verification
  if (roleRequested === 'STUDENT') {
    const cleanPwd = pwd.replace(/[-/]/g, '').trim();
    const matchedStudent = store.students.find(s => {
      const reg = String(s.reg_no || s.registerNumber || '').trim();
      return reg.toLowerCase() === uid.toLowerCase();
    });

    if (!matchedStudent) {
      addAuditLog('UNAUTHORIZED', 'STUDENT_LOGIN_FAILED', `Unregistered RegNo: ${uid}`);
      return res.status(401).json({ detail: 'Invalid student credentials. Register number not found.' });
    }

    const sDob = (matchedStudent.dob || '').replace(/[-/]/g, '').trim();
    if (sDob !== cleanPwd) {
      addAuditLog('UNAUTHORIZED', 'STUDENT_LOGIN_FAILED', `Invalid Password for RegNo: ${uid}`);
      return res.status(401).json({ detail: 'Invalid student credentials. Please check your password.' });
    }

    const user = {
      user_id: matchedStudent.reg_no,
      reg_no: matchedStudent.reg_no,
      name: matchedStudent.name,
      role: 'STUDENT',
      department: matchedStudent.department || 'Artificial Intelligence & Data Science',
      photo_url: matchedStudent.photo_url || '',
      dob: matchedStudent.dob
    };
    addAuditLog(matchedStudent.name, 'STUDENT_LOGIN', `RegNo: ${matchedStudent.reg_no}`);
    return res.json({ status: 'success', user, token: `student-token-${matchedStudent.reg_no}` });
  }

  // 2. Strict Mentor Verification
  if (roleRequested === 'MENTOR') {
    const matchedMentor = store.mentors.find(m => m.user_id.toLowerCase() === uid.toLowerCase());
    if (!matchedMentor) {
      addAuditLog('UNAUTHORIZED', 'MENTOR_LOGIN_BLOCKED', `Unregistered Staff ID: ${uid}`);
      return res.status(401).json({
        detail: 'Access Denied: Unregistered Mentor. Your staff credentials must be provisioned and whitelisted by the HOD.'
      });
    }
    if (matchedMentor.status !== 'ACTIVE') {
      addAuditLog('UNAUTHORIZED', 'MENTOR_LOGIN_SUSPENDED', `Suspended Staff ID: ${uid}`);
      return res.status(401).json({
        detail: 'Access Denied: Mentor account has been suspended or revoked by the HOD.'
      });
    }
    if (matchedMentor.password !== pwd) {
      addAuditLog('UNAUTHORIZED', 'MENTOR_LOGIN_FAILED', `Invalid Password for Staff ID: ${uid}`);
      return res.status(401).json({ detail: 'Invalid credentials for Mentor portal. Please check your password.' });
    }
    const user = {
      user_id: matchedMentor.user_id,
      role: 'MENTOR',
      name: matchedMentor.name,
      department: matchedMentor.department || 'Artificial Intelligence & Data Science'
    };
    addAuditLog(user.name, 'LOGIN_SUCCESS', 'Role: MENTOR');
    return res.json({ status: 'success', user, token: `mentor-token-${matchedMentor.user_id}` });
  }

  // 3. Strict Admin Verification
  if (roleRequested === 'ADMIN') {
    if (pwd === process.env.EVALUX_ADMIN_PASSWORD && uid === '7240') {
      const user = {
        user_id: '7240',
        role: 'ADMIN',
        name: 'System Administrator',
        department: 'Global System Administration'
      };
      addAuditLog(user.name, 'LOGIN_SUCCESS', 'Role: ADMIN');
      return res.json({ status: 'success', user, token: 'admin-token-7240' });
    }
    return res.status(401).json({ detail: 'Invalid credentials for Admin portal.' });
  }

  // 4. Strict HOD Verification
  if (roleRequested === 'HOD') {
    if (pwd === process.env.EVALUX_HOD_PASSWORD && uid === '7240') {
      const user = {
        user_id: '7240',
        role: 'HOD',
        name: 'Dr.Mohammed Noordeen - Head of Department',
        department: 'Artificial Intelligence & Data Science'
      };
      addAuditLog(user.name, 'LOGIN_SUCCESS', 'Role: HOD');
      return res.json({ status: 'success', user, token: 'hod-token-7240' });
    }
    return res.status(401).json({ detail: 'Invalid credentials for HOD portal.' });
  }

  // 5. Legacy Fallback
  if (pwd === process.env.EVALUX_LEGACY_ADMIN_PASSWORD && uid === '7240') {
    const user = { user_id: '7240', role: 'ADMIN', name: 'System Administrator', department: 'Global System Administration' };
    addAuditLog(user.name, 'LOGIN_SUCCESS', 'Role: ADMIN');
    return res.json({ status: 'success', user, token: 'admin-token-7240' });
  }
  if (pwd === process.env.EVALUX_LEGACY_HOD_PASSWORD && uid === '7240') {
    const user = { user_id: '7240', role: 'HOD', name: 'Dr.Mohammed Noordeen - Head of Department', department: 'Artificial Intelligence & Data Science' };
    addAuditLog(user.name, 'LOGIN_SUCCESS', 'Role: HOD');
    return res.json({ status: 'success', user, token: 'hod-token-7240' });
  }

  const matchedMentor = store.mentors.find(m => m.user_id.toLowerCase() === uid.toLowerCase());
  if (matchedMentor && matchedMentor.password === pwd && matchedMentor.status === 'ACTIVE') {
    const user = { user_id: matchedMentor.user_id, role: 'MENTOR', name: matchedMentor.name, department: matchedMentor.department || 'Artificial Intelligence & Data Science' };
    addAuditLog(user.name, 'LOGIN_SUCCESS', 'Role: MENTOR');
    return res.json({ status: 'success', user, token: `mentor-token-${matchedMentor.user_id}` });
  }

  const cleanPwd = pwd.replace(/[-/]/g, '').trim();
  const matchedStudent = store.students.find(s => {
    const sDob = (s.dob || '').replace(/[-/]/g, '').trim();
    return s.reg_no.trim().toLowerCase() === uid.toLowerCase() && sDob === cleanPwd;
  });
  if (matchedStudent) {
    const user = {
      user_id: matchedStudent.reg_no,
      reg_no: matchedStudent.reg_no,
      name: matchedStudent.name,
      role: 'STUDENT',
      department: matchedStudent.department || 'Artificial Intelligence & Data Science',
      photo_url: matchedStudent.photo_url || '',
      dob: matchedStudent.dob
    };
    addAuditLog(matchedStudent.name, 'STUDENT_LOGIN', `RegNo: ${matchedStudent.reg_no}`);
    return res.json({ status: 'success', user, token: `student-token-${matchedStudent.reg_no}` });
  }

  return res.status(401).json({ detail: 'Invalid credentials. Please check your ID and password.' });
});

// ==========================================
// HOD MENTOR PROVISIONING & WHITELIST MANAGEMENT
// ==========================================

// 1. Get All Whitelisted Mentors
app.get('/api/hod/mentors', (req, res) => {
  const store = loadStore();
  return res.json({ mentors: store.mentors || [] });
});

// 2. Provision / Whitelist New Mentor
app.post('/api/hod/mentors', (req, res) => {
  const { user_id, name, department, password } = req.body;

  if (!user_id || !name || !password) {
    return res.status(400).json({ detail: 'Staff ID, Name, and Passcode are required.' });
  }

  const store = loadStore();
  if (!store.mentors) store.mentors = [];

  const existing = store.mentors.find(m => m.user_id.toLowerCase() === user_id.trim().toLowerCase());
  if (existing) {
    return res.status(400).json({ detail: `Mentor with Staff ID '${user_id}' already exists.` });
  }

  const newMentor = {
    id: `mentor-${Date.now()}`,
    user_id: user_id.trim(),
    name: name.trim(),
    department: department ? department.trim() : 'Artificial Intelligence & Data Science',
    password: password.trim(),
    status: 'ACTIVE',
    created_by: 'HOD',
    created_at: new Date().toLocaleString()
  };

  store.mentors.push(newMentor);
  saveStore(store);

  addAuditLog('HOD', 'PROVISION_MENTOR', `Whitelisted Mentor: ${newMentor.name} (ID: ${newMentor.user_id})`);
  return res.json({ status: 'success', mentor: newMentor });
});

// 3. Toggle Mentor Whitelist Status (Active / Suspended)
app.put('/api/hod/mentors/:mentorId/toggle-status', (req, res) => {
  const { mentorId } = req.params;
  const store = loadStore();
  const mentor = (store.mentors || []).find(m => m.id === mentorId || m.user_id === mentorId);

  if (!mentor) {
    return res.status(404).json({ detail: 'Mentor record not found.' });
  }

  mentor.status = mentor.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
  saveStore(store);

  addAuditLog('HOD', 'TOGGLE_MENTOR_STATUS', `Status changed to ${mentor.status} for ${mentor.name}`);
  return res.json({ status: 'success', mentor });
});

// 4. Delete / Revoke Mentor Access
app.delete('/api/hod/mentors/:mentorId', (req, res) => {
  const { mentorId } = req.params;
  const store = loadStore();
  const index = (store.mentors || []).findIndex(m => m.id === mentorId || m.user_id === mentorId);

  if (index === -1) {
    return res.status(404).json({ detail: 'Mentor record not found.' });
  }

  const removed = store.mentors.splice(index, 1)[0];
  saveStore(store);

  addAuditLog('HOD', 'REVOKE_MENTOR', `Revoked access for ${removed.name} (ID: ${removed.user_id})`);
  return res.json({ status: 'success', message: 'Mentor access revoked successfully.' });
});

// ==========================================
// STUDENT & SUBMISSION MANAGEMENT ROUTES
// ==========================================
app.use(studentRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api', submissionRoutes);

// ==========================================
// CORE DATA PASS-THROUGH ENDPOINTS
// ==========================================

app.get('/api/assignments', (req, res) => {
  const store = loadStore();
  res.json({ assignments: store.assignments || [] });
});

app.get('/api/submissions', (req, res) => {
  const store = loadStore();
  res.json({ submissions: store.submissions || [] });
});

app.delete('/api/submissions/:id', (req, res) => {
  const store = loadStore();
  const { id } = req.params;
  const initialLen = (store.submissions || []).length;
  store.submissions = (store.submissions || []).filter(s => s.id !== id);
  if (store.submissions.length === initialLen) {
    return res.status(404).json({ detail: 'Submission not found.' });
  }
  saveStore(store);
  addAuditLog('MENTOR/HOD', 'SUBMISSION_DELETED', `Deleted Submission ID: ${id}`);
  return res.json({ status: 'success', message: 'Submission deleted successfully.' });
});

app.post('/api/submissions/bulk-delete', (req, res) => {
  const store = loadStore();
  const { submission_ids } = req.body || {};
  if (!Array.isArray(submission_ids)) {
    return res.status(400).json({ detail: 'submission_ids array is required.' });
  }
  const idSet = new Set(submission_ids.map(String));
  const initialLen = (store.submissions || []).length;
  store.submissions = (store.submissions || []).filter(s => !idSet.has(String(s.id)));
  const removedCount = initialLen - store.submissions.length;
  saveStore(store);
  addAuditLog('MENTOR/HOD', 'SUBMISSIONS_BULK_DELETED', `Bulk removed ${removedCount} submissions.`);
  return res.json({ status: 'success', message: `Successfully removed ${removedCount} submissions.`, removed_count: removedCount });
});

app.get('/api/audit-logs', (req, res) => {
  const store = loadStore();
  res.json({ audit_logs: store.audit_logs || [] });
});

app.post('/api/evaluations/mentor-mark', (req, res) => {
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

app.listen(PORT, () => {
  console.log(`[Evalux Node.js Backend] Express Server running on port ${PORT}`);
});

export default app;
