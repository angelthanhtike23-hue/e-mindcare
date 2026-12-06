const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const pool = require('./db');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'emindcare-dev-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowedOrigins = new Set([
  ...CLIENT_ORIGINS,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'http://10.156.70.18:5000'
]);

function isPrivateHost(hostname) {
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
  if (hostname.endsWith('.ts.net')) return true;
  if (hostname.endsWith('.serveousercontent.com')) return true;
  if (hostname.endsWith('.serveo.net')) return true;
  if (hostname.endsWith('.onrender.com')) return true;
  if (hostname.endsWith('.railway.app')) return true;
  if (hostname.endsWith('.koyeb.app')) return true;
  if (hostname.endsWith('.fly.dev')) return true;
  if (process.env.RENDER_EXTERNAL_HOSTNAME && hostname === process.env.RENDER_EXTERNAL_HOSTNAME) {
    return true;
  }
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map(Number);
  if (!nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) return false;
  const [a, b] = nums;
  if (a === 127) return true;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  if (allowedOrigins.has(origin)) return callback(null, true);
  try {
    return callback(null, isPrivateHost(new URL(origin).hostname));
  } catch (err) {
    return callback(null, false);
  }
}

app.use(helmet({
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: {
    useDefaults: true,
    directives: { 'upgrade-insecure-requests': null }
  }
}));
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));

const io = new Server(server, {
  cors: { origin: corsOrigin, credentials: true }
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const sanitizeUser = (u) => ({
  id: u.id,
  full_name: u.full_name,
  email: u.email,
  role: u.role,
  status: u.status,
  phone: u.phone || '',
  avatar_color: u.avatar_color || '#5b7cfa',
  created_at: u.created_at
});

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));

async function audit(actorId, action, targetType, targetId, details) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details)
       VALUES (?, ?, ?, ?, ?)`,
      [actorId || null, action, targetType || null, targetId || null, details || null]
    );
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Authentication required.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const [rows] = await pool.query(
      'SELECT id, full_name, email, role, status, phone, avatar_color, created_at FROM users WHERE id = ?',
      [payload.id]
    );
    if (rows.length === 0) return res.status(401).json({ message: 'Account no longer exists.' });
    if (rows[0].status === 'suspended') {
      return res.status(403).json({ message: 'This account has been suspended.' });
    }
    req.user = rows[0];
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired or invalid. Please log in again.' });
  }
});

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to perform this action.' });
  }
  next();
};

const appointmentSelect = `
  SELECT a.*, 
    pu.full_name AS patient_name, pu.email AS patient_email, pu.avatar_color AS patient_color,
    pr.full_name AS professional_name, pr.email AS professional_email, pr.avatar_color AS professional_color,
    pp.specialty AS professional_specialty
  FROM appointments a
  JOIN users pu ON pu.id = a.patient_id
  JOIN users pr ON pr.id = a.professional_id
  LEFT JOIN professional_profiles pp ON pp.user_id = a.professional_id
