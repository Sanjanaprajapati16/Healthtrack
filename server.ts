import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  db,
  evaluateRecordAlerts,
  getCaregiversForUser,
  getDashboardData,
  getEmergencyInfoForUser,
  getUserProfile,
  hashPassword,
  insertSampleRecordsForUser,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/db.ts';
import {
  cleanString,
  parseOptionalNumber,
  validateEmail,
  validateHealthRecordInput,
} from './server/validation.ts';
import type { HealthRecord } from './src/types.ts';

interface AuthedRequest extends Request {
  userId?: number;
  authViaCookie?: boolean;
}

const app = express();
// Render provides the port through process.env.PORT. Fall back to 3000 for local development.
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

// ---------------- CORS ----------------
// Exact origins allowed to call this API from a browser. Never "*" because cookies are used.
// FRONTEND_URL can hold one URL or several separated by commas.
function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '');
}
const allowedOrigins = new Set<string>(
  [
    'https://zesty-yeot-24995a.netlify.app',
    'http://localhost:3000',
    'http://localhost:5173',
    ...(process.env.FRONTEND_URL ?? '').split(','),
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

const corsOptions: cors.CorsOptions = {
  origin(origin, callback) {
    // Requests without an Origin header (curl, health checks, same-origin) are not browser CORS calls.
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  maxAge: 86400,
  optionsSuccessStatus: 204,
};

// Must run before every route so preflight (OPTIONS) requests are answered first.
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: '2mb' }));

