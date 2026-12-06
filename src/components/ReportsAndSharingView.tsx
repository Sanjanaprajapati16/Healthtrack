import React, { useEffect, useState } from 'react';
import Chart from 'chart.js/auto';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CheckCircle2,
  Download,
  FileBarChart2,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  CaregiverWithPermissions,
  DashboardData,
  HealthAlert,
  HealthRecord,
  UserProfile,
} from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { formatShortDate } from './HealthCharts';
import { StatusLabel } from './StatusLabel';

interface ReportsAndSharingViewProps {
  profile: UserProfile;
  dashboard: DashboardData | null;
  records: HealthRecord[];
  alerts: HealthAlert[];
}

function renderOffscreenChart(
  labels: string[],
  datasets: Array<{ label: string; data: number[]; color: string }>,
  title: string
): string | null {
  if (labels.length === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: datasets.map((d) => ({
        label: d.label,
        data: d.data,
        borderColor: d.color,
        backgroundColor: 'rgba(8, 145, 178, 0.1)',
        borderWidth: 2,
        pointRadius: 3,
        tension: 0.25,
      })),
    },
    options: {
      responsive: false,
      animation: false,
      plugins: {
        title: {
          display: true,
          text: title,
          color: '#0B1E3B',
          font: { size: 14, weight: 'bold' },
        },
        legend: { display: datasets.length > 1 },
      },
      scales: {
        x: { ticks: { color: '#334155', maxTicksLimit: 8 } },
        y: { ticks: { color: '#334155' } },
      },
    },
  });

  const dataUrl = canvas.toDataURL('image/png', 1.0);
  chart.destroy();
  return dataUrl;
}

