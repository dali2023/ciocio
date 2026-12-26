import '../fonts.css'; import '../globals.css';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Footer } from '@/components/footer';
import { Header } from '@/components/header';
import { Pwa } from '@/components/pwa';
import { StoreProvider } from '@/components/store';
import { dict, isLocale } from '@/lib/i18n';
import { getCourses, getRecipes, getRestaurants, getSettings, siteUrl } from '@/lib/server';

export const viewport: Viewport = { themeColor: '#3e2e2c', width: 'device-width', initialScale: 1 };
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params, t = dict(locale), title = locale === 'ar' ? 'CIAO CIAO – كرواسون ومرطبات في صفاقس' : 'CIAO CIAO – Croissanterie et pâtisserie à Sfax depuis 1997';
  return { metadataBase: new URL(siteUrl), title: { default: title, template: '%s | CIAO CIAO' }, description: t.foot.tagline, icons: { icon: '/icons/favicon-48.png', apple: '/icons/apple-touch-icon.png' }, manifest: '/manifest.webmanifest', openGraph: { siteName: 'CIAO CIAO', type: 'website', locale: locale === 'ar' ? 'ar_TN' : 'fr_TN', images: ['/images/hero-gateau.webp'] } };
}
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  await connection();
  const { locale } = await params; if (!isLocale(locale)) notFound();
  const [restaurants, settings, recipes, courses] = await Promise.all([getRestaurants(), getSettings(), getRecipes(), getCourses()]), t = dict(locale);
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}><body>
      <a href="#contenu" className="sr-only z-50 rounded bg-sun px-4 py-2 text-brand focus:not-sr-only focus:fixed focus:start-4 focus:top-4">{t.nav.skip}</a>
      <StoreProvider locale={locale} restaurants={restaurants}>
        {settings.demo && <p className="bg-sun px-4 py-1.5 text-center text-[.85rem] text-brand">{t.common.demo}</p>}
        <Header recipes={recipes.length > 0} courses={courses.length > 0} /><main id="contenu" className="min-h-[60dvh]">{children}</main><Footer locale={locale} settings={settings} recipes={recipes.length > 0} courses={courses.length > 0} /><Pwa />
      </StoreProvider>
    </body></html>
  );
}
