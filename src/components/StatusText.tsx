import { AlertTriangle, Ban, CheckCircle2, Clock } from 'lucide-react';
import type { CertificateStatus } from '../shared/types';

export function StatusText({ status, className = '' }: { status: CertificateStatus; className?: string }) {
  if (status === 'VALID') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-800 ${className}`}>
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>VALID</span>
      </span>
    );
  }
  if (status === 'EXPIRED') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber-800 ${className}`}>
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>EXPIRED</span>
      </span>
    );
  }
  if (status === 'SUSPENDED') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-orange-800 ${className}`}>
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>SUSPENDED</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-red-800 ${className}`}>
      <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>REVOKED</span>
    </span>
  );
}
