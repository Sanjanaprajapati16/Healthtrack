export type SeverityLevel = 'Normal' | 'Attention Required' | 'Warning';

export interface User {
  id: number;
  full_name: string;
  email: string;
  created_at: string;
}

export interface UserProfile {
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  age: number | null;
  gender: string | null;
  blood_group: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  phone: string | null;
  notif_email: number;
  notif_alerts: number;
  notif_summary: number;
  hr_min: number;
  hr_max: number;
  sys_min: number;
  sys_max: number;
  dia_min: number;
  dia_max: number;
  sugar_min: number;
  sugar_max: number;
  temp_min: number;
  temp_max: number;
  updated_at: string;
}

export interface HealthRecord {
  id: number;
  user_id: number;
  heart_rate: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  blood_sugar: number | null;
  body_temp: number | null;
  weight_kg: number | null;
  measured_date: string;
  measured_time: string;
  notes: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface HealthAlert {
  id: number;
  user_id: number;
  record_id: number | null;
  metric_type: string;
  recorded_value: string;
  threshold_range: string;
  severity: SeverityLevel;
  message: string;
  measured_date: string;
  measured_time: string;
  is_read: number;
  created_at: string;
}

export interface EmergencyInfo {
  user_id: number;
  full_name: string | null;
  age: number | null;
  blood_group: string | null;
  medical_notes: string | null;
  known_allergies: string | null;
  current_medications: string | null;
  contact_name: string | null;
  contact_relationship: string | null;
  contact_phone: string | null;
  updated_at: string;
}

export interface CaregiverWithPermissions {
  id: number;
  user_id: number;
  caregiver_name: string;
  caregiver_email: string;
  relationship: string | null;
  created_at: string;
  share_vitals: number;
  share_trends: number;
  share_alerts: number;
  share_emergency: number;
  is_enabled: number;
  consent_confirmed: number;
  consent_timestamp: string;
  revoked_at: string | null;
}

export interface MetricSummary {
  latest: number | null;
  previous: number | null;
  delta: number | null;
  measured_date: string | null;
  measured_time: string | null;
  status: SeverityLevel;
}

export interface BloodPressureSummary {
  latest_systolic: number | null;
  latest_diastolic: number | null;
  previous_systolic: number | null;
  previous_diastolic: number | null;
  measured_date: string | null;
  measured_time: string | null;
  status: SeverityLevel;
}

export interface DashboardData {
  heartRate: MetricSummary;
  bloodPressure: BloodPressureSummary;
  bloodSugar: MetricSummary;
  bodyTemp: MetricSummary;
  weight: MetricSummary;
  totalRecords: number;
  sampleRecordsCount: number;
  unreadAlertsCount: number;
  recentRecords: HealthRecord[];
  activeAlerts: HealthAlert[];
}
