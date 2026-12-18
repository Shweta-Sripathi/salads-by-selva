import { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  FileText,
  ShoppingCart,
  UtensilsCrossed,
  BookOpen,
  Package,
  Clock,
  CreditCard,
  CalendarSync,
  Settings,
  Users,
  BarChart3,
  Tag,
  LifeBuoy,
  ShieldCheck,
  Menu as MenuIcon,
  X,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { useAuthStore } from '../store';
import { supabase } from '../lib/supabase';
import { BrandWordmark, ThemeToggle } from '../components/ui/BrandPrimitives';

interface NavLink {
  label: string;
  to: string;
  icon: any;
  primaryMobile?: boolean;
}

export default function DashboardLayout({ role }: { role: 'CHEF' | 'ADMIN' }) {
  const { user, logout } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const chefLinks: NavLink[] = [
    { label: 'Overview', to: '/app/chef/dashboard', icon: LayoutDashboard, primaryMobile: true },
    { label: 'Orders', to: '/app/chef/orders', icon: ClipboardList, primaryMobile: true },
    { label: 'Prep Sheet', to: '/app/chef/kitchen-sheet', icon: FileText, primaryMobile: true },
    { label: 'Shopping', to: '/app/chef/shopping-list', icon: ShoppingCart, primaryMobile: true },
    { label: 'Menu & Sizes', to: '/app/chef/menu', icon: UtensilsCrossed },
    { label: 'Recipes', to: '/app/chef/recipes', icon: BookOpen },
    { label: 'Inventory', to: '/app/chef/inventory', icon: Package },
    { label: 'Delivery Slots', to: '/app/chef/slots', icon: Clock },
    { label: 'GPay Proofs', to: '/app/chef/payments', icon: CreditCard },
    { label: 'Subscribers', to: '/app/chef/subscribers', icon: CalendarSync },
    { label: 'Settings & QR', to: '/app/chef/settings', icon: Settings },
    ...(user?.role === 'ADMIN' ? [{ label: 'Admin Console', to: '/app/admin/dashboard', icon: ShieldCheck }] : []),
  ];

  const adminLinks: NavLink[] = [
    { label: 'Overview', to: '/app/admin/dashboard', icon: LayoutDashboard, primaryMobile: true },
    { label: 'Analytics', to: '/app/admin/analytics', icon: BarChart3, primaryMobile: true },
    { label: 'Orders', to: '/app/admin/orders', icon: ClipboardList, primaryMobile: true },
    { label: 'Users & RBAC', to: '/app/admin/users', icon: Users, primaryMobile: true },
    { label: 'Coupons', to: '/app/admin/coupons', icon: Tag },
    { label: 'Support', to: '/app/admin/support', icon: LifeBuoy },
    { label: 'Audit Logs', to: '/app/admin/audit-logs', icon: ShieldCheck },
    { label: 'Kitchen Portal', to: '/app/chef/dashboard', icon: UtensilsCrossed },
  ];

  const links = role === 'ADMIN' ? adminLinks : chefLinks;
  const mobileQuickLinks = links.filter((l) => l.primaryMobile).slice(0, 4);

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut().catch(() => {});
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex pb-20 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex relative z-20 w-68 shrink-0 flex-col bg-[var(--color-surface)] border-r border-[var(--color-border)] p-5 sticky top-0 h-screen">
        <Link to="/" className="flex items-center gap-3 pb-5 border-b border-[var(--color-border)]">
          <img
            src="/logo.jpg"
            alt="Salads by Selva"
            className="w-11 h-11 rounded-full object-cover border border-[var(--color-accent)]/50"
          />
          <div>
            <BrandWordmark size="sm" />
            <span className="inline-block mt-0.5 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
              {role === 'ADMIN' ? 'Admin Console' : 'Chef Kitchen'}
            </span>
          </div>
        </Link>

        <nav className="flex-1 overflow-y-auto py-4 space-y-1">
          {links.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] shadow-sm'
                    : 'text-[var(--color-text)] hover:bg-[var(--color-bg-deep)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
          <div className="flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate text-[var(--color-primary)]">{user?.name}</p>
              <p className="text-xs text-[var(--color-muted)] truncate">{user?.email}</p>
            </div>
            <ThemeToggle />
          </div>
          <div className="flex gap-2">
            <Link
              to="/menu"
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-medium bg-[var(--color-bg)] border border-[var(--color-border)] hover:bg-[var(--color-bg-deep)]"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Customer Portal
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-full text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar (One-Handed Kitchen Friendly) */}
        <header className="no-print lg:hidden sticky top-0 z-30 h-15 px-4 bg-[var(--color-surface)]/95 backdrop-blur-md border-b border-[var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/logo.jpg" alt="Salads by Selva" className="w-8 h-8 rounded-full object-cover" />
            <div>
              <BrandWordmark size="sm" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle className="w-9 h-9" />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="w-9 h-9 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-contrast)] flex items-center justify-center cursor-pointer"
            >
              <MenuIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Slide Drawer for Full Menu */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)}>
          <div
            className="w-72 max-w-[85vw] h-full bg-[var(--color-surface)] p-5 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
              <BrandWordmark size="sm" />
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-4 space-y-1">
              {links.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium ${
                      active
                        ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
                        : 'text-[var(--color-text)] hover:bg-[var(--color-bg-deep)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="pt-3 border-t border-[var(--color-border)] space-y-2">
              <Link
                to="/menu"
                onClick={() => setDrawerOpen(false)}
                className="w-full py-2.5 rounded-full text-sm font-medium bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" /> Customer Portal
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-full text-sm font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile One-Handed Quick Bottom Bar */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--color-surface)]/95 backdrop-blur-md border-t border-[var(--color-border)] px-2 py-2 grid grid-cols-5 gap-1">
        {mobileQuickLinks.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[10px] font-medium ${
                active ? 'text-[var(--color-primary)] bg-[var(--color-bg-deep)]' : 'text-[var(--color-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[10px] font-medium text-[var(--color-muted)] cursor-pointer"
        >
          <MenuIcon className="w-5 h-5" />
          More
        </button>
      </nav>
    </div>
  );
}
