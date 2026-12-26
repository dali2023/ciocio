import { ReservationTracking } from '@/components/tracking'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Suivi de réservation', ...PRIVATE }; export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ReservationTracking id={(await params).id} />; }
