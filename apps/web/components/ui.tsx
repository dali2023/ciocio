'use client';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export function Field({ label, hint, error, children }: { label: React.ReactNode; hint?: string; error?: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}{hint && <em className="ms-1.5 font-normal not-italic text-mute">({hint})</em>}</span>{children}{error && <small className="text-sm text-bad">{error}</small>}</label>;
}
export function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'bad' | 'ok'; children: React.ReactNode }) {
  const c = { warn: 'bg-warnbg text-warn', bad: 'bg-badbg text-bad', ok: 'bg-okbg text-ok' }[tone];
  return <div role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-[.95rem] ${c}`}>{children}</div>;
}
const TONE: Record<string, string> = { PENDING: 'warn', PENDING_ACCEPTANCE: 'warn', SUBMITTED: 'warn', REFUND_PENDING: 'warn', INITIATED: 'warn', ACCEPTED: 'info', PREPARING: 'info', OUT_FOR_DELIVERY: 'info', READY_FOR_PICKUP: 'ok', CONFIRMED: 'ok', COMPLETED: 'ok', CAPTURED: 'ok', REJECTED: 'bad', CANCELLED: 'bad', FAILED: 'bad', NO_SHOW: 'bad', NEW: 'warn', OPEN: 'info', WAITING: 'info', RESOLVED: 'ok', URGENT: 'bad', HIGH: 'warn', NORMAL: 'info', LOW: 'info', CANCELLED_BY_CUSTOMER: 'bad', CANCELLED_BY_RESTAURANT: 'bad' };
export function Badge({ status, label }: { status: string; label: string }) {
  const c = { warn: 'bg-warnbg text-warn', ok: 'bg-okbg text-ok', bad: 'bg-badbg text-bad', info: 'bg-sand text-cocoa' }[TONE[status] ?? 'info'];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 font-ui text-[.8rem] font-semibold leading-tight ${c}`}>{label}</span>;
}
export function Dialog({ open, onClose, title, children, wide, closeLabel = 'Fermer' }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean; closeLabel?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title} className={`m-auto max-h-[92dvh] w-[min(100%-1.5rem,var(--w))] rounded-2xl bg-white p-0 text-ink backdrop:bg-ink/55`} style={{ ['--w' as string]: wide ? '58rem' : '34rem' }}>
    {open && <div className="p-5 sm:p-7"><div className="mb-5 flex items-start justify-between gap-4"><h2 className="text-2xl">{title}</h2><button type="button" onClick={onClose} aria-label={closeLabel} className="-m-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-cream"><X size={22} /></button></div>{children}</div>}
  </dialog>;
}
export function Stepper({ value, onChange, min = 1, max = 50, less, more, disabled }: { value: number; onChange: (n: number) => void; min?: number; max?: number; less: string; more: string; disabled?: boolean }) {
  const b = 'grid size-11 place-items-center rounded-full text-xl hover:bg-sand disabled:opacity-40';
  return <div className="inline-flex items-center rounded-full border border-beige bg-white"><button type="button" className={b} aria-label={less} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>−</button><output className="num min-w-8 text-center font-ui font-semibold">{value}</output><button type="button" className={b} aria-label={more} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>+</button></div>;
}