// Health check for Render and for quick manual testing.
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (process.env.APP_URL?.startsWith('https://') ?? false);

  const attrs = [
    `healthtrack_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    attrs.push('Secure');
    attrs.push('Partitioned');
  }
  if (rememberMe) {
    attrs.push(`Max-Age=${30 * 24 * 60 * 60}`);
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (process.env.APP_URL?.startsWith('https://') ?? false);
  const attrs = [
    'healthtrack_session=',
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    attrs.push('Secure');
    attrs.push('Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.healthtrack_session) {
      token = cookies.healthtrack_session;
      viaCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // CSRF defense for cookie-authenticated mutating requests
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const requestedWith = req.headers['x-requested-with'];
    if (requestedWith !== 'HealthTrack') {
      res.status(403).json({ error: 'Missing required CSRF verification header.' });
      return;
    }
  }

  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }

  const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(userId) as
    | { id: number }
    | undefined;
  if (!userExists) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }

  req.userId = userId;
  req.authViaCookie = viaCookie;
  next();
}

// ---------------- AUTH ROUTES ----------------

app.post('/api/auth/register', (req, res) => {
  const fullName = cleanString(req.body?.fullName, 120);
  const email = validateEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!email) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare('INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)')
    .run(fullName, email, passwordHash);
  const userId = Number(result.lastInsertRowid);

  db.prepare('INSERT INTO user_profiles (user_id) VALUES (?)').run(userId);
  db.prepare('INSERT INTO emergency_info (user_id, full_name) VALUES (?, ?)').run(
    userId,
    fullName
  );

  const token = signSessionToken(userId, false);
  setSessionCookie(req, res, token, false);

  const profile = getUserProfile(userId);
  res.status(201).json({ token, profile });
});

app.post('/api/auth/login', (req, res) => {
  const email = validateEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rememberMe = Boolean(req.body?.rememberMe);

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE email = ?')
    .get(email) as { id: number; password_hash: string } | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(user.id, rememberMe);
  setSessionCookie(req, res, token, rememberMe);
  const profile = getUserProfile(user.id);
  res.json({ token, profile });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const profile = getUserProfile(req.userId!);
  if (!profile) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }
  res.json({ profile });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const email = validateEmail(req.body?.email);
  if (!email) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  // Always return neutral response to prevent account enumeration
  res.json({
    message:
      'If an account matches that email address, password reset guidance has been queued. For immediate access in this preview workspace, sign in with your password or use the Demo Patient Account.',
  });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Current password and new password are required.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }

  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.userId!) as { id: number; password_hash: string } | undefined;
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  const updatedHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(updatedHash, req.userId!);
  res.json({ message: 'Password updated successfully.' });
});

// ---------------- DASHBOARD ----------------

app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const data = getDashboardData(req.userId!);
  res.json(data);
});

// ---------------- HEALTH RECORDS ----------------

app.get('/api/records', requireAuth, (req: AuthedRequest, res) => {
  const search = cleanString(req.query.search, 100)?.toLowerCase() ?? '';
  const type = cleanString(req.query.type, 40) ?? 'all';
  const startDate = cleanString(req.query.startDate, 20);
  const endDate = cleanString(req.query.endDate, 20);
  const sort = req.query.sort === 'oldest' ? 'ASC' : 'DESC';

  let sql = `SELECT * FROM health_records WHERE user_id = ?`;
  const params: (string | number)[] = [req.userId!];

  if (startDate) {
    sql += ` AND measured_date >= ?`;
    params.push(startDate);
  }
  if (endDate) {
    sql += ` AND measured_date <= ?`;
    params.push(endDate);
  }
  if (type === 'heart_rate') sql += ` AND heart_rate IS NOT NULL`;
  else if (type === 'blood_pressure')
    sql += ` AND systolic_bp IS NOT NULL AND diastolic_bp IS NOT NULL`;
  else if (type === 'blood_sugar') sql += ` AND blood_sugar IS NOT NULL`;
  else if (type === 'body_temp') sql += ` AND body_temp IS NOT NULL`;
  else if (type === 'weight') sql += ` AND weight_kg IS NOT NULL`;

  sql += ` ORDER BY measured_date ${sort}, measured_time ${sort}, id ${sort}`;

  let rows = db.prepare(sql).all(...params) as unknown as HealthRecord[];

  if (search) {
    rows = rows.filter((r) => {
      const hay = [
        String(r.id),
        r.measured_date,
        r.measured_time,
        r.notes ?? '',
        r.heart_rate !== null ? `${r.heart_rate} bpm heart rate` : '',
        r.systolic_bp !== null ? `${r.systolic_bp}/${r.diastolic_bp} mmhg blood pressure` : '',
        r.blood_sugar !== null ? `${r.blood_sugar} mg/dl blood sugar` : '',
        r.body_temp !== null ? `${r.body_temp} c temperature` : '',
        r.weight_kg !== null ? `${r.weight_kg} kg weight` : '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(search);
    });
  }

  res.json({ records: rows });
});

app.get('/api/records/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }
  const record = db
    .prepare('SELECT * FROM health_records WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as unknown as HealthRecord | undefined;
  if (!record) {
    res.status(404).json({ error: 'Health record not found.' });
    return;
  }
  res.json({ record });
});

app.post('/api/records', requireAuth, (req: AuthedRequest, res) => {
  const validated = validateHealthRecordInput(req.body ?? {});
  if (!validated.ok || !validated.data) {
    res.status(400).json({ error: validated.error });
    return;
  }
  const d = validated.data;

  const result = db
    .prepare(
      `INSERT INTO health_records (
        user_id, heart_rate, systolic_bp, diastolic_bp, blood_sugar,
        body_temp, weight_kg, measured_date, measured_time, notes, is_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      req.userId!,
      d.heart_rate,
      d.systolic_bp,
      d.diastolic_bp,
      d.blood_sugar,
      d.body_temp,
      d.weight_kg,
      d.measured_date,
      d.measured_time,
      d.notes
    );

  const insertedId = Number(result.lastInsertRowid);
  const record = db
    .prepare('SELECT * FROM health_records WHERE id = ?')
    .get(insertedId) as unknown as HealthRecord;

  // Sync latest weight into profile if provided
  if (d.weight_kg !== null) {
    db.prepare(
      "UPDATE user_profiles SET weight_kg = ?, updated_at = datetime('now') WHERE user_id = ?"
    ).run(d.weight_kg, req.userId!);
  }

  evaluateRecordAlerts(req.userId!, record);
  const generatedAlerts = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? AND record_id = ?')
    .all(req.userId!, insertedId);

  res.status(201).json({ record, generatedAlerts });
});

