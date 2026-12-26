import { NextRequest, NextResponse } from 'next/server';
/** Choix de langue à la racine ; les pages publiques portent toujours leur préfixe. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/') {
    const ar = /^ar\b/i.test(req.headers.get('accept-language') ?? '');
    return NextResponse.redirect(new URL(`/${req.cookies.get('locale')?.value === 'ar' || (ar && !req.cookies.get('locale')) ? 'ar' : 'fr'}`, req.url));
  }
  const headers = new Headers(req.headers); headers.set('x-path', pathname);
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ['/((?!_next|api|media|images|icons|sw.js|manifest.webmanifest|offline.html|robots.txt|sitemap.xml).*)'] };