`;

/* ------------------------------------------------------------------ */
/* Health                                                              */
/* ------------------------------------------------------------------ */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'eMindCare API', time: new Date().toISOString() });
});

/* ------------------------------------------------------------------ */
/* Authentication                                                      */
/* ------------------------------------------------------------------ */
app.post('/api/auth/register', asyncHandler(async (req, res) => {
  const { full_name, email, password, role, specialty, license_number } = req.body;
  if (!full_name || !email || !password) {
    return res.status(400).json({ message: 'Full name, email and password are required.' });
  }
  if (!isEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (String(password).length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long.' });
  }
  const accountRole = role === 'professional' ? 'professional' : 'patient';

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email.toLowerCase().trim()]);
  if (existing.length > 0) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }

  const hash = await bcrypt.hash(password, 10);
  const colors = ['#5b7cfa', '#12b886', '#f59f00', '#e64980', '#7c5cff', '#4c6ef5'];
  const color = colors[Math.floor(Math.random() * colors.length)];

  const [result] = await pool.query(
    `INSERT INTO users (full_name, email, password, role, avatar_color)
     VALUES (?, ?, ?, ?, ?)`,
    [full_name.trim(), email.toLowerCase().trim(), hash, accountRole, color]
  );

  if (accountRole === 'professional') {
    await pool.query(
      `INSERT INTO professional_profiles (user_id, specialty, license_number, bio, verification_status)
       VALUES (?, ?, ?, ?, 'pending')`,
      [
        result.insertId,
        specialty || 'Mental Health Professional',
        license_number || null,
        'Newly registered professional awaiting credential verification.'
      ]
    );
  }

  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
  const user = sanitizeUser(rows[0]);
  await audit(user.id, 'account.registered', 'user', user.id, `Registered as ${accountRole}`);

  res.status(201).json({
    message: 'Account created successfully.',
    token: signToken(user),
    user
  });
}));

app.post('/api/auth/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });

  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [String(email).toLowerCase().trim()]);
  if (rows.length === 0) return res.status(401).json({ message: 'Invalid email or password.' });

  const user = rows[0];
  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ message: 'Invalid email or password.' });
  if (user.status === 'suspended') {
    return res.status(403).json({ message: 'This account has been suspended. Please contact support.' });
  }

  await audit(user.id, 'account.login', 'user', user.id, 'Successful login');
  res.json({
    message: 'Login successful.',
    token: signToken(user),
    user: sanitizeUser(user)
  });
}));

app.get('/api/auth/me', authenticate, asyncHandler(async (req, res) => {
  const [profiles] = await pool.query(
    'SELECT * FROM professional_profiles WHERE user_id = ?',
    [req.user.id]
  );
  res.json({ user: sanitizeUser(req.user), professional_profile: profiles[0] || null });
}));

app.put('/api/auth/me', authenticate, asyncHandler(async (req, res) => {
  const { full_name, phone } = req.body;
  await pool.query(
    'UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone) WHERE id = ?',
    [full_name || null, phone || null, req.user.id]
  );
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({ message: 'Profile updated.', user: sanitizeUser(rows[0]) });
}));

/* ------------------------------------------------------------------ */
/* Professionals                                                       */
/* ------------------------------------------------------------------ */
const professionalSelect = `
  SELECT u.id, u.full_name, u.email, u.avatar_color, u.created_at,
    p.id AS profile_id, p.specialty, p.license_number, p.bio, p.years_experience,
    p.hourly_rate, p.languages, p.availability, p.verification_status, p.verified_at
  FROM users u
  JOIN professional_profiles p ON p.user_id = u.id
`;

app.get('/api/professionals', authenticate, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `${professionalSelect}
     WHERE u.role = 'professional' AND u.status = 'active' AND p.verification_status = 'verified'
     ORDER BY u.full_name ASC`
  );
  res.json(rows);
}));

app.get('/api/professionals/me/profile', authenticate, requireRole('professional'), asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${professionalSelect} WHERE u.id = ?`, [req.user.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Professional profile not found.' });
  res.json(rows[0]);
}));

app.put('/api/professionals/me/profile', authenticate, requireRole('professional'), asyncHandler(async (req, res) => {
  const { specialty, license_number, bio, years_experience, hourly_rate, languages, availability } = req.body;
  await pool.query(
    `UPDATE professional_profiles SET
      specialty = COALESCE(?, specialty),
      license_number = COALESCE(?, license_number),
      bio = COALESCE(?, bio),
      years_experience = COALESCE(?, years_experience),
      hourly_rate = COALESCE(?, hourly_rate),
      languages = COALESCE(?, languages),
      availability = COALESCE(?, availability)
     WHERE user_id = ?`,
    [
      specialty || null,
      license_number || null,
      bio || null,
      years_experience === '' || years_experience === undefined ? null : Number(years_experience),
      hourly_rate === '' || hourly_rate === undefined ? null : Number(hourly_rate),
      languages || null,
      availability || null,
      req.user.id
    ]
  );
  const [rows] = await pool.query(`${professionalSelect} WHERE u.id = ?`, [req.user.id]);
  res.json({ message: 'Professional profile updated.', profile: rows[0] });
}));

