'use client';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { day, money } from '@/lib/i18n';
import type { Promo } from '@/lib/types';
import { useStore } from './store';
/** Repris par la page de commande pour préremplir le champ. */
export const PROMO_KEY = 'cc.promo';
export function PromoCode({ promo: p, bar }: { promo: Promo; bar?: boolean }) {
  const { locale: l, t } = useStore(), [done, setDone] = useState(false);
  const use = async () => { try { localStorage.setItem(PROMO_KEY, p.code); } catch { /* stockage refusé */ } await navigator.clipboard?.writeText(p.code).catch(() => {}); setDone(true); };
  const terms = [p.minCart > 0 && t.promo.min(money(p.minCart, l)), t.promo.until(day(p.endsAt, l)), p.maxDiscount && t.promo.max(money(p.maxDiscount, l))].filter(Boolean).join(l === 'ar' ? '، ' : ', ');
  return <div className={`flex flex-wrap items-center gap-x-5 gap-y-3 ${bar ? 'on-dark rounded-2xl bg-brand px-5 py-4 text-cream' : 'mt-7'}`}>
    <strong className="font-display text-4xl font-medium text-sun"><bdi dir="ltr">−{p.type === 'PERCENT' ? `${p.value} %` : money(p.value, l)}</bdi></strong>
    <button type="button" onClick={use} className="inline-flex min-h-11 items-center gap-2.5 rounded-xl border-2 border-dashed border-sun px-4 font-ui font-semibold hover:bg-sun hover:text-brand" aria-label={`${t.promo.copy} ${p.code}`}><bdi dir="ltr">{p.code}</bdi>{done ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}</button>
    <span className="basis-60 grow text-cream/90" role="status">{done ? t.promo.done : terms}</span>
  </div>;
}
