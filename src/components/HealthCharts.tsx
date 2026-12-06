import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { Calendar, PlusCircle, TrendingUp } from 'lucide-react';
import { useTheme } from '../lib/theme';
import type { HealthRecord } from '../types';

export type RangeFilter = '7' | '30' | '90' | '180' | 'all';

interface ChartSeries {
  label: string;
  data: Array<number | null>;
  borderColor: string;
  backgroundColor: string;
}

interface LineChartCardProps {
  title: string;
  subtitle: string;
  unit: string;
  labels: string[];
  series: ChartSeries[];
  emptyMessage: string;
  onAddRecord?: () => void;
  chartId?: string;
}

export function formatShortDate(dateStr: string, timeStr?: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const formatted = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return timeStr ? `${formatted} ${timeStr}` : formatted;
}

export function filterRecordsByDays(records: HealthRecord[], range: RangeFilter): HealthRecord[] {
  const sorted = [...records].sort((a, b) => {
    const dtA = `${a.measured_date} ${a.measured_time}`;
    const dtB = `${b.measured_date} ${b.measured_time}`;
    return dtA.localeCompare(dtB);
  });

  if (range === 'all') return sorted;

  const days = Number(range);
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - days);

  return sorted.filter((r) => {
    const [y, m, d] = r.measured_date.split('-').map(Number);
    const recDate = new Date(y, (m || 1) - 1, d || 1);
    return recDate >= cutoff;
  });
}