app.put('/api/records/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM health_records WHERE id = ? AND user_id = ?')
    .get(id, req.userId!);
  if (!existing) {
    res.status(404).json({ error: 'Health record not found.' });
    return;
  }

  const validated = validateHealthRecordInput(req.body ?? {});
  if (!validated.ok || !validated.data) {
    res.status(400).json({ error: validated.error });
    return;
  }
  const d = validated.data;

  db.prepare(
    `UPDATE health_records
     SET heart_rate = ?, systolic_bp = ?, diastolic_bp = ?, blood_sugar = ?,
         body_temp = ?, weight_kg = ?, measured_date = ?, measured_time = ?,
         notes = ?, is_sample = 0, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(
    d.heart_rate,
    d.systolic_bp,
    d.diastolic_bp,
    d.blood_sugar,
    d.body_temp,
    d.weight_kg,
    d.measured_date,
    d.measured_time,
    d.notes,
    id,
    req.userId!
  );

  const updated = db
    .prepare('SELECT * FROM health_records WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as unknown as HealthRecord;

  evaluateRecordAlerts(req.userId!, updated);
  res.json({ record: updated });
});

app.delete('/api/records/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }

  const result = db
    .prepare('DELETE FROM health_records WHERE id = ? AND user_id = ?')
    .run(id, req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Health record not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/records/load-sample', requireAuth, (req: AuthedRequest, res) => {
  const existingSample = db
    .prepare('SELECT COUNT(*) as cnt FROM health_records WHERE user_id = ? AND is_sample = 1')
    .get(req.userId!) as { cnt: number };
  if (existingSample.cnt > 0) {
    res.json({ created: 0, message: 'Sample demonstration data is already loaded.' });
    return;
  }
  const created = insertSampleRecordsForUser(req.userId!);
  res.status(201).json({
    created,
    message: `Loaded ${created} sample demonstration records.`,
  });
});

app.delete('/api/records/clear-sample', requireAuth, (req: AuthedRequest, res) => {
  const result = db
    .prepare('DELETE FROM health_records WHERE user_id = ? AND is_sample = 1')
    .run(req.userId!);
  res.json({ removed: result.changes });
});

// ---------------- NOTIFICATIONS / SMART ALERTS ----------------

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const notifications = db
    .prepare(
      `SELECT * FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(req.userId!);
  const unreadRow = db
    .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.userId!) as { cnt: number };

  res.json({ notifications, unreadCount: unreadRow.cnt });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  const result = db
    .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(id, req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/notifications/mark-all-read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.userId!);
  res.json({ ok: true });
});

app.delete('/api/notifications/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  db.prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?').run(id, req.userId!);
  res.json({ ok: true });
});

app.delete('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM notifications WHERE user_id = ?').run(req.userId!);
  res.json({ ok: true });
});

// ---------------- USER PROFILE & SETTINGS ----------------

app.get('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const profile = getUserProfile(req.userId!);
  if (!profile) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }
  res.json({ profile });
});

