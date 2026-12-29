import { TicketView } from '@/components/ticket'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Suivi de demande', ...PRIVATE }; export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <TicketView id={(await params).id} />; }
