'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { dict, Locale, Texts } from '@/lib/i18n';
import type { Customer, Line, Mode, Restaurant } from '@/lib/types';

type Cart = { restaurantId: string | null; mode: Mode; lines: Line[] };
const EMPTY: Cart = { restaurantId: null, mode: 'PICKUP', lines: [] };
type Store = { images: { badge: string; cover: string }; locale: Locale; t: ReturnType<typeof dict>; restaurants: Restaurant[]; restaurant: Restaurant | null; cart: Cart; ready: boolean; count: number; customer: Customer | null; authReady: boolean;
  setCustomer: (c: Customer | null) => void; choose: (id: string, mode?: Mode) => void; setMode: (m: Mode) => void; add: (l: Line) => void; setQty: (i: number, q: number) => void; replace: (c: Cart) => void; clear: () => void; toast: (m: string) => void; toggleFav: (id: string) => void };
const Ctx = createContext<Store>(null as never);
export const useStore = () => useContext(Ctx);
export const orderable = (r: Restaurant | null | undefined, m?: Mode) => !!r && (m === 'PICKUP' ? r.services.pickup : m === 'DELIVERY' ? r.services.delivery : r.services.pickup || r.services.delivery);

export function StoreProvider({ locale, restaurants, texts, images, children }: { locale: Locale; restaurants: Restaurant[]; texts?: Texts; images: Store['images']; children: React.ReactNode }) {
  const [cart, setCart] = useState<Cart>(EMPTY), [ready, setReady] = useState(false), [customer, setCustomer] = useState<Customer | null>(null), [authReady, setAuthReady] = useState(false), [msg, setMsg] = useState<{ m: string; k: number } | null>(null);
  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem('cc.cart') ?? 'null'); if (c && Array.isArray(c.lines)) setCart({ ...EMPTY, ...c, restaurantId: restaurants.some((r) => r.id === c.restaurantId) ? c.restaurantId : null }); } catch { /* panier illisible : on repart de zéro */ }
    setReady(true); api('/customers/session').then((r) => setCustomer(r.customer)).catch(() => {}).finally(() => setAuthReady(true));
    const sync = (e: StorageEvent) => { if (e.key === 'cc.cart' && e.newValue) try { setCart(JSON.parse(e.newValue)); } catch { /* ignoré */ } };
    addEventListener('storage', sync); return () => removeEventListener('storage', sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (ready) localStorage.setItem('cc.cart', JSON.stringify(cart)); }, [cart, ready]);
  useEffect(() => { if (!msg) return; const h = setTimeout(() => setMsg(null), 3500); return () => clearTimeout(h); }, [msg]);
  const toast = useCallback((m: string) => setMsg({ m, k: Date.now() }), []);
  const value = useMemo<Store>(() => ({
    locale, t: dict(locale, texts), images, restaurants, cart, ready, customer, authReady, setCustomer, toast, restaurant: restaurants.find((r) => r.id === cart.restaurantId) ?? null, count: cart.lines.reduce((a, l) => a + l.quantity, 0),
    choose: (id, mode) => setCart((c) => { const r = restaurants.find((x) => x.id === id); const m = mode ?? c.mode; return { ...c, restaurantId: id, mode: orderable(r, m) ? m : r?.services.pickup ? 'PICKUP' : r?.services.delivery ? 'DELIVERY' : m }; }),
    setMode: (mode) => setCart((c) => ({ ...c, mode })),
    add: (l) => setCart((c) => { const k = (x: Line) => x.productId + [...x.optionIds].sort().join() + (x.note ?? ''); const i = c.lines.findIndex((x) => k(x) === k(l)); return { ...c, lines: i < 0 ? [...c.lines, l] : c.lines.map((x, j) => (j === i ? { ...x, quantity: Math.min(50, x.quantity + l.quantity) } : x)) }; }),
    setQty: (i, q) => setCart((c) => ({ ...c, lines: q < 1 ? c.lines.filter((_, j) => j !== i) : c.lines.map((x, j) => (j === i ? { ...x, quantity: Math.min(50, q) } : x)) })),
    replace: setCart, clear: () => setCart((c) => ({ ...c, lines: [] })),
    toggleFav: (id) => { if (!customer) return; const favoriteProductIds = customer.favoriteProductIds.includes(id) ? customer.favoriteProductIds.filter((x) => x !== id) : [...customer.favoriteProductIds, id]; const prev = customer; setCustomer({ ...customer, favoriteProductIds }); api('/customers/me', { method: 'PATCH', body: { favoriteProductIds } }).catch((e) => { setCustomer(prev); toast(e.message); }); },
  }), [locale, texts, images, restaurants, cart, ready, customer, authReady, toast]);
  return <Ctx.Provider value={value}>{children}<div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8">{msg && <p key={msg.k} className="rounded-full bg-brand px-5 py-3 text-[.95rem] text-white shadow-soft">{msg.m}</p>}</div></Ctx.Provider>;
}