export function LineChartCard({
  title,
  subtitle,
  unit,
  labels,
  series,
  emptyMessage,
  onAddRecord,
  chartId,
}: LineChartCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);
  const { theme } = useTheme();

  const hasData = series.some((s) => s.data.some((v) => v !== null));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasData) {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
      return;
    }

    const isDark = theme === 'dark';
    const textColor = isDark ? '#CBD5E1' : '#475569';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
    const tooltipBg = isDark ? '#0B1E3B' : '#0F172A';

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    chartInstanceRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: series.map((s) => ({
          label: s.label,
          data: s.data,
          borderColor: s.borderColor,
          backgroundColor: s.backgroundColor,
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointHoverRadius: 6,
          tension: 0.3,
          fill: series.length === 1,
          spanGaps: true,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: series.length > 1,
            labels: {
              color: textColor,
              usePointStyle: true,
              boxWidth: 8,
              font: { family: "'DM Sans', sans-serif", size: 12 },
            },
          },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: '#F8FAFC',
            bodyColor: '#E2E8F0',
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (ctx) => {
                const val = ctx.parsed.y;
                return val === null ? '' : `${ctx.dataset.label}: ${val} ${unit}`;
              },
            },
          },
        },
        scales: {
          x: {
            ticks: {
              color: textColor,
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 7,
              font: { family: "'JetBrains Mono', monospace", size: 11 },
            },
            grid: { display: false },
          },
          y: {
            ticks: {
              color: textColor,
              font: { family: "'JetBrains Mono', monospace", size: 11 },
            },
            grid: { color: gridColor },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [labels, series, theme, unit, hasData]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors duration-200 dark:border-slate-800 dark:bg-[#101D33]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#0B1E3B] dark:text-white">
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
          {unit}
        </span>
      </div>

      {hasData ? (
        <div className="h-64 w-full">
          <canvas ref={canvasRef} data-chart-id={chartId} />
        </div>
      ) : (
        <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center dark:border-slate-800 dark:bg-slate-900/40">
          <TrendingUp className="h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            {emptyMessage}
          </p>
          {onAddRecord && (
            <button
              type="button"
              onClick={onAddRecord}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#132E59] dark:bg-cyan-600 dark:hover:bg-cyan-500"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Add Health Record</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface TrendsAnalyticsViewProps {
  records: HealthRecord[];
  onAddRecord: () => void;
}

export function TrendsAnalyticsView({ records, onAddRecord }: TrendsAnalyticsViewProps) {
  const [range, setRange] = useState<RangeFilter>('30');

  const filtered = useMemo(() => filterRecordsByDays(records, range), [records, range]);
  const hasSample = useMemo(() => filtered.some((r) => r.is_sample === 1), [filtered]);

  const buildSeriesData = (
    selector: (r: HealthRecord) => number | null
  ): { labels: string[]; values: number[] } => {
    const pts = filtered.filter((r) => selector(r) !== null);
    return {
      labels: pts.map((r) => formatShortDate(r.measured_date, r.measured_time)),
      values: pts.map((r) => selector(r) as number),
    };
  };

  const hrPts = useMemo(() => buildSeriesData((r) => r.heart_rate), [filtered]);
  const sugarPts = useMemo(() => buildSeriesData((r) => r.blood_sugar), [filtered]);
  const tempPts = useMemo(() => buildSeriesData((r) => r.body_temp), [filtered]);
  const weightPts = useMemo(() => buildSeriesData((r) => r.weight_kg), [filtered]);

  const bpPts = useMemo(() => {
    const pts = filtered.filter((r) => r.systolic_bp !== null && r.diastolic_bp !== null);
    return {
      labels: pts.map((r) => formatShortDate(r.measured_date, r.measured_time)),
      sys: pts.map((r) => r.systolic_bp as number),
      dia: pts.map((r) => r.diastolic_bp as number),
    };
  }, [filtered]);

  const rangeOptions: Array<{ id: RangeFilter; label: string }> = [
    { id: '7', label: '7 Days' },
    { id: '30', label: '30 Days' },
    { id: '90', label: '3 Months' },
    { id: '180', label: '6 Months' },
    { id: 'all', label: 'All Time' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Date Filter */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
            Health Reports
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Easy-to-read charts made from your saved health records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#101D33]">
          <Calendar className="ml-2 mr-1 hidden h-4 w-4 text-slate-400 sm:block" />
          {rangeOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                range === opt.id
                  ? 'bg-[#0B1E3B] text-white dark:bg-cyan-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {hasSample && (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50/70 px-4 py-2.5 text-xs text-cyan-900 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-200">
          Note: These charts include clearly marked sample records along with your own saved entries.
        </div>
      )}

      {/* 5 Interactive Chart.js Graphs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <LineChartCard
          title="Heart Rate Chart"
          subtitle="How your heart rate changed over time"
          unit="BPM"
          labels={hrPts.labels}
          series={[
            {
              label: 'Heart Rate',
              data: hrPts.values,
              borderColor: '#0891B2',
              backgroundColor: 'rgba(8, 145, 178, 0.12)',
            },
          ]}
          emptyMessage="No heart rate records found for this time period."
          onAddRecord={onAddRecord}
          chartId="heart-rate"
        />

        <LineChartCard
          title="Blood Pressure Chart"
          subtitle="Top (systolic) and bottom (diastolic) readings over time"
          unit="mmHg"
          labels={bpPts.labels}
          series={[
            {
              label: 'Systolic',
              data: bpPts.sys,
              borderColor: '#0284C7',
              backgroundColor: 'rgba(2, 132, 199, 0.10)',
            },
            {
              label: 'Diastolic',
              data: bpPts.dia,
              borderColor: '#0B1E3B',
              backgroundColor: 'rgba(11, 30, 59, 0.08)',
            },
          ]}
          emptyMessage="No blood pressure records found for this time period."
          onAddRecord={onAddRecord}
          chartId="blood-pressure"
        />

        <LineChartCard
          title="Blood Sugar Chart"
          subtitle="Your blood sugar readings over time"
          unit="mg/dL"
          labels={sugarPts.labels}
          series={[
            {
              label: 'Blood Sugar',
              data: sugarPts.values,
              borderColor: '#0D9488',
              backgroundColor: 'rgba(13, 148, 136, 0.12)',
            },
          ]}
          emptyMessage="No blood sugar records found for this time period."
          onAddRecord={onAddRecord}
          chartId="blood-sugar"
        />

        <LineChartCard
          title="Body Temperature Chart"
          subtitle="Your body temperature changes in °C"
          unit="°C"
          labels={tempPts.labels}
          series={[
            {
              label: 'Temperature',
              data: tempPts.values,
              borderColor: '#D97706',
              backgroundColor: 'rgba(217, 119, 6, 0.12)',
            },
          ]}
          emptyMessage="No body temperature records found for this time period."
          onAddRecord={onAddRecord}
          chartId="body-temp"
        />

        <div className="lg:col-span-2">
          <LineChartCard
            title="Weight Chart"
            subtitle="Your body weight changes in kilograms"
            unit="kg"
            labels={weightPts.labels}
            series={[
              {
                label: 'Weight',
                data: weightPts.values,
                borderColor: '#2563EB',
                backgroundColor: 'rgba(37, 99, 235, 0.10)',
              },
            ]}
            emptyMessage="No weight records found for this time period."
            onAddRecord={onAddRecord}
            chartId="weight"
          />
        </div>
      </div>
    </div>
  );
}