app.put('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const current = getUserProfile(req.userId!);
  if (!current) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }

  const fullName =
    req.body?.full_name !== undefined ? cleanString(req.body.full_name, 120) : current.full_name;
  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }

  const ageCheck = parseOptionalNumber(
    req.body?.age !== undefined ? req.body.age : current.age,
    'Age',
    1,
    130
  );
  if (!ageCheck.ok) {
    res.status(400).json({ error: ageCheck.error });
    return;
  }

  const heightCheck = parseOptionalNumber(
    req.body?.height_cm !== undefined ? req.body.height_cm : current.height_cm,
    'Height (cm)',
    40,
    260
  );
  if (!heightCheck.ok) {
    res.status(400).json({ error: heightCheck.error });
    return;
  }

  const weightCheck = parseOptionalNumber(
    req.body?.weight_kg !== undefined ? req.body.weight_kg : current.weight_kg,
    'Weight (kg)',
    2,
    400
  );
  if (!weightCheck.ok) {
    res.status(400).json({ error: weightCheck.error });
    return;
  }

  // Validate avatar_url safely: allow relative /src/assets/images/ or data:image/(png|jpeg|webp);base64
  let avatarUrl = current.avatar_url;
  if (req.body?.avatar_url !== undefined) {
    if (req.body.avatar_url === null || req.body.avatar_url === '') {
      avatarUrl = null;
    } else if (typeof req.body.avatar_url === 'string') {
      const candidate = req.body.avatar_url.trim();
      const isAllowedDataImage = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
        candidate
      );
      const isAllowedAsset = candidate.startsWith('/src/assets/images/');
      if (!isAllowedDataImage && !isAllowedAsset) {
        res.status(400).json({ error: 'Invalid profile picture format.' });
        return;
      }
      avatarUrl = candidate;
    }
  }

  // Reference thresholds validation
  const hrMin = Number(req.body?.hr_min ?? current.hr_min);
  const hrMax = Number(req.body?.hr_max ?? current.hr_max);
  const sysMin = Number(req.body?.sys_min ?? current.sys_min);
  const sysMax = Number(req.body?.sys_max ?? current.sys_max);
  const diaMin = Number(req.body?.dia_min ?? current.dia_min);
  const diaMax = Number(req.body?.dia_max ?? current.dia_max);
  const sugarMin = Number(req.body?.sugar_min ?? current.sugar_min);
  const sugarMax = Number(req.body?.sugar_max ?? current.sugar_max);
  const tempMin = Number(req.body?.temp_min ?? current.temp_min);
  const tempMax = Number(req.body?.temp_max ?? current.temp_max);

  if (
    !Number.isFinite(hrMin) ||
    !Number.isFinite(hrMax) ||
    hrMin <= 0 ||
    hrMin >= hrMax ||
    !Number.isFinite(sysMin) ||
    !Number.isFinite(sysMax) ||
    sysMin <= 0 ||
    sysMin >= sysMax ||
    !Number.isFinite(diaMin) ||
    !Number.isFinite(diaMax) ||
    diaMin <= 0 ||
    diaMin >= diaMax ||
    !Number.isFinite(sugarMin) ||
    !Number.isFinite(sugarMax) ||
    sugarMin <= 0 ||
    sugarMin >= sugarMax ||
    !Number.isFinite(tempMin) ||
    !Number.isFinite(tempMax) ||
    tempMin <= 25 ||
    tempMin >= tempMax
  ) {
    res.status(400).json({
      error: 'Reference range minimums must be positive and strictly lower than maximums.',
    });
    return;
  }

  db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName, req.userId!);

  db.prepare(
    `UPDATE user_profiles
     SET avatar_url = ?, age = ?, gender = ?, blood_group = ?,
         height_cm = ?, weight_kg = ?, phone = ?,
         notif_email = ?, notif_alerts = ?, notif_summary = ?,
         hr_min = ?, hr_max = ?, sys_min = ?, sys_max = ?,
         dia_min = ?, dia_max = ?, sugar_min = ?, sugar_max = ?,
         temp_min = ?, temp_max = ?, updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    avatarUrl,
    ageCheck.value !== null ? Math.round(ageCheck.value) : null,
    req.body?.gender !== undefined ? cleanString(req.body.gender, 40) : current.gender,
    req.body?.blood_group !== undefined
      ? cleanString(req.body.blood_group, 10)
      : current.blood_group,
    heightCheck.value,
    weightCheck.value,
    req.body?.phone !== undefined ? cleanString(req.body.phone, 30) : current.phone,
    req.body?.notif_email !== undefined ? (req.body.notif_email ? 1 : 0) : current.notif_email,
    req.body?.notif_alerts !== undefined ? (req.body.notif_alerts ? 1 : 0) : current.notif_alerts,
    req.body?.notif_summary !== undefined
      ? (req.body.notif_summary ? 1 : 0)
      : current.notif_summary,
    Math.round(hrMin),
    Math.round(hrMax),
    Math.round(sysMin),
    Math.round(sysMax),
    Math.round(diaMin),
    Math.round(diaMax),
    Math.round(sugarMin),
    Math.round(sugarMax),
    Math.round(tempMin * 10) / 10,
    Math.round(tempMax * 10) / 10,
    req.userId!
  );

  const updatedProfile = getUserProfile(req.userId!);
  res.json({ profile: updatedProfile });
});

app.delete('/api/account', requireAuth, (req: AuthedRequest, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = db
    .prepare('SELECT id, email, password_hash FROM users WHERE id = ?')
    .get(req.userId!) as { id: number; email: string; password_hash: string } | undefined;

  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (user.email === 'riya.yadav@healthtrack.local') {
    res.status(403).json({ error: 'The shared demo account cannot be deleted.' });
    return;
  }
  if (!password || !verifyPassword(password, user.password_hash)) {
    res.status(400).json({ error: 'Please enter your current password to confirm account deletion.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(req.userId!);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// ---------------- EMERGENCY INFORMATION ----------------

app.get('/api/emergency', requireAuth, (req: AuthedRequest, res) => {
  const emergency = getEmergencyInfoForUser(req.userId!);
  res.json({ emergency });
});

app.put('/api/emergency', requireAuth, (req: AuthedRequest, res) => {
  const ageCheck = parseOptionalNumber(req.body?.age, 'Age', 1, 130);
  if (!ageCheck.ok) {
    res.status(400).json({ error: ageCheck.error });
    return;
  }

  getEmergencyInfoForUser(req.userId!);

  db.prepare(
    `UPDATE emergency_info
     SET full_name = ?, age = ?, blood_group = ?, medical_notes = ?,
         known_allergies = ?, current_medications = ?,
         contact_name = ?, contact_relationship = ?, contact_phone = ?,
         updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    cleanString(req.body?.full_name, 120),
    ageCheck.value !== null ? Math.round(ageCheck.value) : null,
    cleanString(req.body?.blood_group, 10),
    cleanString(req.body?.medical_notes, 1000),
    cleanString(req.body?.known_allergies, 500),
    cleanString(req.body?.current_medications, 500),
    cleanString(req.body?.contact_name, 120),
    cleanString(req.body?.contact_relationship, 60),
    cleanString(req.body?.contact_phone, 30),
    req.userId!
  );

  const emergency = getEmergencyInfoForUser(req.userId!);
  res.json({ emergency });
});

