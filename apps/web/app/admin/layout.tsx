import '../fonts.css'; import '../globals.css';
import { AdminApp } from '@/components/admin/app';
export const metadata = { title: 'Back-office | CIAO CIAO', robots: { index: false, follow: false }, icons: { icon: '/icons/favicon-48.png' } };
export default function L({ children }: { children: React.ReactNode }) { return <html lang="fr"><body><AdminApp />{children}</body></html>; }
