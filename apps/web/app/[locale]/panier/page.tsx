import { CartView } from '@/components/cart-view'; import { PRIVATE } from '@/lib/seo';
export const metadata = { title: 'Panier', ...PRIVATE }; export default function Page() { return <CartView />; }
