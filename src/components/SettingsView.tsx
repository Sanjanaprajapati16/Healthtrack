import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Database,
  KeyRound,
  Moon,
  Save,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useTheme } from '../lib/theme';
import type { UserProfile } from '../types';
import type { NavSection } from './AppShell';

interface SettingsViewProps {
  profile: UserProfile;
  sampleRecordsCount: number;
  onProfileUpdated: (profile: UserProfile) => void;
  onNavigate: (nav: NavSection) => void;
  onLoadSample: () => void;
  onClearSample: () => void;
  onAccountDeleted: () => void;
}

export function SettingsView({
  profile,
  sampleRecordsCount,
  onProfileUpdated,
  onNavigate,
  onLoadSample,
  onClearSample,
  onAccountDeleted,
}: SettingsViewProps) {
  const { theme, setTheme } = useTheme();

  const [notifAlerts, setNotifAlerts] = useState(profile.notif_alerts === 1);
  const [notifEmail, setNotifEmail] = useState(profile.notif_email === 1);
  const [notifSummary, setNotifSummary] = useState(profile.notif_summary === 1);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAcc, setDeletingAcc] = useState(false);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          notif_alerts: notifAlerts,
          notif_email: notifEmail,
          notif_summary: notifSummary,
        }),
      });
      onProfileUpdated(res.profile);
      setMessage('Notification preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDeletingAcc(true);
    try {
      await apiRequest('/api/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      onAccountDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeletingAcc(false);
    }
  };

  const isDemo = profile.email === 'riya.yadav@healthtrack.local';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
          Settings
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Change your Light or Dark theme, alert settings, sample data, and account options.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{message}</span>
        </div>
      )}

      {/* Light / Dark Mode Setting */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33]">
        <h3 className="font-display text-base font-bold text-[#0B1E3B] dark:text-white">
          Theme (Light / Dark Mode)
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Matches the theme button in the top bar and remembers your choice next time you visit.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
              theme === 'light'
                ? 'border-cyan-600 bg-cyan-50/70 text-[#0B1E3B]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Sun className="h-5 w-5 text-amber-500" />
            <div>
              <p className="text-sm font-semibold">Light Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bright white background with dark readable text
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
              theme === 'dark'
                ? 'border-cyan-500 bg-cyan-950/40 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Moon className="h-5 w-5 text-cyan-400" />
            <div>
              <p className="text-sm font-semibold">Dark Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dark navy background that is easy on the eyes
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Notification Preferences */}
      <form
        onSubmit={handleSavePrefs}
        className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33]"
      >
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
          <h3 className="font-display text-base font-bold text-[#0B1E3B] dark:text-white">
            Notification Preferences
          </h3>
        </div>

        <div className="mt-4 space-y-3">
          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Health Alerts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Show an alert when a new reading goes outside your normal range
              </p>
            </div>
            <input
              type="checkbox"
              checked={notifAlerts}
              onChange={(e) => setNotifAlerts(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-cyan-600"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Include Summary in Reports
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add past alerts and charts when downloading your PDF report
              </p>
            </div>
            <input
              type="checkbox"
              checked={notifSummary}
              onChange={(e) => setNotifSummary(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-cyan-600"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Email Alerts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save your preference to receive alert updates by email
              </p>
            </div>
            <input
              type="checkbox"
              checked={notifEmail}
              onChange={(e) => setNotifEmail(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-cyan-600"
            />
          </label>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132E59] disabled:opacity-60 dark:bg-cyan-600"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Profile & Password Shortcuts + Sample Demo Data */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33]">
          <h3 className="font-display text-base font-bold text-[#0B1E3B] dark:text-white">
            Profile & Password Settings
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Update personal metrics, avatar, or account credentials.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <User className="h-3.5 w-3.5" />
              <span>Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Change Password</span>
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33]">
          <h3 className="font-display text-base font-bold text-[#0B1E3B] dark:text-white">
            Sample Records (For Practice)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add or remove example health records for testing and project demo.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {sampleRecordsCount === 0 ? (
              <button
                type="button"
                onClick={onLoadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300 bg-cyan-50 px-3.5 py-2 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-300"
              >
                <Database className="h-3.5 w-3.5" />
                <span>Load Sample Records</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClearSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove {sampleRecordsCount} Sample Records</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Account Settings / Deletion */}
      <section className="rounded-xl border border-red-200 bg-white p-6 dark:border-red-900/50 dark:bg-[#101D33]">
        <h3 className="font-display text-base font-bold text-red-700 dark:text-red-400">
          Account Settings
        </h3>
        {isDemo ? (
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            You are signed into the shared Demo Account (
            <span className="font-mono">riya.yadav@healthtrack.local</span>). Account deletion is
            disabled for the demo account.
          </p>
        ) : (
          <form onSubmit={handleDeleteAccount} className="mt-3 space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Permanently delete your account and all associated health records, alerts, emergency
              details, and caregiver permissions.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter current password to confirm"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-72"
              />
              <button
                type="submit"
                disabled={deletingAcc}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{deletingAcc ? 'Deleting...' : 'Delete My Account'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
