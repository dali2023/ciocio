import '../fonts.css'; import '../globals.css';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Footer } from '@/components/footer';
import { Header } from '@/components/header';
import { Pwa } from '@/components/pwa';
import { StoreProvider } from '@/components/store';
import { isLocale, tr } from '@/lib/i18n';
import { DEFAULT_THEME, links, themeVars } from '@/lib/site';
import { getCourses, getRecipes, getRestaurants, getSettings, siteUrl, getDict, getMenus, getTheme } from '@/lib/server';

export const generateViewport = async (): Promise<Viewport> => ({ themeColor: (await getTheme()).brand!, width: 'device-width', initialScale: 1 });
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params, [t, s, theme] = await Promise.all([getDict(locale), getSettings(), getTheme()]), title = tr(s.seoTitle, locale) || (locale === 'ar' ? 'CIAO CIAO – كرواسون ومرطبات في صفاقس' : 'CIAO CIAO – Croissanterie et pâtisserie à Sfax depuis 1997'), own = theme.icon !== DEFAULT_THEME.icon;
  return { metadataBase: new URL(siteUrl), title: { default: title, template: '%s | CIAO CIAO' }, description: tr(s.seoDescription, locale) || t.foot.tagline, icons: { icon: own ? theme.icon! : '/icons/favicon-48.png', apple: own ? theme.icon! : '/icons/apple-touch-icon.png' }, manifest: '/manifest.webmanifest', openGraph: { siteName: 'CIAO CIAO', type: 'website', locale: locale === 'ar' ? 'ar_TN' : 'fr_TN', images: [s.shareImage || '/images/hero-gateau.webp'] } };
}
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  await connection();
  const { locale } = await params; if (!isLocale(locale)) notFound();
  const [restaurants, settings, recipes, courses, t, theme, menus] = await Promise.all([getRestaurants(), getSettings(), getRecipes(), getCourses(), getDict(locale), getTheme(), getMenus()]), has = { recipes: recipes.length > 0, courses: courses.length > 0 };
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} style={themeVars(theme)}><body>
      <a href="#contenu" className="sr-only z-50 rounded bg-sun px-4 py-2 text-brand focus:not-sr-only focus:fixed focus:start-4 focus:top-4">{t.nav.skip}</a>
      <StoreProvider locale={locale} restaurants={restaurants} texts={settings.texts?.[locale]} images={{ badge: theme.badge!, cover: settings.shareImage || '/images/hero-gateau.webp' }}>
        {settings.demo && <p className="bg-sun px-4 py-1.5 text-center text-[.85rem] text-brand">{t.common.demo}</p>}
        <Header links={links(menus.header, locale, has)} /><main id="contenu" className="min-h-[60dvh]">{children}</main><Footer locale={locale} settings={settings} has={has} /><Pwa />
      </StoreProvider>
    </body></html>
  );
}
