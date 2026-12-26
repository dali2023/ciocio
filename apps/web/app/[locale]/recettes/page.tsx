import type { Metadata } from 'next';
import { ContentCards } from '@/components/learn';
import { getRecipes, getDict, pageSeo } from '@/lib/server';
import { ExtraBlocks } from '@/components/blocks';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params, t = (await getDict(locale)).learn; return pageSeo(locale, 'recettes', t.recipesTitle, t.recipesIntro); };
export default async function Page({ params }: P) {
  const { locale } = await params, t = (await getDict(locale)).learn, items = await getRecipes();
  return <><div className="wrap py-12"><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{t.recipesTitle}</h1><p className="mt-4 max-w-2xl text-lg">{t.recipesIntro}</p>{items.length ? <ContentCards items={items} locale={locale} /> : <p className="mt-10 text-lg text-mute">{t.noRecipes}</p>}</div><ExtraBlocks page="recettes" locale={locale} /></>;
}