app.get('/api/professionals/:id', authenticate, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${professionalSelect} WHERE u.id = ?`, [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Professional not found.' });
  res.json(rows[0]);
}));

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */
app.post('/api/appointments', authenticate, requireRole('patient'), asyncHandler(async (req, res) => {
  const { professional_id, appointment_date, appointment_time, notes } = req.body;
  if (!professional_id || !appointment_date || !appointment_time) {
    return res.status(400).json({ message: 'Professional, date and time are required.' });
  }

  const [proRows] = await pool.query(
    `SELECT u.id, p.verification_status FROM users u
     JOIN professional_profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.role = 'professional' AND u.status = 'active'`,
    [professional_id]
  );
  if (proRows.length === 0) return res.status(404).json({ message: 'Professional not found.' });
  if (proRows[0].verification_status !== 'verified') {
    return res.status(400).json({ message: 'This professional has not been verified yet.' });
  }

  const [clash] = await pool.query(
    `SELECT id FROM appointments
     WHERE professional_id = ? AND appointment_date = ? AND appointment_time = ?
       AND status IN ('pending','approved')`,
    [professional_id, appointment_date, appointment_time]
  );
  if (clash.length > 0) {
    return res.status(409).json({ message: 'That time slot has already been requested. Please choose another.' });
  }

  const room = `emc-${crypto.randomUUID()}`;
  const [result] = await pool.query(
    `INSERT INTO appointments
      (patient_id, professional_id, appointment_date, appointment_time, notes, status, meeting_room)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    [req.user.id, professional_id, appointment_date, appointment_time, notes || null, room]
  );

  const [rows] = await pool.query(`${appointmentSelect} WHERE a.id = ?`, [result.insertId]);
  io.to(`user:${professional_id}`).emit('appointment:new', rows[0]);
  await audit(req.user.id, 'appointment.requested', 'appointment', result.insertId, 'New booking request');

  res.status(201).json({ message: 'Appointment requested successfully.', appointment: rows[0] });
}));

app.get('/api/appointments', authenticate, asyncHandler(async (req, res) => {
  let rows;
  if (req.user.role === 'patient') {
    [rows] = await pool.query(`${appointmentSelect} WHERE a.patient_id = ? ORDER BY a.appointment_date DESC, a.appointment_time DESC`, [req.user.id]);
  } else if (req.user.role === 'professional') {
    [rows] = await pool.query(`${appointmentSelect} WHERE a.professional_id = ? ORDER BY a.appointment_date DESC, a.appointment_time DESC`, [req.user.id]);
  } else {
    [rows] = await pool.query(`${appointmentSelect} ORDER BY a.created_at DESC LIMIT 200`);
  }
  res.json(rows);
}));

app.get('/api/appointments/:id', authenticate, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`${appointmentSelect} WHERE a.id = ?`, [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Appointment not found.' });
  const appt = rows[0];
  if (req.user.role !== 'admin' && ![appt.patient_id, appt.professional_id].includes(req.user.id)) {
    return res.status(403).json({ message: 'You cannot view this appointment.' });
  }
  res.json(appt);
}));

