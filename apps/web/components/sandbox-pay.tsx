'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Notice } from './ui';
export function SandboxPay({ reference, back }: { reference: string; back: string }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (result: string) => { setBusy(true); setErr(''); try { await api(`/payments/sandbox/${reference}`, { body: { result } }); const u = new URL(back, location.origin); location.href = u.origin === location.origin ? u.href : '/'; } catch (e: any) { setErr(e.message); setBusy(false); } };
  return <div className="wrap max-w-lg py-20"><h1 className="text-4xl">Paiement simulé</h1><p className="mt-4">Cette page remplace la banque pendant la recette. Aucune carte n’est demandée et aucun montant n’est débité.</p>{err && <div className="mt-5"><Notice tone="bad">{err}</Notice></div>}<div className="mt-8 flex flex-wrap gap-3"><button className="btn btn-primary" disabled={busy} onClick={() => go('captured')}>Accepter le paiement</button><button className="btn btn-line" disabled={busy} onClick={() => go('failed')}>Refuser le paiement</button></div></div>;
}
