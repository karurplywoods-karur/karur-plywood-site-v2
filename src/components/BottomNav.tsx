'use client';
// src/components/BottomNav.tsx
// Phone-only tab bar: Home · Shop · Search · Cart · Account.
// Hidden on pages that have their own sticky action bar or are focused flows
// (product page, cart, checkout, login, admin) so it never competes with a buy button.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useCart } from '@/lib/CartContext';

const HIDDEN_ON = [/^\/products\/[^/]+/, /^\/cart/, /^\/checkout/, /^\/admin/, /^\/auth/, /^\/account\/orders\/[^/]+\/invoice/];

export function bottomNavHidden(pathname: string | null) {
  return !pathname || HIDDEN_ON.some(r => r.test(pathname));
}

const I = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const HomeI = () => <svg {...I}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h5v-6h4v6h5V10" /></svg>;
const ShopI = () => <svg {...I}><rect x="3" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" /></svg>;
const SearchI = () => <svg {...I}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>;
const CartI = () => <svg {...I}><path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 001.5 1.2h8.4a1.5 1.5 0 001.5-1.1L20.5 8H6.3" /><circle cx="9.5" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></svg>;
const UserI = () => <svg {...I}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" /></svg>;

export default function BottomNav() {
  const pathname = usePathname();
  const { count } = useCart();
  const hidden = bottomNavHidden(pathname);

  // lets CSS lift the WhatsApp button and keep the footer clear of the bar
  useEffect(() => {
    if (hidden) return;
    document.body.classList.add('has-bnav');
    return () => document.body.classList.remove('has-bnav');
  }, [hidden]);

  if (hidden) return null;

  const is = (test: (p: string) => boolean) => (pathname && test(pathname) ? ' bnav-item--on' : '');
  const openSearch = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => (document.querySelector('.kp-m-search input') as HTMLInputElement | null)?.focus(), 250);
  };

  return (
    <nav className="bnav" aria-label="Quick navigation">
      <Link href="/" className={`bnav-item${is(p => p === '/')}`}><HomeI /><span>Home</span></Link>
      <Link href="/products" className={`bnav-item${is(p => /^\/(products|category|brands)/.test(p))}`}><ShopI /><span>Shop</span></Link>
      <button type="button" className="bnav-item" onClick={openSearch}><SearchI /><span>Search</span></button>
      <Link href="/cart" className={`bnav-item${is(p => p.startsWith('/cart'))}`} aria-label={`Cart (${count} items)`}>
        <span className="bnav-ico"><CartI />{count > 0 && <b className="bnav-badge">{count > 99 ? '99+' : count}</b>}</span><span>Cart</span>
      </Link>
      <Link href="/account" className={`bnav-item${is(p => /^\/(account|auth)/.test(p))}`}><UserI /><span>Account</span></Link>
      <style dangerouslySetInnerHTML={{ __html: `
        .bnav { display:none; }
        @media (max-width: 768px) {
          .bnav { display:grid; grid-template-columns:repeat(5,1fr); position:fixed; left:0; right:0; bottom:0; z-index:900; background:#fff; border-top:1px solid #E5E1DC; box-shadow:0 -4px 18px rgba(11,36,71,.08); padding-bottom:env(safe-area-inset-bottom); }
          .bnav-item { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; height:var(--bnav-h); background:none; border:none; color:#6B7280; text-decoration:none; font-family:var(--f-ui); font-size:10.5px; font-weight:600; cursor:pointer; -webkit-tap-highlight-color:transparent; }
          .bnav-item--on { color:#F07316; }
          .bnav-ico { position:relative; display:flex; }
          .bnav-badge { position:absolute; top:-6px; right:-10px; background:#F07316; color:#fff; font-size:10px; font-weight:700; min-width:17px; height:17px; padding:0 4px; border-radius:9px; display:flex; align-items:center; justify-content:center; }
        }
      ` }} />
    </nav>
  );
}
