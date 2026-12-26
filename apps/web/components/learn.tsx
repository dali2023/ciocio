import { CalendarDays, ChefHat, Clock } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { dateTime, duration, price, tr } from '@/lib/i18n';
import { getDict } from '@/lib/server';
import type { Content } from '@/lib/types';

export async function ContentCards({ items, locale: l, level: H = 'h2' }: { items: Content[]; locale: string; level?: 'h2' | 'h3' }) {
  const t = (await getDict(l)).learn;
  return <ul className="mt-9 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{items.map((x) => {
    const d = x.details ?? {}, course = x.type === 'COURSE', time = course ? d.durationMinutes : (d.prepMinutes ?? 0) + (d.cookMinutes ?? 0);
    return <li key={x.id}><Link href={`/${l}/${course ? 'formations' : 'recettes'}/${x.slug}`} className="group block">
      <span className="relative block aspect-[6/5] overflow-hidden rounded-2xl bg-photo">{x.image ? <Image src={x.image} alt="" fill sizes="(max-width:640px) 92vw, 26rem" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <span className="grid h-full place-items-center bg-brand"><span className="wordmark w-36 text-sun" /></span>}{course && d.full && <span className="absolute start-3 top-3 rounded-full bg-brand px-3 py-1 font-ui text-sm font-semibold text-cream">{t.full}</span>}</span>
      <H className="mt-4 font-display text-2xl group-hover:underline">{tr(x.title, l)}</H>
      <p className="mt-1 text-mute">{tr(x.excerpt, l)}</p>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[.95rem]">{course && <span className="flex items-center gap-2"><CalendarDays size={17} className="text-caramel" />{d.startsAt ? dateTime(d.startsAt, l) : t.dateSoon}</span>}{!!time && <span className="flex items-center gap-2"><Clock size={17} className="text-caramel" />{duration(time, l)}</span>}{course ? <strong className="num">{d.price != null ? price(d.price, l) : t.onRequest}</strong> : d.difficulty && <span className="flex items-center gap-2"><ChefHat size={17} className="text-caramel" />{t.levels[d.difficulty]}</span>}</p>
    </Link></li>;
  })}</ul>;
}
export const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-beige py-5 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[.95rem] text-mute">{k}</dt><dd className="font-ui font-semibold">{v}</dd></div>)}</dl>;