// ---------------- CAREGIVER SHARING ----------------

app.get('/api/caregivers', requireAuth, (req: AuthedRequest, res) => {
  const caregivers = getCaregiversForUser(req.userId!);
  res.json({ caregivers });
});

app.post('/api/caregivers', requireAuth, (req: AuthedRequest, res) => {
  const caregiverName = cleanString(req.body?.caregiver_name, 120);
  const caregiverEmail = validateEmail(req.body?.caregiver_email);
  const relationship = cleanString(req.body?.relationship, 60);
  const consentConfirmed = Boolean(req.body?.consent_confirmed);

  if (!caregiverName || caregiverName.length < 2) {
    res.status(400).json({ error: 'Caregiver name is required.' });
    return;
  }
  if (!caregiverEmail) {
    res.status(400).json({ error: 'Please provide a valid caregiver email address.' });
    return;
  }
  if (!consentConfirmed) {
    res.status(400).json({
      error: 'Explicit user consent is required before enabling caregiver data sharing.',
    });
    return;
  }

  const shareVitals = req.body?.share_vitals ? 1 : 0;
  const shareTrends = req.body?.share_trends ? 1 : 0;
  const shareAlerts = req.body?.share_alerts ? 1 : 0;
  const shareEmergency = req.body?.share_emergency ? 1 : 0;

  if (!shareVitals && !shareTrends && !shareAlerts && !shareEmergency) {
    res.status(400).json({ error: 'Select at least one health summary category to share.' });
    return;
  }

  const resInsert = db
    .prepare(
      'INSERT INTO caregiver_details (user_id, caregiver_name, caregiver_email, relationship) VALUES (?, ?, ?, ?)'
    )
    .run(req.userId!, caregiverName, caregiverEmail, relationship);
  const caregiverId = Number(resInsert.lastInsertRowid);

  db.prepare(
    `INSERT INTO sharing_permissions (
      user_id, caregiver_id, share_vitals, share_trends, share_alerts, share_emergency,
      is_enabled, consent_confirmed
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
  ).run(req.userId!, caregiverId, shareVitals, shareTrends, shareAlerts, shareEmergency);

  const caregivers = getCaregiversForUser(req.userId!);
  res.status(201).json({ caregivers });
});

app.put('/api/caregivers/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid caregiver ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM caregiver_details WHERE id = ? AND user_id = ?')
    .get(id, req.userId!);
  if (!existing) {
    res.status(404).json({ error: 'Caregiver record not found.' });
    return;
  }

  const currentPerm = db
    .prepare('SELECT * FROM sharing_permissions WHERE caregiver_id = ? AND user_id = ?')
    .get(id, req.userId!) as {
    share_vitals: number;
    share_trends: number;
    share_alerts: number;
    share_emergency: number;
    is_enabled: number;
  };

  const isEnabled =
    req.body?.is_enabled !== undefined ? (req.body.is_enabled ? 1 : 0) : currentPerm.is_enabled;

  db.prepare(
    `UPDATE sharing_permissions
     SET share_vitals = ?, share_trends = ?, share_alerts = ?, share_emergency = ?,
         is_enabled = ?, revoked_at = CASE WHEN ? = 1 THEN NULL ELSE revoked_at END
     WHERE caregiver_id = ? AND user_id = ?`
  ).run(
    req.body?.share_vitals !== undefined
      ? req.body.share_vitals
        ? 1
        : 0
      : currentPerm.share_vitals,
    req.body?.share_trends !== undefined
      ? req.body.share_trends
        ? 1
        : 0
      : currentPerm.share_trends,
    req.body?.share_alerts !== undefined
      ? req.body.share_alerts
        ? 1
        : 0
      : currentPerm.share_alerts,
    req.body?.share_emergency !== undefined
      ? req.body.share_emergency
        ? 1
        : 0
      : currentPerm.share_emergency,
    isEnabled,
    isEnabled,
    id,
    req.userId!
  );

  const caregivers = getCaregiversForUser(req.userId!);
  res.json({ caregivers });
});

app.post('/api/caregivers/:id/revoke', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid caregiver ID.' });
    return;
  }

  const result = db
    .prepare(
      `UPDATE sharing_permissions
       SET is_enabled = 0, share_vitals = 0, share_trends = 0,
           share_alerts = 0, share_emergency = 0, revoked_at = datetime('now')
       WHERE caregiver_id = ? AND user_id = ?`
    )
    .run(id, req.userId!);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Caregiver permission not found.' });
    return;
  }
  const caregivers = getCaregiversForUser(req.userId!);
  res.json({ caregivers });
});

app.delete('/api/caregivers/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid caregiver ID.' });
    return;
  }
  const result = db
    .prepare('DELETE FROM caregiver_details WHERE id = ? AND user_id = ?')
    .run(id, req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Caregiver not found.' });
    return;
  }
  const caregivers = getCaregiversForUser(req.userId!);
  res.json({ caregivers });
});

// ---------------- START SERVER & VITE ----------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(path.join(distPath, 'index.html'))) {
      // Single-server mode: the backend also serves a built frontend.
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      // API-only mode (Render backend with the frontend on Netlify).
      app.get('/', (_req, res) => {
        res.json({ name: 'HealthTrack API', status: 'ok' });
      });
      app.use((_req, res) => {
        res.status(404).json({ error: 'Not found.' });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HealthTrack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
