import { Account } from '@/components/account'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Compte', ...PRIVATE }; export default function Page() { return <Account />; }
