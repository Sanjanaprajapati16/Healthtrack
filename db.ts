import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  CaregiverWithPermissions,
  DashboardData,
  EmergencyInfo,
  HealthAlert,
  HealthRecord,
  SeverityLevel,
  UserProfile,
} from '../src/types.ts';

// DATA_DIR lets a Render persistent disk (e.g. /var/data) hold the SQLite file.
const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'healthtrack.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// Initialize relational schema for all 7 tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    avatar_url TEXT,
    age INTEGER,
    gender TEXT,
    blood_group TEXT,
    height_cm REAL,
    weight_kg REAL,
    phone TEXT,
    notif_email INTEGER NOT NULL DEFAULT 1,
    notif_alerts INTEGER NOT NULL DEFAULT 1,
    notif_summary INTEGER NOT NULL DEFAULT 1,
    hr_min INTEGER NOT NULL DEFAULT 60,
    hr_max INTEGER NOT NULL DEFAULT 100,
    sys_min INTEGER NOT NULL DEFAULT 90,
    sys_max INTEGER NOT NULL DEFAULT 129,
    dia_min INTEGER NOT NULL DEFAULT 60,
    dia_max INTEGER NOT NULL DEFAULT 84,
    sugar_min INTEGER NOT NULL DEFAULT 70,
    sugar_max INTEGER NOT NULL DEFAULT 140,
    temp_min REAL NOT NULL DEFAULT 36.1,
    temp_max REAL NOT NULL DEFAULT 37.5,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS health_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    heart_rate REAL,
    systolic_bp REAL,
    diastolic_bp REAL,
    blood_sugar REAL,
    body_temp REAL,
    weight_kg REAL,
    measured_date TEXT NOT NULL,
    measured_time TEXT NOT NULL,
    notes TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_health_records_user_dt
    ON health_records(user_id, measured_date DESC, measured_time DESC, id DESC);

  CREATE TABLE IF NOT EXISTS emergency_info (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT,
    age INTEGER,
    blood_group TEXT,
    medical_notes TEXT,
    known_allergies TEXT,
    current_medications TEXT,
    contact_name TEXT,
    contact_relationship TEXT,
    contact_phone TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    record_id INTEGER REFERENCES health_records(id) ON DELETE CASCADE,
    metric_type TEXT NOT NULL,
    recorded_value TEXT NOT NULL,
    threshold_range TEXT NOT NULL,
    severity TEXT NOT NULL,
    message TEXT NOT NULL,
    measured_date TEXT NOT NULL,
    measured_time TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_notifications_user
    ON notifications(user_id, is_read, created_at DESC, id DESC);

  CREATE TABLE IF NOT EXISTS caregiver_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    caregiver_name TEXT NOT NULL,
    caregiver_email TEXT NOT NULL,
    relationship TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sharing_permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    caregiver_id INTEGER NOT NULL UNIQUE REFERENCES caregiver_details(id) ON DELETE CASCADE,
    share_vitals INTEGER NOT NULL DEFAULT 1,
    share_trends INTEGER NOT NULL DEFAULT 1,
    share_alerts INTEGER NOT NULL DEFAULT 1,
    share_emergency INTEGER NOT NULL DEFAULT 0,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    consent_confirmed INTEGER NOT NULL DEFAULT 1,
    consent_timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    revoked_at TEXT
  );
`);

// Session secret management: use env var or secure random runtime key
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function signSessionToken(userId: number, rememberMe: boolean): string {
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + ttlMs })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof parsed.uid !== 'number' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export function getUserProfile(userId: number): UserProfile | null {
  const row = db
    .prepare(
      `SELECT u.id as user_id, u.full_name, u.email, p.avatar_url, p.age, p.gender,
              p.blood_group, p.height_cm, p.weight_kg, p.phone,
              p.notif_email, p.notif_alerts, p.notif_summary,
              p.hr_min, p.hr_max, p.sys_min, p.sys_max, p.dia_min, p.dia_max,
              p.sugar_min, p.sugar_max, p.temp_min, p.temp_max, p.updated_at
       FROM users u
       JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as unknown as UserProfile | undefined;
  return row ?? null;
}

