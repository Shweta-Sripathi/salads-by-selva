import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  UtensilsCrossed,
  ClipboardList,
  CalendarSync,
  User,
  LogOut,
  ChefHat,
  Shield,
} from 'lucide-react';
import { useAuthStore, useCartStore } from '../store';
import { supabase } from '../lib/supabase';
import { BrandWordmark, ThemeToggle, PillButton } from '../components/ui/BrandPrimitives';
import CartDrawer from '../components/CartDrawer';
import FloatingWhatsApp from '../components/FloatingWhatsApp';

export default function CustomerLayout() {
  const { user, isAuthenticated, logout } = useAuthStore();
  const { toggleCart, itemCount } = useCartStore();
  const location = useLocation();
  const navigate = useNavigate();
  const count = itemCount();

  const navItems = [
    { label: 'Menu', to: '/menu', icon: UtensilsCrossed },
    { label: 'Orders', to: '/app/customer/orders', icon: ClipboardList },
    { label: 'Plans', to: '/app/customer/subscriptions', icon: CalendarSync },
    { label: 'Profile', to: '/app/customer/profile', icon: User },
  ];

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut().catch(() => {});
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex flex-col pb-20 lg:pb-0">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-40 bg-[var(--color-bg)]/92 backdrop-blur-md border-b border-[var(--color-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <img
              src="/logo.jpg"
              alt="Salads by Selva Logo"
              className="w-10 h-10 rounded-full object-cover border border-[var(--color-accent)]/50"
            />
            <BrandWordmark size="sm" showTagline />
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-bg-deep)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              to="/about"
              className="px-4 py-2 rounded-full text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-primary)]"
            >
              About
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            {user?.role === 'CHEF' || user?.role === 'ADMIN' ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <Link
                  to="/app/chef/dashboard"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]"
                >
                  <ChefHat className="w-3.5 h-3.5" /> Chef Portal
                </Link>
                {user.role === 'ADMIN' && (
                  <Link
                    to="/app/admin/dashboard"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[var(--color-bg-deep)] text-[var(--color-primary)]"
                  >
                    <Shield className="w-3.5 h-3.5" /> Admin
                  </Link>
                )}
              </div>
            ) : null}

            <button
              type="button"
              onClick={toggleCart}
              aria-label="Open basket"
              className="relative w-10 h-10 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-contrast)] flex items-center justify-center hover:opacity-90 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {count > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[var(--color-accent)] text-white text-[10px] font-bold flex items-center justify-center">
                  {count}
                </span>
              )}
            </button>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center border border-[var(--color-border)] text-[var(--color-muted)] hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <PillButton size="sm" onClick={() => navigate('/login')}>
                Sign In
              </PillButton>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation (One-handed ergonomic thumb bar) */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--color-surface)]/95 backdrop-blur-md border-t border-[var(--color-border)] px-2 py-2 grid grid-cols-4 gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[11px] font-medium ${
                active ? 'text-[var(--color-primary)] bg-[var(--color-bg-deep)]' : 'text-[var(--color-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <CartDrawer />
      <FloatingWhatsApp />
    </div>
  );
}
