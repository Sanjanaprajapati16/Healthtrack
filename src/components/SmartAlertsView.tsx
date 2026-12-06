import React, { useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, Info, Sliders, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { HealthAlert, UserProfile } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusLabel } from './StatusLabel';

interface SmartAlertsViewProps {
  profile: UserProfile;
  alerts: HealthAlert[];
  onAlertsChanged: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
}

type AlertFilter = 'all' | 'unread' | 'Warning' | 'Attention Required';

export function SmartAlertsView({
  profile,
  alerts,
  onAlertsChanged,
  onProfileUpdated,
}: SmartAlertsViewProps) {
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [showRanges, setShowRanges] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Configurable reference ranges
  const [hrMin, setHrMin] = useState(String(profile.hr_min));
  const [hrMax, setHrMax] = useState(String(profile.hr_max));
  const [sysMin, setSysMin] = useState(String(profile.sys_min));
  const [sysMax, setSysMax] = useState(String(profile.sys_max));
  const [diaMin, setDiaMin] = useState(String(profile.dia_min));
  const [diaMax, setDiaMax] = useState(String(profile.dia_max));
  const [sugarMin, setSugarMin] = useState(String(profile.sugar_min));
  const [sugarMax, setSugarMax] = useState(String(profile.sugar_max));
  const [tempMin, setTempMin] = useState(String(profile.temp_min));
  const [tempMax, setTempMax] = useState(String(profile.temp_max));

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (filter === 'unread') return a.is_read === 0;
      if (filter === 'Warning') return a.severity === 'Warning';
      if (filter === 'Attention Required') return a.severity === 'Attention Required';
      return true;
    });
  }, [alerts, filter]);

  const handleMarkRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    onAlertsChanged();
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
    onAlertsChanged();
  };

  const handleDeleteAlert = async (id: number) => {
    await apiRequest(`/api/notifications/${id}`, { method: 'DELETE' });
    onAlertsChanged();
  };

  const handleClearAll = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/notifications', { method: 'DELETE' });
      setConfirmClear(false);
      onAlertsChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          hr_min: Number(hrMin),
          hr_max: Number(hrMax),
          sys_min: Number(sysMin),
          sys_max: Number(sysMax),
          dia_min: Number(diaMin),
          dia_max: Number(diaMax),
          sugar_min: Number(sugarMin),
          sugar_max: Number(sugarMax),
          temp_min: Number(tempMin),
          temp_max: Number(tempMax),
        }),
      });
      onProfileUpdated(res.profile);
      setMessage('Normal ranges saved! New health records will be checked against these limits.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reference ranges.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
            Health Alerts
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Alerts appear here when a health reading goes above or below your normal range.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRanges((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>{showRanges ? 'Hide Normal Ranges' : 'Change Normal Ranges'}</span>
          </button>

          {alerts.some((a) => a.is_read === 0) && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-cyan-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-cyan-400"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark All Read</span>
            </button>
          )}

          {alerts.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Medical Awareness Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-cyan-200 bg-cyan-50/70 p-4 text-xs leading-relaxed text-cyan-950 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
        <div>
          <strong>Please Note:</strong> HealthTrack does not diagnose diseases or replace a doctor.
          These alerts only compare your readings against the normal ranges you set below. Always ask
          a doctor if you feel unwell.
        </div>
      </div>

      {/* Configurable Thresholds Panel */}
      {showRanges && (
        <form
          onSubmit={handleSaveRanges}
          className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101D33]"
        >
          <h3 className="font-display text-base font-semibold text-[#0B1E3B] dark:text-white">
            Set Your Normal Ranges
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Choose the minimum and maximum numbers that are normal for you.
          </p>

          {error && (
            <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
          )}
          {message && (
            <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {message}
            </p>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Heart Rate (BPM)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  value={hrMin}
                  onChange={(e) => setHrMin(e.target.value)}
                  aria-label="Heart rate minimum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="number"
                  value={hrMax}
                  onChange={(e) => setHrMax(e.target.value)}
                  aria-label="Heart rate maximum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Systolic BP (mmHg)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  value={sysMin}
                  onChange={(e) => setSysMin(e.target.value)}
                  aria-label="Systolic minimum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="number"
                  value={sysMax}
                  onChange={(e) => setSysMax(e.target.value)}
                  aria-label="Systolic maximum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Diastolic BP (mmHg)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  value={diaMin}
                  onChange={(e) => setDiaMin(e.target.value)}
                  aria-label="Diastolic minimum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="number"
                  value={diaMax}
                  onChange={(e) => setDiaMax(e.target.value)}
                  aria-label="Diastolic maximum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Blood Sugar (mg/dL)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  value={sugarMin}
                  onChange={(e) => setSugarMin(e.target.value)}
                  aria-label="Blood sugar minimum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="number"
                  value={sugarMax}
                  onChange={(e) => setSugarMax(e.target.value)}
                  aria-label="Blood sugar maximum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Temperature (°C)
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  value={tempMin}
                  onChange={(e) => setTempMin(e.target.value)}
                  aria-label="Temperature minimum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="number"
                  step="0.1"
                  value={tempMax}
                  onChange={(e) => setTempMax(e.target.value)}
                  aria-label="Temperature maximum"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132E59] disabled:opacity-50 dark:bg-cyan-600"
            >
              {busy ? 'Saving...' : 'Save Normal Ranges'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#101D33] sm:w-fit">
        {(
          [
            { id: 'all', label: `All (${alerts.length})` },
            { id: 'unread', label: `Unread (${alerts.filter((a) => a.is_read === 0).length})` },
            { id: 'Warning', label: 'Warning' },
            { id: 'Attention Required', label: 'Attention Required' },
          ] as Array<{ id: AlertFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab.id
                ? 'bg-[#0B1E3B] text-white dark:bg-cyan-600'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Alert List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-[#101D33]">
            <Bell className="mx-auto h-9 w-9 text-slate-400" />
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
              No alerts found here
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Readings inside your normal range will show as Normal and will not create an alert.
            </p>
          </div>
        ) : (
          filtered.map((alert) => (
            <div
              key={alert.id}
              className={`flex flex-col justify-between gap-4 rounded-xl border p-5 transition-colors sm:flex-row sm:items-center ${
                alert.is_read === 0
                  ? 'border-cyan-300 bg-cyan-50/40 dark:border-cyan-800/70 dark:bg-cyan-950/20'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#101D33]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-display text-sm font-bold text-[#0B1E3B] dark:text-white">
                    {alert.metric_type}
                  </span>
                  <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {alert.recorded_value}
                  </span>
                  <StatusLabel status={alert.severity} />
                  {alert.is_read === 0 && (
                    <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                      · Unread
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {alert.message}
                </p>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  Saved on: {alert.measured_date} {alert.measured_time} · Normal Range:{' '}
                  {alert.threshold_range}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {alert.is_read === 0 && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(alert.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Check className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>Mark Read</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteAlert(alert.id)}
                  className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  aria-label="Delete alert"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear All Alerts"
        description="Are you sure you want to remove all health alerts? Your saved health records will not be deleted."
        confirmLabel="Clear All Alerts"
        loading={busy}
        onConfirm={handleClearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
