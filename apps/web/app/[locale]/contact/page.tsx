import { tr } from '@/lib/i18n';
import type { Metadata } from 'next'; import { ContactForm } from '@/components/contact-form';
import { getSettings, getDict, pageSeo } from '@/lib/server';
import { ExtraBlocks } from '@/components/blocks';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params, t = await getDict(locale); return pageSeo(locale, 'contact', t.contact.title, t.contact.intro); };
export default async function Page({ params }: P) { const { locale } = await params, t = await getDict(locale), s = await getSettings(); return <><div className="wrap grid gap-12 py-12 lg:grid-cols-[1fr_1.3fr] lg:gap-20"><div><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{t.contact.title}</h1><p className="mt-4 text-lg">{t.contact.intro}</p><address className="mt-8 space-y-2 text-lg not-italic"><p><bdi dir="ltr">{s.address}</bdi></p>{s.phone && <p><a className="link" dir="ltr" href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a></p>}{s.email && <p><a className="link" href={`mailto:${s.email}`}>{s.email}</a></p>}<p className="text-base text-mute">{tr(s.hours, locale) || t.contact.hours}</p></address></div><ContactForm /></div><ExtraBlocks page="contact" locale={locale} /></>; }
