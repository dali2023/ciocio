'use client';
import { useStore } from '@/components/store';
export default function ErrorPage({ reset }: { reset: () => void }) { const { t } = useStore(); return <div className="wrap py-28 text-center"><h1 className="text-3xl">{t.common.error}</h1><button className="btn btn-primary mt-8" onClick={reset}>{t.common.retry}</button></div>; }
