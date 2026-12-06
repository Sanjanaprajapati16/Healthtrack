import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, PlusCircle, Save } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { HealthAlert, HealthRecord, UserProfile } from '../types';

interface RecordFormViewProps {
  profile: UserProfile;
  editingRecord: HealthRecord | null;
  onSaved: (generatedAlerts: HealthAlert[], wasEdit: boolean) => void;
  onCancelEdit: () => void;
}

function getTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getNowTime(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function RecordFormView({
  profile,
  editingRecord,
  onSaved,
  onCancelEdit,
}: RecordFormViewProps) {
  const [heartRate, setHeartRate] = useState('');
  const [systolicBp, setSystolicBp] = useState('');
  const [diastolicBp, setDiastolicBp] = useState('');
  const [bloodSugar, setBloodSugar] = useState('');
  const [bodyTemp, setBodyTemp] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [measuredDate, setMeasuredDate] = useState(getTodayDate());
  const [measuredTime, setMeasuredTime] = useState(getNowTime());
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (editingRecord) {
      setHeartRate(editingRecord.heart_rate !== null ? String(editingRecord.heart_rate) : '');
      setSystolicBp(editingRecord.systolic_bp !== null ? String(editingRecord.systolic_bp) : '');
      setDiastolicBp(
        editingRecord.diastolic_bp !== null ? String(editingRecord.diastolic_bp) : ''
      );
      setBloodSugar(editingRecord.blood_sugar !== null ? String(editingRecord.blood_sugar) : '');
      setBodyTemp(editingRecord.body_temp !== null ? String(editingRecord.body_temp) : '');
      setWeightKg(editingRecord.weight_kg !== null ? String(editingRecord.weight_kg) : '');
      setMeasuredDate(editingRecord.measured_date);
      setMeasuredTime(editingRecord.measured_time);
      setNotes(editingRecord.notes ?? '');
      setError(null);
      setSuccess(null);
    } else {
      setHeartRate('');
      setSystolicBp('');
      setDiastolicBp('');
      setBloodSugar('');
      setBodyTemp('');
      setWeightKg('');
      setMeasuredDate(getTodayDate());
      setMeasuredTime(getNowTime());
      setNotes('');
    }
  }, [editingRecord]);

  const validateNumericField = (
    raw: string,
    label: string,
    min: number,
    max: number
  ): number | null | 'INVALID' => {
    if (!raw.trim()) return null;
    const val = Number(raw);
    if (!Number.isFinite(val)) {
      setError(`${label} must be a valid number.`);
      return 'INVALID';
    }
    if (val < 0) {
      setError(`${label} cannot be negative.`);
      return 'INVALID';
    }
    if (val < min || val > max) {
      setError(`${label} must be between ${min} and ${max}.`);
      return 'INVALID';
    }
    return val;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const hr = validateNumericField(heartRate, 'Heart Rate (BPM)', 20, 260);
    if (hr === 'INVALID') return;

    const sys = validateNumericField(systolicBp, 'Systolic Blood Pressure', 40, 280);
    if (sys === 'INVALID') return;

    const dia = validateNumericField(diastolicBp, 'Diastolic Blood Pressure', 25, 180);
    if (dia === 'INVALID') return;

    if ((sys !== null && dia === null) || (sys === null && dia !== null)) {
      setError('Please enter both Systolic and Diastolic Blood Pressure readings.');
      return;
    }
    if (sys !== null && dia !== null && dia >= sys) {
      setError('Systolic Blood Pressure must be higher than Diastolic Blood Pressure.');
      return;
    }

    const sugar = validateNumericField(bloodSugar, 'Blood Sugar (mg/dL)', 20, 800);
    if (sugar === 'INVALID') return;

    const temp = validateNumericField(bodyTemp, 'Body Temperature (°C)', 30, 45);
    if (temp === 'INVALID') return;

    const weight = validateNumericField(weightKg, 'Weight (kg)', 2, 400);
    if (weight === 'INVALID') return;

    if (hr === null && sys === null && sugar === null && temp === null && weight === null) {
      setError('Enter at least one health measurement before saving.');
      return;
    }

    if (!measuredDate || !measuredTime) {
      setError('Please specify both measurement date and time.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        heart_rate: hr,
        systolic_bp: sys,
        diastolic_bp: dia,
        blood_sugar: sugar,
        body_temp: temp,
        weight_kg: weight,
        measured_date: measuredDate,
        measured_time: measuredTime,
        notes: notes.trim() || null,
      };

      if (editingRecord) {
        await apiRequest(`/api/records/${editingRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess('Health record updated successfully.');
        onSaved([], true);
      } else {
        const res = await apiRequest<{ record: HealthRecord; generatedAlerts: HealthAlert[] }>(
          '/api/records',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        setSuccess(
          res.generatedAlerts.length > 0
            ? `Record saved! ${res.generatedAlerts.length} health alert(s) were created because a value is outside your normal range.`
            : 'Your health record has been saved!'
        );
        setHeartRate('');
        setSystolicBp('');
        setDiastolicBp('');
        setBloodSugar('');
        setBodyTemp('');
        setWeightKg('');
        setNotes('');
        onSaved(res.generatedAlerts, false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save health record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
            {editingRecord ? `Edit Health Record #${editingRecord.id}` : 'Add Health Record'}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Enter one or more health numbers below. Your dashboard, charts, and alerts will update
            right away.
          </p>
        </div>
        {editingRecord && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Cancel Editing</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33]"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="hr-input"
              className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <span>Heart Rate (BPM)</span>
              <span className="font-mono text-[11px] text-slate-400">
                Normal {profile.hr_min}–{profile.hr_max}
              </span>
            </label>
            <input
              id="hr-input"
              type="number"
              step="1"
              min="20"
              max="260"
              value={heartRate}
              onChange={(e) => setHeartRate(e.target.value)}
              placeholder="e.g. 72"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="sys-input"
              className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <span>Systolic BP (Top, mmHg)</span>
              <span className="font-mono text-[11px] text-slate-400">
                Normal {profile.sys_min}–{profile.sys_max}
              </span>
            </label>
            <input
              id="sys-input"
              type="number"
              step="1"
              min="40"
              max="280"
              value={systolicBp}
              onChange={(e) => setSystolicBp(e.target.value)}
              placeholder="e.g. 120"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="dia-input"
              className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <span>Diastolic BP (Bottom, mmHg)</span>
              <span className="font-mono text-[11px] text-slate-400">
                Normal {profile.dia_min}–{profile.dia_max}
              </span>
            </label>
            <input
              id="dia-input"
              type="number"
              step="1"
              min="25"
              max="180"
              value={diastolicBp}
              onChange={(e) => setDiastolicBp(e.target.value)}
              placeholder="e.g. 80"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="sugar-input"
              className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <span>Blood Sugar (mg/dL)</span>
              <span className="font-mono text-[11px] text-slate-400">
                Normal {profile.sugar_min}–{profile.sugar_max}
              </span>
            </label>
            <input
              id="sugar-input"
              type="number"
              step="0.1"
              min="20"
              max="800"
              value={bloodSugar}
              onChange={(e) => setBloodSugar(e.target.value)}
              placeholder="e.g. 95"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="temp-input"
              className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <span>Body Temp (°C)</span>
              <span className="font-mono text-[11px] text-slate-400">
                Normal {profile.temp_min}–{profile.temp_max}
              </span>
            </label>
            <input
              id="temp-input"
              type="number"
              step="0.1"
              min="30"
              max="45"
              value={bodyTemp}
              onChange={(e) => setBodyTemp(e.target.value)}
              placeholder="e.g. 36.6"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="weight-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Weight (kg)
            </label>
            <input
              id="weight-input"
              type="number"
              step="0.1"
              min="2"
              max="400"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="e.g. 68.5"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="date-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Measurement Date
            </label>
            <input
              id="date-input"
              type="date"
              required
              value={measuredDate}
              onChange={(e) => setMeasuredDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="time-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Measurement Time
            </label>
            <input
              id="time-input"
              type="time"
              required
              value={measuredTime}
              onChange={(e) => setMeasuredTime(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label
              htmlFor="notes-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Additional Notes
            </label>
            <textarea
              id="notes-input"
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes (for example: before breakfast, after a walk, feeling tired)"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
          {editingRecord && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132E59] disabled:opacity-60 dark:bg-cyan-600 dark:hover:bg-cyan-500"
          >
            {editingRecord ? <Save className="h-4 w-4" /> : <PlusCircle className="h-4 w-4" />}
            <span>
              {submitting
                ? 'Saving...'
                : editingRecord
                  ? 'Update Health Record'
                  : 'Save Health Record'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