app.put('/api/appointments/:id/status', authenticate, asyncHandler(async (req, res) => {
  const { status, professional_note } = req.body;
  const allowed = ['approved', 'rejected', 'completed', 'cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ message: 'Invalid appointment status.' });

  const [rows] = await pool.query('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'Appointment not found.' });
  const appt = rows[0];

  if (req.user.role === 'patient') {
    if (appt.patient_id !== req.user.id) return res.status(403).json({ message: 'Not your appointment.' });
    if (status !== 'cancelled') return res.status(403).json({ message: 'Patients may only cancel appointments.' });
  } else if (req.user.role === 'professional') {
    if (appt.professional_id !== req.user.id) return res.status(403).json({ message: 'Not your appointment.' });
    if (!['approved', 'rejected', 'completed'].includes(status)) {
      return res.status(403).json({ message: 'Professionals may approve, reject or complete appointments.' });
    }
  }

  await pool.query(
    `UPDATE appointments SET status = ?, professional_note = COALESCE(?, professional_note) WHERE id = ?`,
    [status, professional_note || null, appt.id]
  );

  const notifyId = req.user.id === appt.patient_id ? appt.professional_id : appt.patient_id;
  const [updatedRows] = await pool.query(`${appointmentSelect} WHERE a.id = ?`, [appt.id]);
  io.to(`user:${notifyId}`).emit('appointment:updated', updatedRows[0]);
  await audit(req.user.id, `appointment.${status}`, 'appointment', appt.id, `Status set to ${status}`);

  res.json({ message: `Appointment ${status}.`, appointment: updatedRows[0] });
}));

/* ------------------------------------------------------------------ */
/* Messaging                                                           */
/* ------------------------------------------------------------------ */
app.get('/api/messages/threads', authenticate, asyncHandler(async (req, res) => {
  const [messages] = await pool.query(
    `SELECT m.*, s.full_name AS sender_name, s.avatar_color AS sender_color,
            r.full_name AS receiver_name, r.avatar_color AS receiver_color,
            s.role AS sender_role, r.role AS receiver_role
     FROM messages m
     JOIN users s ON s.id = m.sender_id
     JOIN users r ON r.id = m.receiver_id
     WHERE m.sender_id = ? OR m.receiver_id = ?
     ORDER BY m.created_at ASC`,
    [req.user.id, req.user.id]
  );

  const threads = new Map();
  for (const m of messages) {
    const otherId = m.sender_id === req.user.id ? m.receiver_id : m.sender_id;
    const otherName = m.sender_id === req.user.id ? m.receiver_name : m.sender_name;
    const otherColor = m.sender_id === req.user.id ? m.receiver_color : m.sender_color;
    const otherRole = m.sender_id === req.user.id ? m.receiver_role : m.sender_role;
    const unread = m.receiver_id === req.user.id && !m.read_at;

    if (!threads.has(otherId)) {
      threads.set(otherId, {
        user_id: otherId,
        name: otherName,
        avatar_color: otherColor,
        role: otherRole,
        last_message: m.body,
        last_at: m.created_at,
        unread: 0
      });
    }
    const t = threads.get(otherId);
    t.last_message = m.body;
    t.last_at = m.created_at;
    if (unread) t.unread += 1;
  }

  res.json(Array.from(threads.values()).sort((a, b) => new Date(b.last_at) - new Date(a.last_at)));
}));

app.get('/api/messages/with/:userId', authenticate, asyncHandler(async (req, res) => {
  const otherId = Number(req.params.userId);
  const [rows] = await pool.query(
    `SELECT m.*, s.full_name AS sender_name, s.avatar_color AS sender_color
     FROM messages m
     JOIN users s ON s.id = m.sender_id
     WHERE (m.sender_id = ? AND m.receiver_id = ?)
        OR (m.sender_id = ? AND m.receiver_id = ?)
     ORDER BY m.created_at ASC`,
    [req.user.id, otherId, otherId, req.user.id]
  );
  await pool.query(
    'UPDATE messages SET read_at = NOW() WHERE receiver_id = ? AND sender_id = ? AND read_at IS NULL',
    [req.user.id, otherId]
  );
  res.json(rows);
}));

app.post('/api/messages', authenticate, asyncHandler(async (req, res) => {
  const { receiver_id, body, appointment_id } = req.body;
  if (!receiver_id || !body || !String(body).trim()) {
    return res.status(400).json({ message: 'Recipient and message body are required.' });
  }
  const [recipient] = await pool.query('SELECT id, status FROM users WHERE id = ?', [receiver_id]);
  if (recipient.length === 0) return res.status(404).json({ message: 'Recipient not found.' });
  if (recipient[0].status === 'suspended') return res.status(400).json({ message: 'Recipient is unavailable.' });

  const [result] = await pool.query(
    `INSERT INTO messages (sender_id, receiver_id, appointment_id, body)
     VALUES (?, ?, ?, ?)`,
    [req.user.id, receiver_id, appointment_id || null, String(body).trim()]
  );
  const [rows] = await pool.query(
    `SELECT m.*, s.full_name AS sender_name, s.avatar_color AS sender_color, s.role AS sender_role
     FROM messages m JOIN users s ON s.id = m.sender_id WHERE m.id = ?`,
    [result.insertId]
  );

  io.to(`user:${receiver_id}`).emit('message:new', rows[0]);
  res.status(201).json(rows[0]);
}));

app.put('/api/messages/read/:userId', authenticate, asyncHandler(async (req, res) => {
  await pool.query(
    'UPDATE messages SET read_at = NOW() WHERE receiver_id = ? AND sender_id = ? AND read_at IS NULL',
    [req.user.id, req.params.userId]
  );
  res.json({ message: 'Messages marked as read.' });
}));

/* ------------------------------------------------------------------ */
/* Resources                                                           */
/* ------------------------------------------------------------------ */
app.get('/api/resources', asyncHandler(async (req, res) => {
  const { category, q } = req.query;
  let sql = `SELECT r.*, u.full_name AS author_name FROM resources r
             LEFT JOIN users u ON u.id = r.author_id WHERE r.published = 1`;
  const params = [];
  if (category && category !== 'All') {
    sql += ' AND r.category = ?';
    params.push(category);
  }
  if (q) {
    sql += ' AND (r.title LIKE ? OR r.summary LIKE ? OR r.content LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  sql += ' ORDER BY r.created_at DESC';
  const [rows] = await pool.query(sql, params);
  res.json(rows);
}));

app.get('/api/resources/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.*, u.full_name AS author_name FROM resources r
     LEFT JOIN users u ON u.id = r.author_id WHERE r.id = ?`,
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ message: 'Resource not found.' });
  res.json(rows[0]);
}));

app.post('/api/resources', authenticate, requireRole('admin', 'professional'), asyncHandler(async (req, res) => {
  const { title, category, summary, content, read_minutes, cover_color } = req.body;
  if (!title || !summary || !content) {
    return res.status(400).json({ message: 'Title, summary and content are required.' });
  }
  const [result] = await pool.query(
    `INSERT INTO resources (title, category, summary, content, read_minutes, cover_color, author_id, published)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [title, category || 'Wellbeing', summary, content, Number(read_minutes) || 5, cover_color || '#5b7cfa', req.user.id]
  );
  const [rows] = await pool.query('SELECT * FROM resources WHERE id = ?', [result.insertId]);
  await audit(req.user.id, 'resource.created', 'resource', result.insertId, title);
  res.status(201).json(rows[0]);
}));

