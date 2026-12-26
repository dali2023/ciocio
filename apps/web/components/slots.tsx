'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { dayLabel, today } from '@/lib/i18n';
import { useStore } from './store';
import { Notice } from './ui';
export function SlotPicker({ restaurantId, service, days, party, value, onChange, allowAsap }: { restaurantId: string; service: string; days: number; party?: number; value: string | null; onChange: (v: string | null) => void; allowAsap?: boolean }) {
  const { t, locale } = useStore(), [date, setDate] = useState(today()), [data, setData] = useState<{ asap: string | null; slots: { start: string; label: string; available: boolean }[] } | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0), [later, setLater] = useState(!allowAsap);
  useEffect(() => { let on = true; setData(null); setErr(''); api(`/availability/slots?restaurantId=${restaurantId}&service=${service}&date=${date}${party ? `&partySize=${party}` : ''}`).then((d) => { if (!on) return; setData(d); if (allowAsap && !d.asap) setLater(true); }).catch((e) => on && setErr(e.message)); return () => { on = false; }; }, [restaurantId, service, date, party, n, allowAsap]);
  useEffect(() => { if (allowAsap && data) onChange(!later && data.asap ? 'asap' : null); /* eslint-disable-next-line */ }, [later, data]);
  const list = Array.from({ length: Math.min(days, 13) + 1 }, (_, i) => today(i));
  return <div>
    {allowAsap && data?.asap && <div className="mb-5 flex flex-wrap gap-2"><button type="button" className="choice font-ui font-semibold" aria-pressed={!later} onClick={() => setLater(false)}>{t.check.asap}</button><button type="button" className="choice font-ui font-semibold" aria-pressed={later} onClick={() => setLater(true)}>{t.check.later}</button></div>}
    {later && <><div className="flex items-end gap-2 overflow-x-auto pb-3 [scrollbar-width:thin]">{list.map((d) => <button key={d} type="button" className="choice shrink-0 font-ui text-[.95rem] font-semibold first-letter:uppercase" aria-pressed={d === date} onClick={() => { onChange(null); setDate(d); }}>{dayLabel(d, locale)}</button>)}{days > 13 && <input aria-label={t.book.date} type="date" className="input !w-auto shrink-0" min={today()} max={today(days)} value={date} onChange={(e) => { if (e.target.value) { onChange(null); setDate(e.target.value); } }} />}</div>
      {err ? <Notice tone="bad">{err} <button type="button" className="link" onClick={() => setN(n + 1)}>{t.common.retry}</button></Notice> : !data ? <div className="skeleton mt-2 h-24" /> : !data.slots.some((s) => s.available) ? <p className="py-3 text-mute">{party ? t.book.noSlots : t.check.noSlots}</p> : <div role="group" aria-label={t.book.time} className="mt-2 grid max-h-64 grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2 overflow-y-auto p-0.5">{data.slots.map((s) => <button key={s.start} type="button" disabled={!s.available} aria-pressed={value === s.start} onClick={() => onChange(s.start)} className="choice num !px-1 text-center">{s.label}</button>)}</div>}</>}
  </div>;
}
