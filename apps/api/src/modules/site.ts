import { plainToInstance, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, validateSync, ValidateIf, ValidateNested } from 'class-validator';
import { EntityManager, In } from 'typeorm';
import { I18nDto } from '../common/dto';
import { bad } from '../common/errors';
import { SiteSetting } from '../entities';
import { TEMPLATES } from './notify';

/** Présentation du site, modifiable dans le back-office. Une rubrique absente garde la valeur d'origine du site. */
export const SECTIONS = ['site', 'theme', 'home', 'menus', 'pages', 'texts', 'messages'] as const;
export type Section = (typeof SECTIONS)[number];
export const HOME_BLOCKS = ['services', 'universe', 'featured', 'story', 'occasions', 'shops', 'recipes', 'courses', 'reviews', 'news'];

const Opt = () => ValidateIf((_, v) => v !== undefined && v !== null && v !== '');
const L10n = () => (t: object, k: string) => { Opt()(t, k); ValidateNested()(t, k); Type(() => I18nDto)(t, k); };
/** Images servies par le site lui-même : ces adresses entrent dans la feuille de style. */
const Img = () => (t: object, k: string) => { Opt()(t, k); Matches(/^\/(images|media)\/[\w-][\w./-]*$/, { message: 'Image : envoyez un fichier depuis cette page.' })(t, k); };
const Color = () => (t: object, k: string) => { Opt()(t, k); Matches(/^#[0-9a-f]{6}$/i, { message: 'Couleur attendue sous la forme #3e2e2c.' })(t, k); };
const Url = () => (t: object, k: string) => { Opt()(t, k); Matches(/^https:\/\/[^\s"'<>]+$/, { message: 'Adresse attendue sous la forme https://…' })(t, k); };
const LINK = /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+)$/;

class SiteDto {
  @Opt() @IsString() @MaxLength(40) phone?: string; @Opt() @IsEmail() email?: string; @Opt() @IsString() @MaxLength(250) address?: string; @L10n() hours?: I18nDto;
  @Url() facebook?: string; @Url() instagram?: string; @Url() tiktok?: string; @Url() youtube?: string; @Url() linkedin?: string; @Url() whatsapp?: string;
  @L10n() seoTitle?: I18nDto; @L10n() seoDescription?: I18nDto; @Img() shareImage?: string;
  @IsOptional() @IsObject() contactRouting?: Record<string, string>;
}
class ThemeDto {
  @Img() logo?: string; @Img() badge?: string; @Img() icon?: string;
  @Color() brand?: string; @Color() sun?: string; @Color() cream?: string; @Color() sand?: string; @Color() beige?: string; @Color() cocoa?: string; @Color() caramel?: string; @Color() ink?: string; @Color() mute?: string;
}
class BlockDto { @IsIn(HOME_BLOCKS) k: string; @IsBoolean() on: boolean; @L10n() title?: I18nDto }
class StoryDto { @Opt() @IsString() @MaxLength(12) big?: string; @L10n() title?: I18nDto; @L10n() text?: I18nDto; @L10n() cta?: I18nDto; @Opt() @Matches(LINK) link?: string; @Img() image?: string }
class OccasionDto { @ValidateNested() @Type(() => I18nDto) label: I18nDto; @Matches(LINK) link: string; @Img() image?: string }
class HomeDto {
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => BlockDto) blocks: BlockDto[];
  @IsOptional() @ValidateNested() @Type(() => StoryDto) story?: StoryDto;
  @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => OccasionDto) occasions?: OccasionDto[];
  @IsOptional() @IsInt() @Min(4) @Max(24) featured?: number;
}
class ItemDto { @ValidateNested() @Type(() => I18nDto) label: I18nDto; @Matches(LINK, { message: 'Lien attendu : /carte ou https://…' }) link: string }
class MenusDto {
  @IsArray() @ArrayMaxSize(9) @ValidateNested({ each: true }) @Type(() => ItemDto) header: ItemDto[];
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => ItemDto) explore: ItemDto[];
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => ItemDto) house: ItemDto[];
}
class FaqDto { @ValidateNested() @Type(() => I18nDto) q: I18nDto; @ValidateNested() @Type(() => I18nDto) a: I18nDto }
class StepDto { @IsString() @MaxLength(40) @Matches(/\S/, { message: 'Indiquez la date de chaque étape.' }) when: string; @L10n() title?: I18nDto; @L10n() text?: I18nDto; @Img() image?: string }
export const BLOCK_TYPES = ['timeline', 'text', 'media', 'gallery', 'products', 'faq', 'button', 'shops', 'reviews'];
/** Bloc ajouté librement à une page. Les champs utiles dépendent du type ; le site ignore les autres. */
export class PageBlockDto {
  @IsIn(BLOCK_TYPES) type: string; @IsOptional() @IsBoolean() tint?: boolean; @IsOptional() @IsBoolean() flip?: boolean;
  @L10n() title?: I18nDto; @L10n() text?: I18nDto; @L10n() cta?: I18nDto; @Opt() @Matches(LINK, { message: 'Lien attendu : /carte ou https://…' }) link?: string; @Img() image?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(16) @Matches(/^\/(images|media)\/[\w-][\w./-]*$/, { each: true }) images?: string[];
  @Opt() @IsString() @MaxLength(120) category?: string; @Opt() @IsInt() @Min(1) @Max(24) count?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => FaqDto) items?: FaqDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => StepDto) steps?: StepDto[];
}
/** Pages fournies par le site : leur fonction est fixe, leur présentation est libre. */
class FixedPageDto { @L10n() seoTitle?: I18nDto; @L10n() seoDescription?: I18nDto; @Img() image?: string; @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => PageBlockDto) blocks: PageBlockDto[] }
class PagesDto { @Opt() @ValidateNested() @Type(() => FixedPageDto) accueil?: FixedPageDto; @Opt() @ValidateNested() @Type(() => FixedPageDto) carte?: FixedPageDto; @Opt() @ValidateNested() @Type(() => FixedPageDto) restaurants?: FixedPageDto; @Opt() @ValidateNested() @Type(() => FixedPageDto) reserver?: FixedPageDto; @Opt() @ValidateNested() @Type(() => FixedPageDto) recettes?: FixedPageDto; @Opt() @ValidateNested() @Type(() => FixedPageDto) formations?: FixedPageDto; @Opt() @ValidateNested() @Type(() => FixedPageDto) contact?: FixedPageDto }
/** Adresses déjà prises par le site : une page créée dessus ne s'afficherait jamais. */
export const RESERVED = ['admin', 'api', 'carte', 'commande', 'commander', 'compte', 'contact', 'demande', 'desabonnement', 'formations', 'images', 'media', 'paiement-test', 'panier', 'produit', 'recettes', 'reservation', 'reserver', 'restaurants'];
const DTO = { pages: PagesDto, site: SiteDto, theme: ThemeDto, home: HomeDto, menus: MenusDto };

