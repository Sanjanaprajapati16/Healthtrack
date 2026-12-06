export interface ValidationResult<T> {
  ok: boolean;
  error?: string;
  data?: T;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}$/;

export function cleanString(val: unknown, maxLen = 500): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

export function validateEmail(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function parseOptionalNumber(
  val: unknown,
  label: string,
  min: number,
  max: number
): { ok: boolean; value: number | null; error?: string } {
  if (val === undefined || val === null || val === '') {
    return { ok: true, value: null };
  }
  const num = Number(val);
  if (!Number.isFinite(num)) {
    return { ok: false, value: null, error: `${label} must be a valid number.` };
  }
  if (num < 0) {
    return { ok: false, value: null, error: `${label} cannot be negative.` };
  }
  if (num < min || num > max) {
    return {
      ok: false,
      value: null,
      error: `${label} must be between ${min} and ${max}.`,
    };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

export interface ValidatedHealthRecordInput {
  heart_rate: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  blood_sugar: number | null;
  body_temp: number | null;
  weight_kg: number | null;
  measured_date: string;
  measured_time: string;
  notes: string | null;
}

export function validateHealthRecordInput(
  body: Record<string, unknown>
): ValidationResult<ValidatedHealthRecordInput> {
  const hr = parseOptionalNumber(body.heart_rate, 'Heart Rate (BPM)', 20, 260);
  if (!hr.ok) return { ok: false, error: hr.error };

  const sys = parseOptionalNumber(body.systolic_bp, 'Systolic Blood Pressure (mmHg)', 40, 280);
  if (!sys.ok) return { ok: false, error: sys.error };

  const dia = parseOptionalNumber(body.diastolic_bp, 'Diastolic Blood Pressure (mmHg)', 25, 180);
  if (!dia.ok) return { ok: false, error: dia.error };

  if ((sys.value !== null && dia.value === null) || (sys.value === null && dia.value !== null)) {
    return {
      ok: false,
      error: 'Please provide both Systolic and Diastolic Blood Pressure values.',
    };
  }
  if (sys.value !== null && dia.value !== null && dia.value >= sys.value) {
    return {
      ok: false,
      error: 'Systolic Blood Pressure must be greater than Diastolic Blood Pressure.',
    };
  }

  const sugar = parseOptionalNumber(body.blood_sugar, 'Blood Sugar (mg/dL)', 20, 800);
  if (!sugar.ok) return { ok: false, error: sugar.error };

  const temp = parseOptionalNumber(body.body_temp, 'Body Temperature (°C)', 30, 45);
  if (!temp.ok) return { ok: false, error: temp.error };

  const weight = parseOptionalNumber(body.weight_kg, 'Weight (kg)', 2, 400);
  if (!weight.ok) return { ok: false, error: weight.error };

  if (
    hr.value === null &&
    sys.value === null &&
    sugar.value === null &&
    temp.value === null &&
    weight.value === null
  ) {
    return {
      ok: false,
      error: 'Please enter at least one health measurement before saving.',
    };
  }

  const dateStr = cleanString(body.measured_date, 20);
  const timeStr = cleanString(body.measured_time, 20);
  if (!dateStr || !DATE_REGEX.test(dateStr)) {
    return { ok: false, error: 'Please provide a valid measurement date (YYYY-MM-DD).' };
  }
  if (!timeStr || !TIME_REGEX.test(timeStr)) {
    return { ok: false, error: 'Please provide a valid measurement time (HH:MM).' };
  }

  return {
    ok: true,
    data: {
      heart_rate: hr.value,
      systolic_bp: sys.value,
      diastolic_bp: dia.value,
      blood_sugar: sugar.value,
      body_temp: temp.value,
      weight_kg: weight.value,
      measured_date: dateStr,
      measured_time: timeStr,
      notes: cleanString(body.notes, 1000),
    },
  };
}