app.put('/api/resources/:id', authenticate, requireRole('admin', 'professional'), asyncHandler(async (req, res) => {
  const { title, category, summary, content, read_minutes, published } = req.body;
  const [existing] = await pool.query('SELECT * FROM resources WHERE id = ?', [req.params.id]);
  if (existing.length === 0) return res.status(404).json({ message: 'Resource not found.' });

  await pool.query(
    `UPDATE resources SET
      title = COALESCE(?, title),
      category = COALESCE(?, category),
      summary = COALESCE(?, summary),
      content = COALESCE(?, content),
      read_minutes = COALESCE(?, read_minutes),
      published = COALESCE(?, published)
     WHERE id = ?`,
    [title || null, category || null, summary || null, content || null,
     read_minutes === undefined ? null : Number(read_minutes),
     published === undefined ? null : (published ? 1 : 0), req.params.id]
  );
  const [rows] = await pool.query('SELECT * FROM resources WHERE id = ?', [req.params.id]);
  await audit(req.user.id, 'resource.updated', 'resource', Number(req.params.id), title || existing[0].title);
  res.json({ message: 'Resource updated.', resource: rows[0] });
}));

app.delete('/api/resources/:id', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const [existing] = await pool.query('SELECT title FROM resources WHERE id = ?', [req.params.id]);
  if (existing.length === 0) return res.status(404).json({ message: 'Resource not found.' });
  await pool.query('DELETE FROM resources WHERE id = ?', [req.params.id]);
  await audit(req.user.id, 'resource.deleted', 'resource', Number(req.params.id), existing[0].title);
  res.json({ message: 'Resource deleted.' });
}));

