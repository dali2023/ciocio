import type { Metadata } from 'next';
export const seo = (locale: string, path: string, title?: string, description?: string, image?: string | null): Metadata => ({ ...(title ? { title } : {}), ...(description ? { description } : {}), alternates: { canonical: `/${locale}${path}`, languages: { fr: `/fr${path}`, ar: `/ar${path}`, 'x-default': `/fr${path}` } }, ...(image ? { openGraph: { images: [image] } } : {}) });
export const PRIVATE: Metadata = { robots: { index: false, follow: false } };
