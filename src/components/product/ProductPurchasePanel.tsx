'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/lib/CartContext';
import { CONTACT } from '@/lib/contact';
import type { Product, ProductVariant } from '@/lib/types';
import { buildPicker, selectValue, valueState, displayValue } from '@/lib/variantPicker';

function variantLabel(variant: ProductVariant) {
  return [variant.thickness, variant.size, variant.grade, variant.finish, variant.color, variant.pack_size]
    .filter(Boolean)
    .join(' / ') || variant.sku;
}

function formatPrice(value: number | null | undefined) {
  return value ? `₹${value.toLocaleString('en-IN')}` : 'Contact for price';
}

export default function ProductPurchasePanel({ product }: { product: Product }) {
  const router = useRouter();
  const { add } = useCart();
  const variants = useMemo(
    () => [...(product.product_variants || [])].sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.sort_order - b.sort_order),
    [product.product_variants]
  );
  const [selectedId, setSelectedId] = useState(() => variants.find(v => v.is_default)?.id || variants[0]?.id || '');
  const selected = variants.find(v => v.id === selectedId);
  const picker = useMemo(() => buildPicker(variants), [variants]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  // Phone: when the real Add-to-Cart buttons are off-screen, show a sticky bar with price + buttons
  const actionsRef = useRef<HTMLDivElement>(null);
  const [barOn, setBarOn] = useState(false);
  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setBarOn(!entry.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!barOn) return;
    document.body.classList.add('has-buybar');
    return () => document.body.classList.remove('has-buybar');
  }, [barOn]);

  const price = selected?.price ?? product.price;
  const mrp = selected?.mrp ?? product.mrp;
  const hasMrp = !!mrp && !!price && mrp > price;
  const discount = hasMrp ? Math.round(((mrp! - price!) / mrp!) * 100) : null;
  const stockStatus = selected?.stock_status || (product.in_stock ? 'in_stock' : 'out_of_stock');
  const inStock = stockStatus !== 'out_of_stock';
  const needsVerification = product.fulfillment_type === 'DISTRIBUTOR' || product.fulfillment_type === 'SPECIAL_ORDER' || !!product.verification_required;

  const addToCart = () => {
    for (let i = 0; i < qty; i++) add(product, selected);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  };
  const buyNow = () => {
    for (let i = 0; i < qty; i++) add(product, selected);
    router.push('/checkout');
  };

  return (
    <div className="purchase-panel">
      <div className="price-box">
        {hasMrp && (
          <div className="mrp-row">
            <span className="mrp">{formatPrice(mrp)}</span>
            {discount && <span className="save">SAVE {discount}%</span>}
          </div>
        )}
        <div className="price-row">
          <span className="price">{formatPrice(price)}</span>
          {product.unit && <span className="unit">/ {product.unit}</span>}
        </div>
        <div className={`stock ${inStock ? 'stock--ok' : 'stock--out'}`}>
          {stockStatus === 'made_to_order' ? 'Made to order' : inStock ? 'In stock' : 'Out of stock'}
          {selected?.stock_quantity ? ` / ${selected.stock_quantity} available` : ''}
        </div>
        {hasMrp && price && mrp && (
          <div className="saving">You save ₹{(mrp - price).toLocaleString('en-IN')} on this order</div>
        )}
      </div>

      {variants.length > 0 && (
        <div className="variant-block">
          {/* One row of buttons per attribute that actually differs (Thickness, Size, Pack size…) */}
          {picker.groups.map(group => (
            <div className="variant-group" key={group.field} role="radiogroup" aria-label={group.label}>
              <div className="panel-label">
                {group.label}
                {selected && <span className="panel-selected">: {displayValue((selected[group.field] || '').toString().trim())}</span>}
              </div>
              <div className="variant-grid">
                {group.values.map(value => {
                  const active = !!selected && (selected[group.field] || '').toString().trim() === value;
                  const state = selected ? valueState(variants, selected, group.field, value) : 'ok';
                  return (
                    <button
                      key={value || 'standard'}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={state === 'switch' ? 'Also changes your other selections' : state === 'out' ? 'Out of stock' : undefined}
                      onClick={() => {
                        if (!selected) return;
                        const next = selectValue(variants, selected, group.field, value);
                        if (next) setSelectedId(next.id);
                      }}
                      className={`variant-btn${active ? ' variant-btn--active' : ''}${state === 'out' ? ' variant-btn--out' : ''}${state === 'switch' && !active ? ' variant-btn--switch' : ''}`}
                    >
                      <span>{displayValue(value)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Attributes that are the same for every variant: shown once, not as buttons */}
          {picker.fixed.length > 0 && (
            <div className="variant-fixed">
              {picker.fixed.map(f => <span key={f.field}><b>{f.label}:</b> {f.value}</span>)}
            </div>
          )}

          {/* Several variants with nothing to tell them apart → one button per variant (old behaviour) */}
          {picker.fallbackList && (
            <div className="variant-grid">
              {variants.map(variant => (
                <button key={variant.id} type="button" onClick={() => setSelectedId(variant.id)}
                  className={`variant-btn${variant.id === selectedId ? ' variant-btn--active' : ''}`}>
                  <span>{variantLabel(variant)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="actions" ref={actionsRef}>
        <div className="qty-row">
          <div className="qty-stepper">
            <button type="button" onClick={() => setQty(q => Math.max(1, q - 1))} aria-label="Decrease quantity">−</button>
            <span>{qty}</span>
            <button type="button" onClick={() => setQty(q => q + 1)} aria-label="Increase quantity">+</button>
          </div>
          {product.unit && <span className="qty-unit">{product.unit}</span>}
        </div>
        <div className="btn-row">
          <button type="button" onClick={addToCart} disabled={!inStock} className="btn-add-to-cart">
            {added ? '✓ Added' : '🛒 Add to Cart'}
          </button>
          <button type="button" onClick={buyNow} disabled={!inStock} className={`btn-buy-now${needsVerification ? ' btn-buy-now--reserve' : ''}`}>
            {needsVerification ? 'Reserve Order' : 'Buy Now'}
          </button>
        </div>
        {needsVerification && (
          <div className="verify-note">We'll confirm stock before requesting payment — usually within 15 minutes.</div>
        )}
      </div>

      {/* Sticky buy bar (phones only) */}
      <div className={`buybar${barOn ? ' buybar--on' : ''}`} aria-hidden={!barOn}>
        <div className="buybar-price">
          <span className="buybar-amt">{formatPrice(price)}</span>
          <span className="buybar-sub">
            {[discount ? `${discount}% off` : '', picker.groups.map(g => (selected?.[g.field] || '').toString().trim()).filter(Boolean).join(' · ')].filter(Boolean).join(' · ') || (product.unit ? `per ${product.unit.replace(/^per\s+/i, '')}` : '')}
          </span>
        </div>
        <button type="button" className="buybar-add" onClick={addToCart} disabled={!inStock}>
          {!inStock ? 'Out of stock' : added ? '✓ Added' : 'Add to Cart'}
        </button>
        {inStock && (
          <button type="button" className="buybar-buy" onClick={buyNow}>{needsVerification ? 'Reserve' : 'Buy Now'}</button>
        )}
      </div>

      <style jsx>{`
        .buybar { display: none; }
        @media (max-width: 768px) {
          .buybar {
            display: flex; align-items: center; gap: 8px;
            position: fixed; left: 0; right: 0; bottom: 0; z-index: 950;
            background: #fff; border-top: 1px solid #E5E1DC; box-shadow: 0 -6px 20px rgba(11,36,71,.12);
            padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
            transform: translateY(100%); visibility: hidden;
            transition: transform .25s ease, visibility 0s linear .25s;
          }
          .buybar--on { transform: none; visibility: visible; transition: transform .25s ease; }
          .buybar-price { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
          .buybar-amt { font-family: var(--f-num); font-weight: 800; font-size: 1.12rem; color: #0B2447; white-space: nowrap; }
          .buybar-sub { font-family: 'Inter', sans-serif; font-size: 11px; color: #16A34A; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .buybar-add, .buybar-buy { height: 44px; border-radius: 8px; font-family: var(--f-display); font-weight: 700; font-size: 13px; padding: 0 14px; cursor: pointer; white-space: nowrap; }
          .buybar-add { background: #F97316; color: #fff; border: none; }
          .buybar-add:disabled { background: #D1CBC2; cursor: not-allowed; }
          .buybar-buy { background: #fff; color: #0B2447; border: 1.5px solid #0B2447; }
        }
        .purchase-panel {
          display: flex;
          flex-direction: column;
          gap: 18px;
          margin-bottom: 24px;
        }
        .panel-label {
          font-family: 'Inter', sans-serif;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          color: #6B7280;
          margin-bottom: 10px;
        }
        .variant-block { display: flex; flex-direction: column; gap: 16px; }
        .panel-selected {
          color: #0B2447;
          letter-spacing: 0;
          text-transform: none;
          font-weight: 700;
          font-size: 12.5px;
        }
        .variant-grid {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .variant-fixed {
          display: flex;
          flex-wrap: wrap;
          gap: 4px 16px;
          font-family: 'Inter', sans-serif;
          font-size: 12.5px;
          color: #4B5563;
        }
        .variant-fixed b { color: #6B7280; font-weight: 600; }
        .variant-btn--out { opacity: 0.55; text-decoration: line-through; }
        .variant-btn--switch { border-style: dashed; }
        .variant-btn {
          min-height: 42px;
          border: 1.5px solid #E5E1DC;
          border-radius: 6px;
          background: #FFFFFF;
          color: #0B2447;
          text-align: center;
          padding: 8px 16px;
          cursor: pointer;
          font-family: 'Inter', sans-serif;
          font-size: 12px;
          font-weight: 700;
        }
        .variant-btn--active {
          border-color: #0B2447;
          background: #0B2447;
          color: #FFFFFF;
        }
        .price-box {
          background: #FAF8F5;
          border: 1.5px solid #E5E1DC;
          border-radius: 10px;
          padding: 20px 22px;
        }
        .mrp-row, .price-row {
          display: flex;
          align-items: baseline;
          gap: 10px;
        }
        .mrp {
          font-size: 15px;
          color: #9CA3AF;
          text-decoration: line-through;
        }
        .save {
          font-size: 12px;
          font-family: 'Inter', sans-serif;
          font-weight: 700;
          background: #f0fdf4;
          color: #16a34a;
          border: 1px solid #bbf7d0;
          border-radius: 3px;
          padding: 2px 8px;
          letter-spacing: .06em;
        }
        .price {
          font-family: 'Plus Jakarta Sans', sans-serif;
          font-size: 2.8rem;
          color: #F07316;
          letter-spacing: .03em;
          line-height: 1;
        }
        .unit {
          font-size: 14px;
          color: #6B7280;
          font-family: 'Inter', sans-serif;
        }
        .stock {
          margin-top: 8px;
          font-size: 12px;
          font-family: 'Inter', sans-serif;
          font-weight: 700;
          letter-spacing: .08em;
          text-transform: uppercase;
        }
        .stock--ok { color: #16a34a; }
        .stock--out { color: #dc2626; }
        .saving {
          margin-top: 8px;
          font-size: 12px;
          color: #16a34a;
        }
        .actions {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .qty-row { display: flex; align-items: center; gap: 12px; }
        .qty-stepper { display: grid; grid-template-columns: 38px 44px 38px; border: 1.5px solid #E5E1DC; border-radius: 6px; overflow: hidden; }
        .qty-stepper button { border: none; background: #FAF8F5; color: #0B2447; font-size: 16px; font-weight: 700; cursor: pointer; height: 38px; }
        .qty-stepper span { display: flex; align-items: center; justify-content: center; color: #0B2447; font-family: 'Inter', sans-serif; font-weight: 800; border-left: 1px solid #E5E1DC; border-right: 1px solid #E5E1DC; }
        .qty-unit { font-size: 13px; color: #6B7280; }
        .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .btn-add-to-cart, .btn-buy-now {
          min-height: 46px;
          border-radius: 8px;
          font-family: 'Inter', sans-serif;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          cursor: pointer;
        }
        .btn-add-to-cart { background: #FFFFFF; border: 1.5px solid #0B2447; color: #0B2447; }
        .btn-add-to-cart:hover { background: #F7F4F0; }
        .btn-buy-now { background: #F07316; border: none; color: #FFFFFF; }
        .btn-buy-now:hover { background: #D9640F; }
        .btn-buy-now--reserve { background: #0B2447; }
        .btn-buy-now--reserve:hover { background: #143a6b; }
        .verify-note {
          font-family: 'Inter', sans-serif;
          font-size: 11.5px;
          color: #6B7280;
          text-align: center;
          margin-top: -2px;
        }
        .btn-add-to-cart:disabled, .btn-buy-now:disabled { opacity: 0.5; cursor: not-allowed; }
      `}</style>
    </div>
  );
}
