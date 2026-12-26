import { CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn, ValueTransformer } from 'typeorm';

export abstract class Base {
  @PrimaryGeneratedColumn('uuid') id: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}
/** Montants : NUMERIC(12,3) en base (dinar tunisien), entiers en millimes dans le code et l'API. Jamais de float. */
export const millimes: ValueTransformer = {
  to: (v?: number | null) => (v === null || v === undefined || typeof v !== 'number' ? v : fromMillimes(v)),
  from: (v?: string | null) => (v === null || v === undefined ? v : toMillimes(v)),
};
export function fromMillimes(v: number) {
  const a = Math.abs(v);
  return `${v < 0 ? '-' : ''}${Math.floor(a / 1000)}.${String(a % 1000).padStart(3, '0')}`;
}
export function toMillimes(v: string) {
  const [i, d = ''] = v.replace('-', '').split('.');
  return (v.startsWith('-') ? -1 : 1) * (Number(i) * 1000 + Number(d.padEnd(3, '0').slice(0, 3)));
}
export const MONEY = { type: 'numeric', precision: 12, scale: 3, transformer: millimes } as const;
export type I18n = { fr: string; ar?: string; en?: string };
