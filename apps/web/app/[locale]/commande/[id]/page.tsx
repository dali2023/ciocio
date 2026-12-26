import { OrderTracking } from '@/components/tracking'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Suivi de commande', ...PRIVATE }; export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <OrderTracking id={(await params).id} />; }