/** Dictionnaire { fr: { clé: texte }, ar: … } : clés vides retirées, donc retour au texte d'origine. */
function dictionary(v: any, key: RegExp) {
  const out: Record<string, Record<string, string>> = {};
  for (const l of ['fr', 'ar']) {
    const e = Object.entries(v?.[l] ?? {}).filter(([, x]) => typeof x === 'string' && x.trim()); if (e.length > 900) throw bad('TOO_LONG', 'Trop de textes.');
    for (const [k, x] of e) { if (!key.test(k)) throw bad('BAD_KEY', `Texte inconnu : ${k}`); if ((x as string).length > 2000) throw bad('TOO_LONG', `Texte trop long : ${k}`); }
    out[l] = Object.fromEntries(e) as Record<string, string>;
  }
  return out;
}
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
/** Messages clients : seules les variables du modèle d'origine sont admises, et un code ne peut pas être oublié. */
function messages(v: any) {
  const out: Record<string, Record<string, [string, string]>> = {};
  for (const [k, langs] of Object.entries(v ?? {})) {
    const T = Object.hasOwn(TEMPLATES, k) ? TEMPLATES[k] : null; if (!T || k === 'contact') throw bad('BAD_KEY', `Message inconnu : ${k}`);
    for (const l of ['fr', 'ar'] as const) {
      const x = (langs as any)?.[l]; if (!Array.isArray(x)) continue; const [s, b] = x.map((y) => String(y ?? '').trim()); if (!s || !b) continue;
      if (s.length > 200 || b.length > 1200) throw bad('TOO_LONG', 'Message trop long.');
      const known = vars(T.fr.join(' ')), extra = vars(`${s} ${b}`).find((y) => !known.includes(y)); if (extra) throw bad('BAD_VARIABLE', `Variable inconnue : {${extra}}. Possibles : ${known.map((y) => `{${y}}`).join(', ')}`);
      if (known.includes('code') && !vars(b).includes('code')) throw bad('MISSING_CODE', 'Le texte doit contenir {code}.');
      // Sans {message}, la réponse écrite par l'équipe n'arriverait jamais au client.
      if ((k === 'ticket.reply' || k === 'ticket.resolved') && !vars(b).includes('message')) throw bad('MISSING_MESSAGE', 'Le texte doit contenir {message}.');
      if (s !== T[l][0] || b !== T[l][1]) (out[k] ??= {})[l] = [s, b];
    }
  }
  return out;
}
export function checkSection(s: Section, value: any): Record<string, unknown> {
  if (s === 'texts') return dictionary(value, /^[\p{L}\w.-]{1,90}$/u);
  if (s === 'messages') return messages(value);
  const d = plainToInstance(DTO[s] as any, value ?? {}) as object, first = (e: any): string => Object.values(e.constraints ?? {})[0] as string ?? (e.children?.length ? first(e.children[0]) : 'Valeur refusée');
  const errs = validateSync(d, { whitelist: true, stopAtFirstError: true }); if (errs.length) throw bad('BAD_VALUE', first(errs[0]));
  return JSON.parse(JSON.stringify(d));
}
export async function readSections(em: EntityManager, keys: readonly Section[] = SECTIONS) {
  const rows = await em.findBy(SiteSetting, { key: In([...keys]) }); return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<Record<Section, any>>;
}