export function ReportsAndSharingView({
  profile,
  dashboard,
  records,
  alerts,
}: ReportsAndSharingViewProps) {
  const [caregivers, setCaregivers] = useState<CaregiverWithPermissions[]>([]);
  const [loadingCg, setLoadingCg] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Add caregiver form
  const [cgName, setCgName] = useState('');
  const [cgEmail, setCgEmail] = useState('');
  const [cgRelationship, setCgRelationship] = useState('');
  const [shareVitals, setShareVitals] = useState(true);
  const [shareTrends, setShareTrends] = useState(true);
  const [shareAlerts, setShareAlerts] = useState(true);
  const [shareEmergency, setShareEmergency] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CaregiverWithPermissions | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ caregivers: CaregiverWithPermissions[] }>('/api/caregivers')
      .then((res) => {
        if (active) setCaregivers(res.caregivers);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCg(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadPdf = () => {
    setDownloadingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // Header Banner
      doc.setFillColor(11, 30, 59);
      doc.rect(0, 0, pageWidth, 84, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(20);
      doc.text('HealthTrack Personal Health Report', 40, 38);
      doc.setFontSize(10);
      doc.setTextColor(186, 230, 253);
      doc.text(
        `Created on: ${new Date().toLocaleString()}  |  Your Health, Your Track, Your Care.`,
        40,
        58
      );

      // User Information
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(13);
      doc.text('1. Personal Information', 40, 114);

      autoTable(doc, {
        startY: 124,
        theme: 'grid',
        headStyles: { fillColor: [11, 30, 59], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 6 },
        head: [['Field', 'Value', 'Field', 'Value']],
        body: [
          ['Full Name', profile.full_name, 'Email', profile.email],
          [
            'Age / Gender',
            `${profile.age ?? '—'} / ${profile.gender ?? '—'}`,
            'Blood Group',
            profile.blood_group ?? '—',
          ],
          [
            'Height / Weight',
            `${profile.height_cm ?? '—'} cm / ${profile.weight_kg ?? '—'} kg`,
            'Phone',
            profile.phone ?? '—',
          ],
        ],
      });

      const afterProfileY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 220;

      // Latest Measurement Summary
      doc.setFontSize(13);
      doc.text('2. Your Health Summary (Latest vs Previous)', 40, afterProfileY + 26);

      autoTable(doc, {
        startY: afterProfileY + 36,
        theme: 'striped',
        headStyles: { fillColor: [8, 145, 178], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 6 },
        head: [['Measurement', 'Latest Reading', 'Previous Reading', 'Status', 'Timestamp']],
        body: [
          [
            'Heart Rate',
            dashboard?.heartRate.latest !== null && dashboard?.heartRate.latest !== undefined
              ? `${dashboard.heartRate.latest} BPM`
              : '—',
            dashboard?.heartRate.previous !== null && dashboard?.heartRate.previous !== undefined
              ? `${dashboard.heartRate.previous} BPM`
              : '—',
            dashboard?.heartRate.status ?? 'Normal',
            dashboard?.heartRate.measured_date
              ? `${dashboard.heartRate.measured_date} ${dashboard.heartRate.measured_time}`
              : '—',
          ],
          [
            'Blood Pressure',
            dashboard?.bloodPressure.latest_systolic !== null &&
            dashboard?.bloodPressure.latest_systolic !== undefined
              ? `${dashboard.bloodPressure.latest_systolic}/${dashboard.bloodPressure.latest_diastolic} mmHg`
              : '—',
            dashboard?.bloodPressure.previous_systolic !== null &&
            dashboard?.bloodPressure.previous_systolic !== undefined
              ? `${dashboard.bloodPressure.previous_systolic}/${dashboard.bloodPressure.previous_diastolic} mmHg`
              : '—',
            dashboard?.bloodPressure.status ?? 'Normal',
            dashboard?.bloodPressure.measured_date
              ? `${dashboard.bloodPressure.measured_date} ${dashboard.bloodPressure.measured_time}`
              : '—',
          ],
          [
            'Blood Sugar',
            dashboard?.bloodSugar.latest !== null && dashboard?.bloodSugar.latest !== undefined
              ? `${dashboard.bloodSugar.latest} mg/dL`
              : '—',
            dashboard?.bloodSugar.previous !== null && dashboard?.bloodSugar.previous !== undefined
              ? `${dashboard.bloodSugar.previous} mg/dL`
              : '—',
            dashboard?.bloodSugar.status ?? 'Normal',
            dashboard?.bloodSugar.measured_date
              ? `${dashboard.bloodSugar.measured_date} ${dashboard.bloodSugar.measured_time}`
              : '—',
          ],
          [
            'Body Temperature',
            dashboard?.bodyTemp.latest !== null && dashboard?.bodyTemp.latest !== undefined
              ? `${dashboard.bodyTemp.latest} °C`
              : '—',
            dashboard?.bodyTemp.previous !== null && dashboard?.bodyTemp.previous !== undefined
              ? `${dashboard.bodyTemp.previous} °C`
              : '—',
            dashboard?.bodyTemp.status ?? 'Normal',
            dashboard?.bodyTemp.measured_date
              ? `${dashboard.bodyTemp.measured_date} ${dashboard.bodyTemp.measured_time}`
              : '—',
          ],
          [
            'Weight',
            dashboard?.weight.latest !== null && dashboard?.weight.latest !== undefined
              ? `${dashboard.weight.latest} kg`
              : '—',
            dashboard?.weight.previous !== null && dashboard?.weight.previous !== undefined
              ? `${dashboard.weight.previous} kg`
              : '—',
            'Tracked',
            dashboard?.weight.measured_date
              ? `${dashboard.weight.measured_date} ${dashboard.weight.measured_time}`
              : '—',
          ],
        ],
      });

      // Embed Trend Charts
      const chronological = [...records].sort((a, b) =>
        `${a.measured_date} ${a.measured_time}`.localeCompare(`${b.measured_date} ${b.measured_time}`)
      );
      const hrPts = chronological.filter((r) => r.heart_rate !== null);
      const bpPts = chronological.filter(
        (r) => r.systolic_bp !== null && r.diastolic_bp !== null
      );

      const hrImg = renderOffscreenChart(
        hrPts.map((r) => formatShortDate(r.measured_date)),
        [{ label: 'Heart Rate (BPM)', data: hrPts.map((r) => r.heart_rate!), color: '#0891B2' }],
        'Heart Rate Trend (BPM)'
      );
      const bpImg = renderOffscreenChart(
        bpPts.map((r) => formatShortDate(r.measured_date)),
        [
          { label: 'Systolic (mmHg)', data: bpPts.map((r) => r.systolic_bp!), color: '#0284C7' },
          { label: 'Diastolic (mmHg)', data: bpPts.map((r) => r.diastolic_bp!), color: '#0B1E3B' },
        ],
        'Blood Pressure Analysis (mmHg)'
      );

      if (hrImg || bpImg) {
        doc.addPage();
        doc.setFontSize(13);
        doc.setTextColor(15, 23, 42);
        doc.text('3. Health Charts', 40, 48);
        let chartY = 64;
        if (hrImg) {
          doc.addImage(hrImg, 'PNG', 40, chartY, 515, 215);
          chartY += 235;
        }
        if (bpImg) {
          doc.addImage(bpImg, 'PNG', 40, chartY, 515, 215);
        }
      }

      // Recorded Readings Table
      doc.addPage();
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text('4. Saved Health Records', 40, 48);

      autoTable(doc, {
        startY: 58,
        theme: 'grid',
        headStyles: { fillColor: [11, 30, 59], textColor: 255 },
        styles: { fontSize: 8, cellPadding: 5 },
        head: [['ID', 'Date & Time', 'HR', 'BP', 'Sugar', 'Temp', 'Weight', 'Notes']],
        body:
          records.length > 0
            ? records.slice(0, 40).map((r) => [
                `#${r.id}${r.is_sample === 1 ? ' (S)' : ''}`,
                `${r.measured_date} ${r.measured_time}`,
                r.heart_rate !== null ? `${r.heart_rate}` : '—',
                r.systolic_bp !== null ? `${r.systolic_bp}/${r.diastolic_bp}` : '—',
                r.blood_sugar !== null ? `${r.blood_sugar}` : '—',
                r.body_temp !== null ? `${r.body_temp}` : '—',
                r.weight_kg !== null ? `${r.weight_kg}` : '—',
                (r.notes ?? '—').slice(0, 45),
              ])
            : [['—', 'No recorded measurements yet', '', '', '', '', '', '']],
      });

      const afterHistY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 220;

      // Alert History
      doc.setFontSize(13);
      doc.text('5. Health Alert History', 40, afterHistY + 26);

      autoTable(doc, {
        startY: afterHistY + 36,
        theme: 'striped',
        headStyles: { fillColor: [180, 83, 9], textColor: 255 },
        styles: { fontSize: 8, cellPadding: 5 },
        head: [['Check', 'Your Value', 'Normal Range', 'Alert Level', 'Date & Time']],
        body:
          alerts.length > 0
            ? alerts
                .slice(0, 25)
                .map((a) => [
                  a.metric_type,
                  a.recorded_value,
                  a.threshold_range,
                  a.severity,
                  `${a.measured_date} ${a.measured_time}`,
                ])
            : [['—', 'No health alerts found', '—', 'Normal', '—']],
      });

      const finalY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 500;
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Note: HealthTrack is for personal health tracking only. It does not replace medical advice from a doctor.',
        40,
        Math.min(finalY + 26, 790)
      );

      doc.save(`HealthTrack_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleAddCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!cgName.trim() || !cgEmail.trim()) {
      setError('Caregiver name and email address are required.');
      return;
    }
    if (!consentConfirmed) {
      setError('You must check the explicit consent confirmation before sharing health data.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ caregivers: CaregiverWithPermissions[] }>('/api/caregivers', {
        method: 'POST',
        body: JSON.stringify({
          caregiver_name: cgName.trim(),
          caregiver_email: cgEmail.trim(),
          relationship: cgRelationship.trim() || null,
          share_vitals: shareVitals,
          share_trends: shareTrends,
          share_alerts: shareAlerts,
          share_emergency: shareEmergency,
          consent_confirmed: consentConfirmed,
        }),
      });
      setCaregivers(res.caregivers);
      setCgName('');
      setCgEmail('');
      setCgRelationship('');
      setConsentConfirmed(false);
      setSuccess('Caregiver sharing permissions saved with your explicit consent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add caregiver.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSharing = async (cg: CaregiverWithPermissions) => {
    const res = await apiRequest<{ caregivers: CaregiverWithPermissions[] }>(
      `/api/caregivers/${cg.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ is_enabled: cg.is_enabled === 1 ? false : true }),
      }
    );
    setCaregivers(res.caregivers);
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    const res = await apiRequest<{ caregivers: CaregiverWithPermissions[] }>(
      `/api/caregivers/${revokeTarget.id}/revoke`,
      { method: 'POST' }
    );
    setCaregivers(res.caregivers);
    setRevokeTarget(null);
  };

  const handleDeleteCaregiver = async (id: number) => {
    const res = await apiRequest<{ caregivers: CaregiverWithPermissions[] }>(
      `/api/caregivers/${id}`,
      { method: 'DELETE' }
    );
    setCaregivers(res.caregivers);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Health Summary & PDF Download */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33]">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-cyan-700 dark:text-cyan-400">
              <FileBarChart2 className="h-5 w-5" />
              <span className="text-xs font-semibold">Your Health Summary</span>
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
              Download Health Report
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              See your latest readings and download a clean PDF report with your charts and alerts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132E59] disabled:opacity-60 dark:bg-cyan-600 dark:hover:bg-cyan-500"
          >
            <Download className="h-4 w-4" />
            <span>{downloadingPdf ? 'Creating PDF...' : 'Download Health Report (PDF)'}</span>
          </button>
        </div>

        {/* Summary Grid */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Latest Heart Rate</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {dashboard?.heartRate.latest !== null && dashboard?.heartRate.latest !== undefined
                ? `${dashboard.heartRate.latest} BPM`
                : '—'}
            </p>
            <div className="mt-1">
              <StatusLabel status={dashboard?.heartRate.status ?? 'Normal'} />
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Latest Blood Pressure</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {dashboard?.bloodPressure.latest_systolic !== null &&
              dashboard?.bloodPressure.latest_systolic !== undefined
                ? `${dashboard.bloodPressure.latest_systolic}/${dashboard.bloodPressure.latest_diastolic} mmHg`
                : '—'}
            </p>
            <div className="mt-1">
              <StatusLabel status={dashboard?.bloodPressure.status ?? 'Normal'} />
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Recorded Entries</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {records.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Available in PDF table & charts
            </p>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">Recorded Alerts</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {alerts.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {alerts.filter((a) => a.is_read === 0).length} unread
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Caregiver Sharing */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleAddCaregiver}
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33] lg:col-span-5"
        >
          <div className="flex items-center gap-2 text-[#0B1E3B] dark:text-white">
            <UserPlus className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-display text-lg font-bold">Share with a Caregiver</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Let a family member or doctor see selected parts of your health summary. Nothing is
            shared without your permission.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}
          {success && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Caregiver Name
              </label>
              <input
                type="text"
                required
                value={cgName}
                onChange={(e) => setCgName(e.target.value)}
                placeholder="Dr. Kavita Sharma"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Caregiver Email
              </label>
              <input
                type="email"
                required
                value={cgEmail}
                onChange={(e) => setCgEmail(e.target.value)}
                placeholder="caregiver@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Relationship (Optional)
              </label>
              <input
                type="text"
                value={cgRelationship}
                onChange={(e) => setCgRelationship(e.target.value)}
                placeholder="e.g. Primary Physician, Family Member"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Choose What to Share
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={shareVitals}
                  onChange={(e) => setShareVitals(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                />
                <span>Latest Health Readings</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={shareTrends}
                  onChange={(e) => setShareTrends(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                />
                <span>Health Charts</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={shareAlerts}
                  onChange={(e) => setShareAlerts(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                />
                <span>Health Alerts</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={shareEmergency}
                  onChange={(e) => setShareEmergency(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                />
                <span>Emergency Details</span>
              </label>
            </div>

            <label className="flex items-start gap-2 rounded-lg border border-cyan-200 bg-cyan-50/50 p-3 text-xs text-slate-700 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-slate-200">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-cyan-600"
              />
              <span>
                I agree to share the selected health summary with this person. I can turn off or
                stop sharing anytime.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132E59] disabled:opacity-60 dark:bg-cyan-600 dark:hover:bg-cyan-500"
            >
              {submitting ? 'Saving...' : 'Allow Caregiver Sharing'}
            </button>
          </div>
        </form>

        {/* Authorized Caregivers List */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33] lg:col-span-7">
          <h3 className="font-display text-lg font-bold text-[#0B1E3B] dark:text-white">
            People You Share With
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Your records stay private unless you add a person here and turn sharing on.
          </p>

          {loadingCg ? (
            <div className="mt-4 h-36 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          ) : caregivers.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              You have not shared your health summary with anyone yet.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {caregivers.map((cg) => {
                const scopes: string[] = [];
                if (cg.share_vitals) scopes.push('Vitals');
                if (cg.share_trends) scopes.push('Trends');
                if (cg.share_alerts) scopes.push('Alerts');
                if (cg.share_emergency) scopes.push('Emergency Info');

                return (
                  <div
                    key={cg.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {cg.caregiver_name}
                        </span>
                        {cg.relationship && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · {cg.relationship}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            cg.is_enabled === 1
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {cg.is_enabled === 1 ? (
                            <>
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>Sharing Enabled</span>
                            </>
                          ) : (
                            <>
                              <ShieldOff className="h-3.5 w-3.5" />
                              <span>{cg.revoked_at ? 'Revoked' : 'Paused'}</span>
                            </>
                          )}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {cg.caregiver_email}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Shared sections:{' '}
                        {scopes.length > 0 ? scopes.join(' · ') : 'None (permissions revoked)'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSharing(cg)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {cg.is_enabled === 1 ? 'Disable' : 'Enable'}
                      </button>

                      {cg.is_enabled === 1 && (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(cg)}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          Revoke
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteCaregiver(cg.id)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40"
                        aria-label="Remove caregiver"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Stop Sharing"
        description={`This will immediately stop sharing your health details with ${revokeTarget?.caregiver_name ?? ''}.`}
        confirmLabel="Stop Sharing"
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