/* ------------------------------------------------------------------ */
/* Assessments                                                         */
/* ------------------------------------------------------------------ */
app.post('/api/assessments', authenticate, requireRole('patient'), asyncHandler(async (req, res) => {
  const { condition_key, condition_label, score, severity, answers, recommendation } = req.body;
  if (!condition_key || !condition_label) {
    return res.status(400).json({ message: 'Assessment details are required.' });
  }
  const [result] = await pool.query(
    `INSERT INTO assessments (patient_id, condition_key, condition_label, score, severity, answers, recommendation)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user.id,
      condition_key,
      condition_label,
      Number(score) || 0,
      ['low', 'moderate', 'high'].includes(severity) ? severity : 'low',
      answers ? JSON.stringify(answers) : null,
      recommendation || null
    ]
  );
  const [rows] = await pool.query('SELECT * FROM assessments WHERE id = ?', [result.insertId]);
  res.status(201).json({ message: 'Assessment saved.', assessment: rows[0] });
}));

app.get('/api/assessments/mine', authenticate, asyncHandler(async (req, res) => {
  let rows;
  if (req.user.role === 'patient') {
    [rows] = await pool.query('SELECT * FROM assessments WHERE patient_id = ? ORDER BY created_at DESC', [req.user.id]);
  } else if (req.user.role === 'professional') {
    [rows] = await pool.query(
      `SELECT DISTINCT a.*, u.full_name AS patient_name
       FROM assessments a JOIN users u ON u.id = a.patient_id
       JOIN appointments ap ON ap.patient_id = a.patient_id AND ap.professional_id = ?
       ORDER BY a.created_at DESC`,
      [req.user.id]
    );
  } else {
    [rows] = await pool.query(
      `SELECT a.*, u.full_name AS patient_name FROM assessments a
       JOIN users u ON u.id = a.patient_id ORDER BY a.created_at DESC LIMIT 200`
    );
  }
  res.json(rows);
}));

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */
app.get('/api/admin/stats', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const [[patients]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE role = 'patient'");
  const [[professionals]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE role = 'professional'");
  const [[pending]] = await pool.query("SELECT COUNT(*) AS n FROM professional_profiles WHERE verification_status = 'pending'");
  const [[appointments]] = await pool.query('SELECT COUNT(*) AS n FROM appointments');
  const [[resources]] = await pool.query('SELECT COUNT(*) AS n FROM resources');
  const [[messages]] = await pool.query('SELECT COUNT(*) AS n FROM messages');
  res.json({
    patients: patients.n,
    professionals: professionals.n,
    pending_verifications: pending.n,
    appointments: appointments.n,
    resources: resources.n,
    messages: messages.n
  });
}));

app.get('/api/admin/professionals', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `${professionalSelect} ORDER BY
       FIELD(p.verification_status, 'pending', 'verified', 'rejected'), u.full_name`
  );
  res.json(rows);
}));

app.put('/api/admin/professionals/:id/verify', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['verified', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ message: 'Invalid verification status.' });
  }
  const [existing] = await pool.query('SELECT user_id FROM professional_profiles WHERE user_id = ?', [req.params.id]);
  if (existing.length === 0) return res.status(404).json({ message: 'Professional profile not found.' });

  await pool.query(
    `UPDATE professional_profiles SET verification_status = ?, verified_by = ?, verified_at = NOW()
     WHERE user_id = ?`,
    [status, req.user.id, req.params.id]
  );
  await audit(req.user.id, `professional.${status}`, 'user', Number(req.params.id), `Verification ${status}`);
  res.json({ message: `Professional marked as ${status}.` });
}));

app.get('/api/admin/users', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.status, u.avatar_color, u.created_at,
            p.verification_status
     FROM users u LEFT JOIN professional_profiles p ON p.user_id = u.id
     ORDER BY u.created_at DESC`
  );
  res.json(rows);
}));

app.put('/api/admin/users/:id/status', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ message: 'Invalid account status.' });
  }
  const [rows] = await pool.query('SELECT id, role FROM users WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ message: 'User not found.' });
  if (rows[0].role === 'admin') return res.status(400).json({ message: 'Administrator accounts cannot be suspended here.' });

  await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
  await audit(req.user.id, `user.${status}`, 'user', Number(req.params.id), `Account ${status}`);
  res.json({ message: `Account ${status}.` });
}));

/* ------------------------------------------------------------------ */
/* Socket.IO: notifications + WebRTC signalling                        */
/* ------------------------------------------------------------------ */
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    const payload = jwt.verify(token, JWT_SECRET);
    socket.user = payload;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

const onlineUsers = new Map();
const pendingPeerDepartures = new Map();

function userStillInRoom(channel, userId) {
  const peers = io.sockets.adapter.rooms.get(channel);
  if (!peers) return false;
  for (const sid of peers) {
    const peerSocket = io.sockets.sockets.get(sid);
    if (peerSocket && String(peerSocket.user?.id) === String(userId)) return true;
  }
  return false;
}

function schedulePeerLeft(channel, userId) {
  const key = `${channel}:${userId}`;
  const existing = pendingPeerDepartures.get(key);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingPeerDepartures.delete(key);
    if (!userStillInRoom(channel, userId)) {
      io.to(channel).emit('call:peer-left', { userId });
    }
  }, 8000);
  pendingPeerDepartures.set(key, timer);
}

function cancelPeerLeft(channel, userId) {
  const key = `${channel}:${userId}`;
  const timer = pendingPeerDepartures.get(key);
  if (timer) {
    clearTimeout(timer);
    pendingPeerDepartures.delete(key);
  }
}

