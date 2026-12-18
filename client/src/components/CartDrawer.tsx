import { AnimatePresence, motion } from 'framer-motion';
import { X, Plus, Minus, ShoppingBag, Trash2, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCartStore, useAuthStore } from '../store';
import { PillButton, EmptyState } from './ui/BrandPrimitives';

export default function CartDrawer() {
  const { items, isOpen, setCartOpen, updateQuantity, removeItem, updateInstructions, total } = useCartStore();
  const { isAuthenticated } = useAuthStore();
  const navigate = useNavigate();
  const cartTotal = total();

  const handleCheckout = () => {
    setCartOpen(false);
    if (!isAuthenticated) {
      navigate('/login', { state: { from: '/app/customer/checkout' } });
    } else {
      navigate('/app/customer/checkout');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-[var(--color-bg)] border-l border-[var(--color-border)] z-50 flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="p-5 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface)]">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[var(--color-primary)]" />
                <h2 className="font-serif text-xl font-semibold text-[var(--color-primary)]">Your Basket</h2>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                  {items.reduce((s, i) => s + i.quantity, 0)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close basket"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--color-bg-deep)] text-[var(--color-muted)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {items.length === 0 ? (
                <EmptyState
                  title="Your basket is empty"
                  description="Pick fresh bowls, fruit salads, or cold-pressed detox drinks in Regular or Large sizes."
                  action={
                    <PillButton
                      onClick={() => {
                        setCartOpen(false);
                        navigate('/menu');
                      }}
                    >
                      Browse Menu
                    </PillButton>
                  }
                />
              ) : (
                items.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 space-y-3"
                  >
                    <div className="flex gap-3">
                      <img
                        src={item.imageUrl || '/logo.jpg'}
                        alt={item.name}
                        className="w-16 h-16 rounded-2xl object-cover shrink-0 bg-[var(--color-bg-deep)]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-serif font-semibold text-sm text-[var(--color-primary)] leading-snug">
                              {item.name}
                            </h4>
                            <span className="inline-block mt-0.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                              {item.size === 'LARGE' ? 'Large' : 'Regular'}
                              {item.servingSize ? ` · ${item.servingSize}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.key)}
                            aria-label={`Remove ${item.name}`}
                            className="text-[var(--color-muted)] hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <span className="font-semibold text-sm text-[var(--color-primary)]">
                            ₹{(item.price * item.quantity).toFixed(0)}
                          </span>
                          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] px-2 py-1">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, item.quantity - 1)}
                              aria-label="Decrease quantity"
                              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--color-bg-deep)] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold w-5 text-center">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, item.quantity + 1)}
                              aria-label="Increase quantity"
                              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--color-bg-deep)] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={item.specialInstructions || ''}
                      onChange={(e) => updateInstructions(item.key, e.target.value)}
                      placeholder="Allergy / dressing note (e.g., less spice, no onion)"
                      className="w-full text-xs px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                    />
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div className="p-5 border-t border-[var(--color-border)] bg-[var(--color-surface)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[var(--color-muted)]">Items Subtotal</span>
                  <span className="font-serif text-xl font-bold text-[var(--color-primary)]">₹{cartTotal.toFixed(2)}</span>
                </div>
                <p className="text-[11px] text-[var(--color-muted)]">
                  Free delivery above ₹399 · 5% GST calculated at checkout
                </p>
                <PillButton onClick={handleCheckout} className="w-full" size="lg">
                  Proceed to Checkout <ArrowRight className="w-4 h-4" />
                </PillButton>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
