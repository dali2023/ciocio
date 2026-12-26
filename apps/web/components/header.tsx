'use client';
import { Menu, ShoppingBag, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useStore } from './store';

/** Recettes et formations n'apparaissent que lorsqu'il y a quelque chose à montrer. */
export function Header({ recipes, courses }: { recipes: boolean; courses: boolean }) {
  const { locale, t, count, customer } = useStore(), path = usePathname(), [open, setOpen] = useState(false), p = `/${locale}`;
  const other = locale === 'ar' ? 'fr' : 'ar', switched = path.replace(/^\/(fr|ar)/, `/${other}`);
  useEffect(() => setOpen(false), [path]);
  const links = [['/carte', t.nav.menu], ['/restaurants', t.nav.shops], ['/reserver', t.nav.book], ...(recipes ? [['/recettes', t.nav.recipes]] : []), ...(courses ? [['/formations', t.nav.courses]] : []), ['/notre-histoire', t.nav.story], ['/contact', t.nav.contact]];
  const on = (h: string) => path.startsWith(p + h);
  return (
    <header className="on-dark sticky top-0 z-40 bg-brand text-cream">
      <div className="wrap flex h-[4.5rem] items-center gap-3 lg:gap-8">
        <button type="button" className="-ms-2 grid size-11 place-items-center lg:hidden" aria-expanded={open} aria-controls="menu-mobile" aria-label={open ? t.nav.close : t.nav.open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        <Link href={p} aria-label="CIAO CIAO" className="text-sun"><span className="wordmark w-32 sm:w-36" /></Link>
        <nav aria-label="Principal" className="hidden flex-1 lg:block"><ul className="flex gap-4 whitespace-nowrap font-ui text-[.9rem] font-medium xl:gap-7 xl:text-[.94rem]">{links.map(([h, l]) => <li key={h} className={h === '/notre-histoire' && recipes && courses ? 'hidden xl:block' : ''}><Link href={p + h} aria-current={on(h) ? 'page' : undefined} className={`border-b-2 py-2 hover:border-sun ${on(h) ? 'border-sun' : 'border-transparent'}`}>{l}</Link></li>)}</ul></nav>
        <div className="ms-auto flex items-center gap-1 sm:gap-2">
          <a href={switched} lang={other} hrefLang={other} onClick={() => { document.cookie = `locale=${other};path=/;max-age=31536000;samesite=lax`; }} className="hidden min-h-11 items-center px-3 font-ui text-sm font-medium hover:text-sun sm:flex">{t.nav.other}</a>
          <Link href={`${p}/compte`} aria-label={t.nav.account} className="relative grid size-11 place-items-center rounded-full hover:bg-white/10"><UserRound size={22} />{customer && <span className="absolute end-2 top-2 size-2 rounded-full bg-sun" />}</Link>
          <Link href={`${p}/panier`} aria-label={`${t.nav.cart} (${count})`} className="relative grid size-11 place-items-center rounded-full hover:bg-white/10"><ShoppingBag size={22} />{count > 0 && <span className="num absolute end-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-sun px-1 font-ui text-xs font-bold text-brand">{count}</span>}</Link>
          <Link href={`${p}/carte`} className="btn btn-sun btn-sm ms-2 hidden md:inline-flex">{t.nav.order}</Link>
        </div>
      </div>
      {open && <nav id="menu-mobile" aria-label="Mobile" className="border-t border-white/15 lg:hidden"><ul className="wrap py-3 font-ui text-lg">{links.map(([h, l]) => <li key={h}><Link href={p + h} className="block py-3" aria-current={on(h) ? 'page' : undefined}>{l}</Link></li>)}<li><a href={switched} lang={other} className="block py-3 text-sun">{t.nav.other}</a></li></ul></nav>}
    </header>
  );
}
