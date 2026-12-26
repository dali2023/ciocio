'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { tr } from '@/lib/i18n';
import type { L10n, Promo } from '@/lib/types';
import { PromoCode } from './promo';
import { useStore } from './store';
export type BannerT = { id: string; title: L10n; subtitle: L10n; cta: L10n; link: string | null; image: string | null; festive?: boolean; promo?: Promo | null };
/** Étoiles dorées dans les coins libres de l'arche, jamais sur un texte. */
const SPARKS = [[3, 5, 6], [15, 1, 4], [1, 20, 4], [10, 13, 3], [91, 4, 6], [82, 0, 3], [96, 19, 4], [88, 12, 3]] as const;
const Sparks = () => <svg aria-hidden className="pointer-events-none absolute inset-0 size-full text-sun">{SPARKS.map(([x, y, s]) => <svg key={`${x}-${y}`} x={`${x}%`} y={`${y}%`} width={s * 5} height={s * 5} viewBox="0 0 20 20"><path fill="currentColor" d="M10 0c.8 6 3.2 9.2 10 10-6.8.8-9.2 4-10 10-.8-6-3.2-9.2-10-10C6.8 9.2 9.2 6 10 0z" /></svg>)}</svg>;
export function Hero({ banners }: { banners: BannerT[] }) {
  const { locale, t } = useStore(), [i, setI] = useState(0), b: BannerT = banners[i] ?? { id: '0', title: { fr: 'CIAO CIAO' }, subtitle: { fr: t.foot.tagline, ar: t.foot.tagline }, cta: null, link: null, image: '/images/hero-gateau.webp' }, img = b.image ?? '/images/hero-gateau.webp';
  const href = b.link ? (b.link.startsWith('/') && !/^\/(fr|ar)(\/|$)/.test(b.link) ? `/${locale}${b.link}` : b.link) : `/${locale}/carte`;
  return (
    <section className="on-dark overflow-hidden bg-brand text-cream"><div className="wrap grid items-end gap-10 pt-10 md:grid-cols-[1.05fr_1fr] md:gap-6 md:pt-6 lg:gap-16">
      <div className="self-center md:pb-20" aria-live="polite">
        <h1 className="text-[clamp(2.9rem,6.4vw,5.6rem)] leading-[1.02] tracking-[-.015em]">{tr(b.title, locale)}</h1>
        <p className="mt-6 max-w-md text-lg text-cream/90">{tr(b.subtitle, locale)}</p>
        {b.promo && <PromoCode key={b.id} promo={b.promo} />}
        <div className="mt-8 flex flex-wrap gap-3"><Link href={href} className="btn btn-sun">{tr(b.cta, locale) || t.nav.order}</Link><Link href={`/${locale}/reserver`} className="btn btn-line">{t.nav.book}</Link></div>
        {banners.length > 1 && <div className="mt-10 flex flex-wrap gap-3">{banners.map((x, j) => <button key={x.id} type="button" onClick={() => setI(j)} aria-pressed={j === i} aria-label={tr(x.title, locale)} className={`relative size-12 overflow-hidden rounded-full sm:size-16 border-2 transition-opacity ${j === i ? 'border-sun' : 'border-transparent opacity-65 hover:opacity-100'}`}>{x.image && <Image src={x.image} alt="" fill sizes="64px" className="object-cover" />}</button>)}</div>}
      </div>
      <div className="relative mx-auto w-full max-w-[34rem] md:self-end">{b.festive && <Sparks />}<div className="arch relative aspect-[5/6] overflow-hidden rounded-b-none bg-cocoa max-md:aspect-square"><Image key={img} src={img} alt={tr(b.title, locale)} fill preload quality={85} sizes="(max-width:768px) 92vw, 34rem" className="object-cover" /></div>
        <Image src="/images/logo.png" alt="" width={124} height={124} className="absolute bottom-6 start-[-1rem] size-24 rounded-full sm:size-31 md:start-[-3.5rem]" /></div>
    </div></section>
  );
}
