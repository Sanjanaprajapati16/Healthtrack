import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { SeverityLevel } from '../types';

export function StatusLabel({ status }: { status: SeverityLevel }) {
  if (status === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Warning</span>
      </span>
    );
  }
  if (status === 'Attention Required') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>Attention Required</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      <span>Normal</span>
    </span>
  );
}
