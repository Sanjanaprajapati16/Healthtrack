import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ClipboardList,
  Edit2,
  Eye,
  PlusCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { HealthRecord } from '../types';
import { ConfirmDialog } from './ConfirmDialog';

interface HealthHistoryViewProps {
  records: HealthRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onEditRecord: (record: HealthRecord) => void;
  onAddRecord: () => void;
  onDeleted: () => void;
}

type TypeFilter =
  | 'all'
  | 'heart_rate'
  | 'blood_pressure'
  | 'blood_sugar'
  | 'body_temp'
  | 'weight';

function describeRecordType(r: HealthRecord): string {
  const types: string[] = [];
  if (r.heart_rate !== null) types.push('Heart Rate');
  if (r.systolic_bp !== null) types.push('Blood Pressure');
  if (r.blood_sugar !== null) types.push('Blood Sugar');
  if (r.body_temp !== null) types.push('Body Temp');
  if (r.weight_kg !== null) types.push('Weight');
  if (types.length > 2) return `Vitals Panel (${types.length})`;
  return types.join(' & ') || 'Measurement';
}

function formatRecordValues(r: HealthRecord): string {
  const parts: string[] = [];
  if (r.heart_rate !== null) parts.push(`HR: ${r.heart_rate} BPM`);
  if (r.systolic_bp !== null) parts.push(`BP: ${r.systolic_bp}/${r.diastolic_bp} mmHg`);
  if (r.blood_sugar !== null) parts.push(`Sugar: ${r.blood_sugar} mg/dL`);
  if (r.body_temp !== null) parts.push(`Temp: ${r.body_temp} °C`);
  if (r.weight_kg !== null) parts.push(`Weight: ${r.weight_kg} kg`);
  return parts.join(' · ');
}

export function HealthHistoryView({
  records,
  searchQuery,
  onSearchChange,
  onEditRecord,
  onAddRecord,
  onDeleted,
}: HealthHistoryViewProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const [viewingRecord, setViewingRecord] = useState<HealthRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HealthRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = records.filter((r) => {
      if (typeFilter === 'heart_rate' && r.heart_rate === null) return false;
      if (
        typeFilter === 'blood_pressure' &&
        (r.systolic_bp === null || r.diastolic_bp === null)
      )
        return false;
      if (typeFilter === 'blood_sugar' && r.blood_sugar === null) return false;
      if (typeFilter === 'body_temp' && r.body_temp === null) return false;
      if (typeFilter === 'weight' && r.weight_kg === null) return false;

      if (startDate && r.measured_date < startDate) return false;
      if (endDate && r.measured_date > endDate) return false;

      if (q) {
        const hay = `${r.id} ${describeRecordType(r)} ${formatRecordValues(r)} ${r.measured_date} ${r.measured_time} ${r.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const cmp = `${a.measured_date} ${a.measured_time}`.localeCompare(
        `${b.measured_date} ${b.measured_time}`
      );
      if (cmp !== 0) return sortOrder === 'newest' ? -cmp : cmp;
      return sortOrder === 'newest' ? b.id - a.id : a.id - b.id;
    });

    return list;
  }, [records, typeFilter, startDate, endDate, searchQuery, sortOrder]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(`/api/records/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
            Previous Health Records
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Search, filter, view, edit, or delete your saved health records.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddRecord}
          className="inline-flex w-fit items-center gap-2 whitespace-nowrap rounded-lg bg-[#0B1E3B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132E59] dark:bg-cyan-600 dark:hover:bg-cyan-500"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Add Health Record</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#101D33] md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search ID, values, notes..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            aria-label="Filter by measurement type"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">All Types</option>
            <option value="heart_rate">Heart Rate (BPM)</option>
            <option value="blood_pressure">Blood Pressure (mmHg)</option>
            <option value="blood_sugar">Blood Sugar (mg/dL)</option>
            <option value="body_temp">Body Temperature (°C)</option>
            <option value="weight">Weight (kg)</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Start date"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="md:col-span-1">
          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
            title={`Sort: ${sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}`}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>{sortOrder === 'newest' ? 'New' : 'Old'}</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#101D33]">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <ClipboardList className="h-10 w-10 text-slate-400" />
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
              No health records found
            </h3>
            <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
              {records.length === 0
                ? 'Add your first health record to start building your history.'
                : 'No records match your search or date filter. Try clearing the filters.'}
            </p>
            {records.length === 0 ? (
              <button
                type="button"
                onClick={onAddRecord}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132E59] dark:bg-cyan-600"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Add First Record</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setTypeFilter('all');
                  setStartDate('');
                  setEndDate('');
                }}
                className="mt-4 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Saved Values</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((rec) => (
                  <tr
                    key={rec.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      #{rec.id}
                      {rec.is_sample === 1 && (
                        <span className="ml-1.5 text-[11px] font-normal text-cyan-700 dark:text-cyan-400">
                          (Sample)
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-900 dark:text-slate-100">
                      {describeRecordType(rec)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                      {formatRecordValues(rec)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {rec.measured_date}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {rec.measured_time}
                    </td>
                    <td className="max-w-52 truncate px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {rec.notes || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingRecord(rec)}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-cyan-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-cyan-400"
                          aria-label={`View record ${rec.id}`}
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditRecord(rec)}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                          aria-label={`Edit record ${rec.id}`}
                          title="Edit Record"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          aria-label={`Delete record ${rec.id}`}
                          title="Delete Record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Detail Modal */}
      {viewingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#101D33]">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0B1E3B] dark:text-white">
                  Health Record #{viewingRecord.id}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  Measured on {viewingRecord.measured_date} at {viewingRecord.measured_time}
                  {viewingRecord.is_sample === 1 ? ' · Sample Demonstration Entry' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                <span className="text-xs text-slate-500 dark:text-slate-400">Heart Rate</span>
                <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                  {viewingRecord.heart_rate !== null ? `${viewingRecord.heart_rate} BPM` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                <span className="text-xs text-slate-500 dark:text-slate-400">Blood Pressure</span>
                <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                  {viewingRecord.systolic_bp !== null
                    ? `${viewingRecord.systolic_bp}/${viewingRecord.diastolic_bp} mmHg`
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                <span className="text-xs text-slate-500 dark:text-slate-400">Blood Sugar</span>
                <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                  {viewingRecord.blood_sugar !== null ? `${viewingRecord.blood_sugar} mg/dL` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                <span className="text-xs text-slate-500 dark:text-slate-400">Body Temperature</span>
                <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                  {viewingRecord.body_temp !== null ? `${viewingRecord.body_temp} °C` : '—'}
                </p>
              </div>
              <div className="col-span-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                <span className="text-xs text-slate-500 dark:text-slate-400">Weight</span>
                <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                  {viewingRecord.weight_kg !== null ? `${viewingRecord.weight_kg} kg` : '—'}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Notes</span>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                {viewingRecord.notes || 'No additional notes recorded.'}
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  const rec = viewingRecord;
                  setViewingRecord(null);
                  onEditRecord(rec);
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Edit Record
              </button>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="rounded-lg bg-[#0B1E3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132E59] dark:bg-cyan-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Health Record"
        description={`Are you sure you want to delete record #${deleteTarget?.id ?? ''}? Any health alerts linked to this record will also be removed.`}
        confirmLabel="Delete Record"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
