import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import Markdown from 'react-markdown';
import { tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get } from '@/lib/server';
import type { L10n } from '@/lib/types';
type P = { params: Promise<{ locale: string; slug: string[] }> };
type Page = { type: string; title: L10n; excerpt: L10n; body: L10n; image: string | null; seoDescription: L10n };
const load = (slug: string[]) => (slug.length === 1 ? get<Page>(`/content/pages/${encodeURIComponent(decodeURIComponent(slug[0]))}`) : Promise.resolve(null));
export async function generateMetadata({ params }: P): Promise<Metadata> { const { locale, slug } = await params, x = await load(slug); return x ? seo(locale, `/${slug[0]}`, tr(x.title, locale), tr(x.seoDescription ?? x.excerpt, locale), x.image) : {}; }
export default async function Cms({ params }: P) {
  const { locale, slug } = await params, x = await load(slug);
  if (!x) { const r = await get<{ to: string | null }>(`/content/redirect?path=${encodeURIComponent(`/${locale}/${slug.map(decodeURIComponent).join('/')}`)}`); if (r?.to) permanentRedirect(r.to); notFound(); }
  if (x.type === 'RECIPE' || x.type === 'COURSE') redirect(`/${locale}/${x.type === 'RECIPE' ? 'recettes' : 'formations'}/${slug[0]}`);
  return <article className="wrap max-w-3xl py-14"><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{tr(x.title, locale)}</h1>{x.excerpt && <p className="mt-5 text-xl text-mute">{tr(x.excerpt, locale)}</p>}{x.image && <div className="relative mt-9 aspect-[3/2] overflow-hidden rounded-2xl"><Image src={x.image} alt="" fill sizes="48rem" className="object-cover" /></div>}<div className="prose-cc mt-8 text-lg"><Markdown>{tr(x.body, locale)}</Markdown></div></article>;
}