io.on('connection', (socket) => {
  const userId = socket.user.id;
  socket.join(`user:${userId}`);
  onlineUsers.set(userId, (onlineUsers.get(userId) || 0) + 1);
  io.emit('presence:update', Array.from(onlineUsers.keys()));

  socket.on('call:join', async ({ room }) => {
    if (!room) return;
    const channel = `call:${room}`;
    cancelPeerLeft(channel, userId);
    socket.join(channel);
    const peers = io.sockets.adapter.rooms.get(channel);
    const others = peers ? peers.size - 1 : 0;
    if (others > 0) {
      socket.emit('call:peer-present', { count: others });
    }
    socket.to(channel).emit('call:user-joined', { userId });

    if (others === 0) {
      try {
        let appointment = null;
        const [byRoom] = await pool.query(
          'SELECT id, patient_id, professional_id FROM appointments WHERE meeting_room = ? LIMIT 1',
          [room]
        );
        appointment = byRoom[0] || null;
        if (!appointment) {
          const match = /^emc-appt-(\d+)$/.exec(room);
          if (match) {
            const [byId] = await pool.query(
              'SELECT id, patient_id, professional_id FROM appointments WHERE id = ? LIMIT 1',
              [match[1]]
            );
            appointment = byId[0] || null;
          }
        }
        if (appointment) {
          const otherId =
            Number(appointment.patient_id) === Number(userId)
              ? appointment.professional_id
              : appointment.patient_id;
          if (Number(otherId) !== Number(userId)) {
            const [rows] = await pool.query('SELECT full_name FROM users WHERE id = ?', [userId]);
            io.to(`user:${otherId}`).emit('call:incoming', {
              room,
              appointmentId: appointment.id,
              fromId: userId,
              fromName: rows[0]?.full_name || 'Someone'
            });
          }
        }
      } catch (err) {
        console.error('Incoming call notify failed:', err.message);
      }
    }
  });

  socket.on('call:offer', ({ room, sdp }) => {
    if (!room) return;
    socket.to(`call:${room}`).emit('call:offer', { sdp, from: userId });
  });

  socket.on('call:answer', ({ room, sdp }) => {
    if (!room) return;
    socket.to(`call:${room}`).emit('call:answer', { sdp, from: userId });
  });

  socket.on('call:ice', ({ room, candidate }) => {
    if (!room) return;
    socket.to(`call:${room}`).emit('call:ice', { candidate, from: userId });
  });

  socket.on('call:end', ({ room }) => {
    if (!room) return;
    const channel = `call:${room}`;
    cancelPeerLeft(channel, userId);
    socket.to(channel).emit('call:ended', { from: userId });
    socket.to(channel).emit('call:peer-left', { userId });
    socket.leave(channel);
  });

  socket.on('call:leave', ({ room }) => {
    if (!room) return;
    const channel = `call:${room}`;
    cancelPeerLeft(channel, userId);
    socket.to(channel).emit('call:peer-left', { userId });
    socket.leave(channel);
  });

  socket.on('disconnecting', () => {
    for (const channel of socket.rooms) {
      if (channel.startsWith('call:')) {
        schedulePeerLeft(channel, userId);
      }
    }
  });

  socket.on('disconnect', () => {
    const count = (onlineUsers.get(userId) || 1) - 1;
    if (count <= 0) onlineUsers.delete(userId);
    else onlineUsers.set(userId, count);
    io.emit('presence:update', Array.from(onlineUsers.keys()));
  });
});

/* ------------------------------------------------------------------ */
/* Static client (production build) + SPA fallback                     */
/* ------------------------------------------------------------------ */
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
const hasClientBuild = fs.existsSync(path.join(CLIENT_DIST, 'index.html'));

if (hasClientBuild) {
  app.use(express.static(CLIENT_DIST, {
    maxAge: '1h',
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    }
  }));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

/* ------------------------------------------------------------------ */
/* Fallback + error handling                                           */
/* ------------------------------------------------------------------ */
app.use((req, res) => res.status(404).json({ message: 'Endpoint not found.' }));

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ message: 'A record with that value already exists.' });
  }
  if (['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR'].includes(err.code)) {
    return res.status(503).json({ message: 'The database is unavailable. Please check the database settings.' });
  }
  res.status(500).json({ message: 'An unexpected server error occurred.' });
});

server.listen(PORT, () => {
  console.log(`eMindCare API running on http://localhost:${PORT}`);
});

module.exports = { app, server, io };
