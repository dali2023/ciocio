import { notFound } from 'next/navigation'; import { SandboxPay } from '@/components/sandbox-pay'; import { PRIVATE } from '@/lib/seo'; import { getSettings } from '@/lib/server';
export const metadata = { title: 'Paiement simulé', ...PRIVATE };
export default async function Page({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ retour?: string }> }) { if (!(await getSettings()).demo) notFound(); return <SandboxPay reference={(await params).ref} back={(await searchParams).retour ?? '/'} />; }