export function evaluateRecordAlerts(userId: number, record: HealthRecord): void {
  const profile = getUserProfile(userId);
  if (!profile) return;

  // Remove old alerts tied to this record before re-evaluating (supports clean edit)
  db.prepare('DELETE FROM notifications WHERE user_id = ? AND record_id = ?').run(userId, record.id);

  if (!profile.notif_alerts) return;

  const insertStmt = db.prepare(`
    INSERT INTO notifications (
      user_id, record_id, metric_type, recorded_value, threshold_range,
      severity, message, measured_date, measured_time, is_read
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  // 1. Heart Rate check
  if (record.heart_rate !== null) {
    const hr = record.heart_rate;
    if (hr < profile.hr_min || hr > profile.hr_max) {
      const farOut = hr < profile.hr_min - 15 || hr > profile.hr_max + 20;
      const severity: SeverityLevel = farOut ? 'Warning' : 'Attention Required';
      const direction = hr > profile.hr_max ? 'higher than' : 'lower than';
      insertStmt.run(
        userId,
        record.id,
        'Heart Rate',
        `${hr} BPM`,
        `${profile.hr_min}–${profile.hr_max} BPM`,
        severity,
        `Your heart rate (${hr} BPM) is ${direction} your normal range (${profile.hr_min}–${profile.hr_max} BPM). Please rest and talk to a doctor if it stays this way.`,
        record.measured_date,
        record.measured_time
      );
    }
  }

  // 2. Blood Pressure check
  if (record.systolic_bp !== null && record.diastolic_bp !== null) {
    const sys = record.systolic_bp;
    const dia = record.diastolic_bp;
    const sysOut = sys < profile.sys_min || sys > profile.sys_max;
    const diaOut = dia < profile.dia_min || dia > profile.dia_max;
    if (sysOut || diaOut) {
      const highSevere = sys >= 140 || dia >= 90 || sys < 80 || dia < 50;
      const severity: SeverityLevel = highSevere ? 'Warning' : 'Attention Required';
      insertStmt.run(
        userId,
        record.id,
        'Blood Pressure',
        `${sys}/${dia} mmHg`,
        `${profile.sys_min}–${profile.sys_max} / ${profile.dia_min}–${profile.dia_max} mmHg`,
        severity,
        `Your blood pressure (${sys}/${dia} mmHg) is outside your normal range. Please check again after resting and share it with a doctor.`,
        record.measured_date,
        record.measured_time
      );
    }
  }

  // 3. Blood Sugar check
  if (record.blood_sugar !== null) {
    const sugar = record.blood_sugar;
    if (sugar < profile.sugar_min || sugar > profile.sugar_max) {
      const farOut = sugar < 60 || sugar >= 180;
      const severity: SeverityLevel = farOut ? 'Warning' : 'Attention Required';
      const direction = sugar > profile.sugar_max ? 'higher than' : 'lower than';
      insertStmt.run(
        userId,
        record.id,
        'Blood Sugar',
        `${sugar} mg/dL`,
        `${profile.sugar_min}–${profile.sugar_max} mg/dL`,
        severity,
        `Your blood sugar (${sugar} mg/dL) is ${direction} your normal range (${profile.sugar_min}–${profile.sugar_max} mg/dL). Meals can change this number, so ask a doctor if needed.`,
        record.measured_date,
        record.measured_time
      );
    }
  }

  // 4. Body Temperature check
  if (record.body_temp !== null) {
    const temp = record.body_temp;
    if (temp < profile.temp_min || temp > profile.temp_max) {
      const farOut = temp < 35.0 || temp >= 38.3;
      const severity: SeverityLevel = farOut ? 'Warning' : 'Attention Required';
      const direction = temp > profile.temp_max ? 'higher than' : 'lower than';
      insertStmt.run(
        userId,
        record.id,
        'Body Temperature',
        `${temp} °C`,
        `${profile.temp_min}–${profile.temp_max} °C`,
        severity,
        `Your body temperature (${temp} °C) is ${direction} your normal range (${profile.temp_min}–${profile.temp_max} °C). Please check again later and see a doctor if you feel sick.`,
        record.measured_date,
        record.measured_time
      );
    }
  }
}

function getScalarMetricStatus(
  value: number | null,
  min: number,
  max: number,
  warningLowMargin: number,
  warningHighMargin: number
): SeverityLevel {
  if (value === null) return 'Normal';
  if (value < min - warningLowMargin || value > max + warningHighMargin) return 'Warning';
  if (value < min || value > max) return 'Attention Required';
  return 'Normal';
}

export function getDashboardData(userId: number): DashboardData {
  const profile = getUserProfile(userId);
  const records = db
    .prepare(
      `SELECT * FROM health_records
       WHERE user_id = ?
       ORDER BY measured_date DESC, measured_time DESC, id DESC`
    )
    .all(userId) as unknown as HealthRecord[];

  const extractMetric = (
    field: 'heart_rate' | 'blood_sugar' | 'body_temp' | 'weight_kg',
    min: number,
    max: number,
    warnLow: number,
    warnHigh: number,
    checkRange = true
  ) => {
    const matching = records.filter((r) => r[field] !== null);
    const latestRec = matching[0] ?? null;
    const prevRec = matching[1] ?? null;
    const latest = latestRec ? (latestRec[field] as number) : null;
    const previous = prevRec ? (prevRec[field] as number) : null;
    const delta =
      latest !== null && previous !== null ? Math.round((latest - previous) * 100) / 100 : null;
    const status: SeverityLevel =
      checkRange && latest !== null
        ? getScalarMetricStatus(latest, min, max, warnLow, warnHigh)
        : 'Normal';
    return {
      latest,
      previous,
      delta,
      measured_date: latestRec?.measured_date ?? null,
      measured_time: latestRec?.measured_time ?? null,
      status,
    };
  };

  const bpRecords = records.filter((r) => r.systolic_bp !== null && r.diastolic_bp !== null);
  const latestBp = bpRecords[0] ?? null;
  const prevBp = bpRecords[1] ?? null;
  let bpStatus: SeverityLevel = 'Normal';
  if (latestBp && profile) {
    const sys = latestBp.systolic_bp!;
    const dia = latestBp.diastolic_bp!;
    if (sys >= 140 || dia >= 90 || sys < 80 || dia < 50) bpStatus = 'Warning';
    else if (
      sys < profile.sys_min ||
      sys > profile.sys_max ||
      dia < profile.dia_min ||
      dia > profile.dia_max
    ) {
      bpStatus = 'Attention Required';
    }
  }

  const unreadRow = db
    .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(userId) as { cnt: number };

  const activeAlerts = db
    .prepare(
      `SELECT * FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 5`
    )
    .all(userId) as unknown as HealthAlert[];

  const sampleRecordsCount = records.filter((r) => r.is_sample === 1).length;

  return {
    heartRate: extractMetric(
      'heart_rate',
      profile?.hr_min ?? 60,
      profile?.hr_max ?? 100,
      15,
      20
    ),
    bloodPressure: {
      latest_systolic: latestBp?.systolic_bp ?? null,
      latest_diastolic: latestBp?.diastolic_bp ?? null,
      previous_systolic: prevBp?.systolic_bp ?? null,
      previous_diastolic: prevBp?.diastolic_bp ?? null,
      measured_date: latestBp?.measured_date ?? null,
      measured_time: latestBp?.measured_time ?? null,
      status: bpStatus,
    },
    bloodSugar: extractMetric(
      'blood_sugar',
      profile?.sugar_min ?? 70,
      profile?.sugar_max ?? 140,
      10,
      40
    ),
    bodyTemp: extractMetric(
      'body_temp',
      profile?.temp_min ?? 36.1,
      profile?.temp_max ?? 37.5,
      1.1,
      0.8
    ),
    weight: extractMetric('weight_kg', 0, 500, 0, 0, false),
    totalRecords: records.length,
    sampleRecordsCount,
    unreadAlertsCount: unreadRow.cnt,
    recentRecords: records.slice(0, 6),
    activeAlerts,
  };
}

export function insertSampleRecordsForUser(userId: number): number {
  const now = new Date();
  const sampleOffsets: Array<{
    daysAgo: number;
    time: string;
    hr: number;
    sys: number;
    dia: number;
    sugar: number;
    temp: number;
    weight: number;
    notes: string;
  }> = [
    { daysAgo: 28, time: '08:15', hr: 74, sys: 120, dia: 78, sugar: 96, temp: 36.6, weight: 69.2, notes: 'Sample baseline morning reading' },
    { daysAgo: 23, time: '08:30', hr: 76, sys: 122, dia: 80, sugar: 102, temp: 36.7, weight: 69.0, notes: 'Sample post-walk vitals check' },
    { daysAgo: 18, time: '09:00', hr: 72, sys: 118, dia: 76, sugar: 94, temp: 36.5, weight: 68.7, notes: 'Sample resting morning check' },
    { daysAgo: 14, time: '08:20', hr: 79, sys: 124, dia: 81, sugar: 108, temp: 36.8, weight: 68.5, notes: 'Sample mid-month routine entry' },
    { daysAgo: 10, time: '19:40', hr: 84, sys: 132, dia: 85, sugar: 136, temp: 36.9, weight: 68.4, notes: 'Sample evening reading after dinner' },
    { daysAgo: 7, time: '08:10', hr: 73, sys: 119, dia: 77, sugar: 95, temp: 36.6, weight: 68.2, notes: 'Sample fasting morning measurement' },
    { daysAgo: 4, time: '08:25', hr: 75, sys: 121, dia: 79, sugar: 99, temp: 36.7, weight: 68.0, notes: 'Sample morning wellness log' },
    { daysAgo: 2, time: '14:15', hr: 104, sys: 136, dia: 87, sugar: 148, temp: 37.6, weight: 67.9, notes: 'Sample elevated reading after brisk climb & lunch' },
    { daysAgo: 0, time: '08:05', hr: 72, sys: 118, dia: 76, sugar: 94, temp: 36.6, weight: 67.8, notes: 'Sample morning resting vitals' },
  ];

  const insertStmt = db.prepare(`
    INSERT INTO health_records (
      user_id, heart_rate, systolic_bp, diastolic_bp, blood_sugar, body_temp,
      weight_kg, measured_date, measured_time, notes, is_sample
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  let created = 0;
  for (const item of sampleOffsets) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - item.daysAgo);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    const result = insertStmt.run(
      userId,
      item.hr,
      item.sys,
      item.dia,
      item.sugar,
      item.temp,
      item.weight,
      dateStr,
      item.time,
      item.notes
    );
    const insertedId = Number(result.lastInsertRowid);
    const rec = db
      .prepare('SELECT * FROM health_records WHERE id = ?')
      .get(insertedId) as unknown as HealthRecord;
    evaluateRecordAlerts(userId, rec);
    created++;
  }
  return created;
}

