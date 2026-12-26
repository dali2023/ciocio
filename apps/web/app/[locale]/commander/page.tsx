import { Checkout } from '@/components/checkout'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Commander', ...PRIVATE }; export default function Page() { return <Checkout />; }
