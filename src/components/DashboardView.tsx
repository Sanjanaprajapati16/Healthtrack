import { useMemo } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  ClipboardList,
  Database,
  Droplet,
  Gauge,
  HeartPulse,
  PlusCircle,
  Scale,
  ShieldAlert,
  Thermometer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { DashboardData, HealthRecord, UserProfile } from '../types';
import type { NavSection } from './AppShell';
import { filterRecordsByDays, formatShortDate, LineChartCard } from './HealthCharts';
import { StatusLabel } from './StatusLabel';

interface DashboardViewProps {
  profile: UserProfile;
  dashboard: DashboardData | null;
  records: HealthRecord[];
  loading: boolean;
  onNavigate: (nav: NavSection) => void;
  onLoadSample: () => void;
  onClearSample: () => void;
  sampleLoading: boolean;
}

function TrendDelta({
  delta,
  unit,
  previousLabel,
}: {
  delta: number | null;
  unit: string;
  previousLabel: string | null;
}) {
  if (delta === null || !previousLabel) {
    return (
      <span className="text-xs text-slate-500 dark:text-slate-400">
        No previous reading to compare
      </span>
    );
  }
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : ArrowRight;
  const sign = delta > 0 ? '+' : '';
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
      <span className="inline-flex items-center gap-0.5 font-mono font-medium tabular-nums">
        <Icon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
        {sign}
        {delta} {unit}
      </span>
      <span className="text-slate-400" aria-hidden="true">
        ·
      </span>
      <span className="text-slate-500 dark:text-slate-400">Prev: {previousLabel}</span>
    </div>
  );
}