export function getCaregiversForUser(userId: number): CaregiverWithPermissions[] {
  return db
    .prepare(
      `SELECT c.id, c.user_id, c.caregiver_name, c.caregiver_email, c.relationship, c.created_at,
              s.share_vitals, s.share_trends, s.share_alerts, s.share_emergency,
              s.is_enabled, s.consent_confirmed, s.consent_timestamp, s.revoked_at
       FROM caregiver_details c
       JOIN sharing_permissions s ON s.caregiver_id = c.id
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC, c.id DESC`
    )
    .all(userId) as unknown as CaregiverWithPermissions[];
}

export function getEmergencyInfoForUser(userId: number): EmergencyInfo {
  const row = db
    .prepare('SELECT * FROM emergency_info WHERE user_id = ?')
    .get(userId) as unknown as EmergencyInfo | undefined;
  if (row) return row;
  db.prepare('INSERT OR IGNORE INTO emergency_info (user_id) VALUES (?)').run(userId);
  return db
    .prepare('SELECT * FROM emergency_info WHERE user_id = ?')
    .get(userId) as unknown as EmergencyInfo;
}

// Seed realistic Demo Patient Account on first boot (and migrate legacy demo info if present)
function seedDemoAccount(): void {
  const demoEmail = 'riya.yadav@healthtrack.local';
  const legacyDemo = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('alex.morgan@healthtrack.local') as { id: number } | undefined;

  if (legacyDemo) {
    db.prepare('UPDATE users SET full_name = ?, email = ? WHERE id = ?').run(
      'Riya Yadav',
      demoEmail,
      legacyDemo.id
    );
    db.prepare(
      'UPDATE emergency_info SET full_name = ?, contact_name = ?, contact_relationship = ? WHERE user_id = ?'
    ).run('Riya Yadav', 'Ananya Sharma', 'Friend', legacyDemo.id);
    db.prepare(
      'UPDATE caregiver_details SET caregiver_name = ?, caregiver_email = ?, relationship = ? WHERE user_id = ? AND caregiver_email = ?'
    ).run(
      'Dr. Kavita Sharma',
      'kavita.sharma@clinic-care.local',
      'Doctor',
      legacyDemo.id,
      'elena.carter@clinic-care.local'
    );
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail) as
    | { id: number }
    | undefined;
  if (existing) return;

  const passwordHash = hashPassword('HealthTrack@2026');
  const res = db
    .prepare('INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)')
    .run('Riya Yadav', demoEmail, passwordHash);
  const userId = Number(res.lastInsertRowid);

  db.prepare(
    `INSERT INTO user_profiles (
      user_id, avatar_url, age, gender, blood_group, height_cm, weight_kg, phone
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    '/src/assets/images/avatar_demo_patient_1796476911300.jpg',
    24,
    'Female',
    'O+',
    164,
    58.5,
    '+91 98765 43210'
  );

  db.prepare(
    `INSERT INTO emergency_info (
      user_id, full_name, age, blood_group, medical_notes,
      known_allergies, current_medications,
      contact_name, contact_relationship, contact_phone
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    'Riya Yadav',
    24,
    'O+',
    'Routine personal health tracking. No major past illness.',
    'Penicillin (mild rash)',
    'Vitamin D3 daily',
    'Ananya Sharma',
    'Friend',
    '+91 98111 22334'
  );

  insertSampleRecordsForUser(userId);

  const cgRes = db
    .prepare(
      'INSERT INTO caregiver_details (user_id, caregiver_name, caregiver_email, relationship) VALUES (?, ?, ?, ?)'
    )
    .run(userId, 'Dr. Kavita Sharma', 'kavita.sharma@clinic-care.local', 'Doctor');
  const caregiverId = Number(cgRes.lastInsertRowid);

  db.prepare(
    `INSERT INTO sharing_permissions (
      user_id, caregiver_id, share_vitals, share_trends, share_alerts, share_emergency,
      is_enabled, consent_confirmed
    ) VALUES (?, ?, 1, 1, 1, 0, 1, 1)`
  ).run(userId, caregiverId);
}

seedDemoAccount();
