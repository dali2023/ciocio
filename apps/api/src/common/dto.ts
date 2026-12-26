import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { bad } from './errors';

export class I18nDto {
  @ApiProperty() @IsString() @MinLength(1, { message: 'Le texte français est obligatoire.' }) @MaxLength(20000) fr: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) ar?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) en?: string;
}
export class PageQuery {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 25, maximum: 100 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() restaurantId?: string;
}
/** Normalise un numéro tunisien (8 chiffres) ou international vers E.164. */
export function phone(v: unknown) {
  if (typeof v !== 'string') return v;
  let p = v.replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (/^\d{8}$/.test(p)) p = '+216' + p;
  if (/^216\d{8}$/.test(p)) p = '+' + p;
  return p;
}
export const PHONE = /^\+\d{8,15}$/;
export const NormPhone = () => Transform(({ value }) => (value ? phone(value) : undefined));
export const NormEmail = () => Transform(({ value }) => (typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : undefined));
export const paged = <T>([items, total]: [T[], number], q: PageQuery) => ({ items, total, page: q.page, limit: q.limit });
export const requireDate = (v: string) => { const d = new Date(v); if (isNaN(+d)) throw bad('INVALID_DATE', 'Date invalide.'); return d; };
