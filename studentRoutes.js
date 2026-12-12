import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'data_store.json');

const router = Router();

function loadStore() {
  if (!fs.existsSync(DATA_FILE)) {
    return { students: [], mentors: [], assignments: [], submissions: [], audit_logs: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (err) {
    console.error('Error reading data_store.json in studentRoutes:', err);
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

// 1. GET /api/students - Natural collation sorting by reg_no
router.get('/api/students', (req, res) => {
  const store = loadStore();
  const students = (store.students || []).slice().sort((a, b) => {
    const regA = String(a.reg_no || a.registerNumber || '');
    const regB = String(b.reg_no || b.registerNumber || '');
    return regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
  });
  res.json({ students });
});

// 2. POST /api/students - Onboard student with strict duplicate prevention
router.post('/api/students', (req, res) => {
  const { name, reg_no, dob, department, photo_url, added_by } = req.body || {};

  if (!name || !reg_no) {
    return res.status(400).json({ detail: 'Register Number and Student Name are required.' });
  }

  const cleanRegNo = String(reg_no).trim();
  const cleanName = String(name).trim();
  const store = loadStore();
  const students = store.students || [];

  // Case-insensitive duplicate check
  const duplicateExists = students.some(
    (s) => String(s.reg_no || s.registerNumber || '').trim().toLowerCase() === cleanRegNo.toLowerCase()
  );

  if (duplicateExists) {
    return res.status(409).json({ detail: 'Register Number already exists.' });
  }

  const newStudent = {
    reg_no: cleanRegNo,
    name: cleanName,
    dob: dob ? String(dob).trim() : '',
    department: department || 'Artificial Intelligence & Data Science',
    photo_url: photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    added_by: added_by || 'MENTOR',
    created_at: new Date().toISOString()
  };

  students.push(newStudent);
  store.students = students;
  saveStore(store);

  addAuditLog(newStudent.added_by, 'STUDENT_ONBOARDED', `Added ${cleanName} (${cleanRegNo})`);
  return res.status(201).json({ status: 'success', student: newStudent });
});

// 3. PUT /api/students/:regNo - Update student
router.put('/api/students/:regNo', (req, res) => {
  const { regNo } = req.params;
  const { name, dob, department, photo_url } = req.body || {};
  const store = loadStore();
  const students = store.students || [];

  const student = students.find(
    (s) => String(s.reg_no || s.registerNumber || '').trim().toLowerCase() === String(regNo).trim().toLowerCase()
  );

  if (!student) {
    return res.status(404).json({ detail: 'Student record not found.' });
  }

  if (name) student.name = String(name).trim();
  if (dob) student.dob = String(dob).trim();
  if (department) student.department = String(department).trim();
  if (photo_url) student.photo_url = photo_url;

  saveStore(store);
  addAuditLog('MENTOR/HOD', 'STUDENT_UPDATED', `Updated details for ${student.name} (${student.reg_no})`);
  return res.json({ status: 'success', student });
});

// 4. DELETE /api/students/:regNo - Remove individual student
router.delete('/api/students/:regNo', (req, res) => {
  const { regNo } = req.params;
  const store = loadStore();
  const initialLen = (store.students || []).length;
  store.students = (store.students || []).filter(
    (s) => String(s.reg_no || s.registerNumber || '').trim().toLowerCase() !== String(regNo).trim().toLowerCase()
  );

  if (store.students.length === initialLen) {
    return res.status(404).json({ detail: 'Student not found.' });
  }

  saveStore(store);
  addAuditLog('MENTOR/HOD', 'STUDENT_REMOVED', `Removed RegNo: ${regNo}`);
  return res.json({ status: 'success', message: 'Student record removed.' });
});

// 5. POST /api/students/bulk-delete - Bulk delete students
router.post('/api/students/bulk-delete', (req, res) => {
  const { reg_nos } = req.body || {};
  if (!Array.isArray(reg_nos)) {
    return res.status(400).json({ detail: 'reg_nos array is required.' });
  }

  const store = loadStore();
  const regSet = new Set(reg_nos.map((r) => String(r).trim().toLowerCase()));
  const initialLen = (store.students || []).length;
  store.students = (store.students || []).filter(
    (s) => !regSet.has(String(s.reg_no || s.registerNumber || '').trim().toLowerCase())
  );

  const removedCount = initialLen - store.students.length;
  saveStore(store);
  addAuditLog('MENTOR/HOD', 'STUDENTS_BULK_REMOVED', `Bulk removed ${removedCount} students.`);
  return res.json({ status: 'success', message: `Successfully removed ${removedCount} students.`, removed_count: removedCount });
});

export default router;
