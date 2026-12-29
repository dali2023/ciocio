import { Unsubscribe } from '@/components/ticket'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Désinscription', ...PRIVATE }; export const dynamic = 'force-dynamic'; export default function Page() { return <Unsubscribe />; }
