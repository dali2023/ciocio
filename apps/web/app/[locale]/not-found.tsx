'use client';
import Link from 'next/link';
import { useStore } from '@/components/store';
export default function NotFound() { const { t, locale } = useStore(); return <div className="wrap py-28 text-center"><h1 className="text-4xl">{t.notFound}</h1><Link className="btn btn-primary mt-8" href={`/${locale}`}>{t.home404}</Link></div>; }