export function DashboardView({
  profile,
  dashboard,
  records,
  loading,
  onNavigate,
  onLoadSample,
  onClearSample,
  sampleLoading,
}: DashboardViewProps) {
  const recent30 = useMemo(() => filterRecordsByDays(records, '30'), [records]);

  const hrSeries = useMemo(() => {
    const pts = recent30.filter((r) => r.heart_rate !== null);
    return {
      labels: pts.map((r) => formatShortDate(r.measured_date, r.measured_time)),
      values: pts.map((r) => r.heart_rate as number),
    };
  }, [recent30]);

  const bpSeries = useMemo(() => {
    const pts = recent30.filter((r) => r.systolic_bp !== null && r.diastolic_bp !== null);
    return {
      labels: pts.map((r) => formatShortDate(r.measured_date, r.measured_time)),
      sys: pts.map((r) => r.systolic_bp as number),
      dia: pts.map((r) => r.diastolic_bp as number),
    };
  }, [recent30]);

  if (loading && !dashboard) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#101D33]"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#101D33]" />
      </div>
    );
  }

  const d = dashboard;

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33] lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">
            Your Health Summary · {profile.full_name}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
            Check Your Health Records
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            View your latest health readings, compare them with past results, and see alerts early.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('add-record')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132E59] dark:bg-cyan-600 dark:hover:bg-cyan-500"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Add New Record</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ClipboardList className="h-4 w-4" />
            <span>Previous Records</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <TrendingUp className="h-4 w-4" />
            <span>Health Reports</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('emergency')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
            <span>Emergency Details</span>
          </button>
        </div>
      </div>

      {/* Empty State or Sample Data Banner */}
      {d && d.totalRecords === 0 && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-cyan-400/60 bg-cyan-50/50 p-6 dark:border-cyan-700/50 dark:bg-cyan-950/20 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0B1E3B] dark:text-white">
              You have no saved health records yet
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Add your first reading to see your summary cards and charts, or load sample records to
              try out the website.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('add-record')}
              className="whitespace-nowrap rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132E59] dark:bg-cyan-600"
            >
              Add First Record
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              disabled={sampleLoading}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{sampleLoading ? 'Loading...' : 'Load Sample Records'}</span>
            </button>
          </div>
        </div>
      )}

      {d && d.sampleRecordsCount > 0 && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-cyan-200 bg-cyan-50/70 px-4 py-3 text-xs text-cyan-950 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-200 sm:flex-row sm:items-center">
          <span>
            <strong>Sample Data Shown:</strong> {d.sampleRecordsCount} example records are shown
            so you can preview charts and alerts.
          </span>
          <button
            type="button"
            onClick={onClearSample}
            disabled={sampleLoading}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-cyan-300 bg-white px-2.5 py-1 font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-50 dark:border-cyan-800 dark:bg-slate-900 dark:text-cyan-200 dark:hover:bg-slate-800"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{sampleLoading ? 'Removing...' : 'Remove Sample Data'}</span>
          </button>
        </div>
      )}

      {/* 5 Vital Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {/* 1. Heart Rate */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101D33]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Heart Rate</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0B1E3B] dark:text-white">
                {d?.heartRate.latest !== null && d?.heartRate.latest !== undefined ? (
                  <>
                    {d.heartRate.latest}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      BPM
                    </span>
                  </>
                ) : (
                  <span className="text-base font-medium text-slate-400">No data</span>
                )}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400">
              <HeartPulse className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <StatusLabel status={d?.heartRate.status ?? 'Normal'} />
              {d?.heartRate.measured_date && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {d.heartRate.measured_date} {d.heartRate.measured_time}
                </span>
              )}
            </div>
            <TrendDelta
              delta={d?.heartRate.delta ?? null}
              unit="BPM"
              previousLabel={
                d?.heartRate.previous !== null && d?.heartRate.previous !== undefined
                  ? `${d.heartRate.previous} BPM`
                  : null
              }
            />
          </div>
        </div>

        {/* 2. Blood Pressure */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101D33]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Blood Pressure
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0B1E3B] dark:text-white">
                {d?.bloodPressure.latest_systolic !== null &&
                d?.bloodPressure.latest_systolic !== undefined ? (
                  <>
                    {d.bloodPressure.latest_systolic}/{d.bloodPressure.latest_diastolic}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      mmHg
                    </span>
                  </>
                ) : (
                  <span className="text-base font-medium text-slate-400">No data</span>
                )}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
              <Gauge className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <StatusLabel status={d?.bloodPressure.status ?? 'Normal'} />
              {d?.bloodPressure.measured_date && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {d.bloodPressure.measured_date} {d.bloodPressure.measured_time}
                </span>
              )}
            </div>
            <TrendDelta
              delta={
                d?.bloodPressure.latest_systolic !== null &&
                d?.bloodPressure.previous_systolic !== null &&
                d?.bloodPressure.latest_systolic !== undefined &&
                d?.bloodPressure.previous_systolic !== undefined
                  ? Math.round(
                      (d.bloodPressure.latest_systolic - d.bloodPressure.previous_systolic) * 10
                    ) / 10
                  : null
              }
              unit="mmHg sys"
              previousLabel={
                d?.bloodPressure.previous_systolic !== null &&
                d?.bloodPressure.previous_systolic !== undefined
                  ? `${d.bloodPressure.previous_systolic}/${d.bloodPressure.previous_diastolic}`
                  : null
              }
            />
          </div>
        </div>

        {/* 3. Blood Sugar */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101D33]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Blood Sugar</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0B1E3B] dark:text-white">
                {d?.bloodSugar.latest !== null && d?.bloodSugar.latest !== undefined ? (
                  <>
                    {d.bloodSugar.latest}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      mg/dL
                    </span>
                  </>
                ) : (
                  <span className="text-base font-medium text-slate-400">No data</span>
                )}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
              <Droplet className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <StatusLabel status={d?.bloodSugar.status ?? 'Normal'} />
              {d?.bloodSugar.measured_date && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {d.bloodSugar.measured_date} {d.bloodSugar.measured_time}
                </span>
              )}
            </div>
            <TrendDelta
              delta={d?.bloodSugar.delta ?? null}
              unit="mg/dL"
              previousLabel={
                d?.bloodSugar.previous !== null && d?.bloodSugar.previous !== undefined
                  ? `${d.bloodSugar.previous} mg/dL`
                  : null
              }
            />
          </div>
        </div>

        {/* 4. Body Temperature */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101D33]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Body Temperature
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0B1E3B] dark:text-white">
                {d?.bodyTemp.latest !== null && d?.bodyTemp.latest !== undefined ? (
                  <>
                    {d.bodyTemp.latest}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      °C
                    </span>
                  </>
                ) : (
                  <span className="text-base font-medium text-slate-400">No data</span>
                )}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
              <Thermometer className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <StatusLabel status={d?.bodyTemp.status ?? 'Normal'} />
              {d?.bodyTemp.measured_date && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {d.bodyTemp.measured_date} {d.bodyTemp.measured_time}
                </span>
              )}
            </div>
            <TrendDelta
              delta={d?.bodyTemp.delta ?? null}
              unit="°C"
              previousLabel={
                d?.bodyTemp.previous !== null && d?.bodyTemp.previous !== undefined
                  ? `${d.bodyTemp.previous} °C`
                  : null
              }
            />
          </div>
        </div>

        {/* 5. Weight */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101D33]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Weight</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#0B1E3B] dark:text-white">
                {d?.weight.latest !== null && d?.weight.latest !== undefined ? (
                  <>
                    {d.weight.latest}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      kg
                    </span>
                  </>
                ) : (
                  <span className="text-base font-medium text-slate-400">No data</span>
                )}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              <Scale className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tracked Metric
              </span>
              {d?.weight.measured_date && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {d.weight.measured_date} {d.weight.measured_time}
                </span>
              )}
            </div>
            <TrendDelta
              delta={d?.weight.delta ?? null}
              unit="kg"
              previousLabel={
                d?.weight.previous !== null && d?.weight.previous !== undefined
                  ? `${d.weight.previous} kg`
                  : null
              }
            />
          </div>
        </div>
      </div>

      {/* Live Health Charts Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <LineChartCard
          title="Heart Rate (Last 30 Days)"
          subtitle="Recent heart rate numbers from your records"
          unit="BPM"
          labels={hrSeries.labels}
          series={[
            {
              label: 'Heart Rate',
              data: hrSeries.values,
              borderColor: '#0891B2',
              backgroundColor: 'rgba(8, 145, 178, 0.12)',
            },
          ]}
          emptyMessage="Add heart rate readings to see your 30-day chart."
          onAddRecord={() => onNavigate('add-record')}
        />

        <LineChartCard
          title="Blood Pressure (Last 30 Days)"
          subtitle="Top (systolic) and bottom (diastolic) readings over time"
          unit="mmHg"
          labels={bpSeries.labels}
          series={[
            {
              label: 'Systolic',
              data: bpSeries.sys,
              borderColor: '#0284C7',
              backgroundColor: 'rgba(2, 132, 199, 0.10)',
            },
            {
              label: 'Diastolic',
              data: bpSeries.dia,
              borderColor: '#0B1E3B',
              backgroundColor: 'rgba(11, 30, 59, 0.08)',
            },
          ]}
          emptyMessage="Add blood pressure readings to see your 30-day chart."
          onAddRecord={() => onNavigate('add-record')}
        />
      </div>

      {/* Overall Summary, Recent Records & Active Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Latest Health Records & Activities */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33] lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0B1E3B] dark:text-white">
                Recent Health Records
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Total saved records: <span className="font-mono font-semibold">{d?.totalRecords ?? 0}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
            >
              See All Records
            </button>
          </div>

          {!d || d.recentRecords.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No health records added yet.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {d.recentRecords.map((rec) => {
                const metrics: string[] = [];
                if (rec.heart_rate !== null) metrics.push(`HR ${rec.heart_rate} BPM`);
                if (rec.systolic_bp !== null)
                  metrics.push(`BP ${rec.systolic_bp}/${rec.diastolic_bp}`);
                if (rec.blood_sugar !== null) metrics.push(`Sugar ${rec.blood_sugar} mg/dL`);
                if (rec.body_temp !== null) metrics.push(`Temp ${rec.body_temp} °C`);
                if (rec.weight_kg !== null) metrics.push(`Weight ${rec.weight_kg} kg`);

                return (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Activity className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                        <span className="font-mono">
                          #{rec.id} · {rec.measured_date} {rec.measured_time}
                        </span>
                        {rec.is_sample === 1 && (
                          <span className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400">
                            · Sample
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                        {metrics.join(' · ')}
                      </p>
                      {rec.notes && (
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {rec.notes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Alerts & Overall Summary */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33] lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#0B1E3B] dark:text-white">
                Health Alerts
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
              >
                View All Alerts
              </button>
            </div>

            {!d || d.activeAlerts.length === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <Bell className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2">All your saved health readings are inside your normal range.</p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {d.activeAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {alert.metric_type} ·{' '}
                        <span className="font-mono">{alert.recorded_value}</span>
                      </span>
                      <StatusLabel status={alert.severity} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {alert.message}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {alert.measured_date} {alert.measured_time} · Normal: {alert.threshold_range}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <strong>Important Note:</strong> You can change normal ranges in Health Alerts. This
            website is only for personal tracking. Please talk to a doctor about your health numbers.
          </div>
        </section>
      </div>
    </div>
  );
}
