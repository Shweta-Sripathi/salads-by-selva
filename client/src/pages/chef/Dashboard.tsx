import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  IndianRupee,
  CreditCard,
  AlertTriangle,
  FileText,
  ShoppingCart,
  CalendarSync,
  UtensilsCrossed,
} from 'lucide-react';
import api from '../../lib/api';
import { BrandCard, PillButton, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function ChefDashboard() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ['chef-dashboard-stats'],
    queryFn: async () => (await api.get('/orders/stats/dashboard')).data.data,
  });

  const { data: lowStock = [] } = useQuery({
    queryKey: ['chef-low-stock'],
    queryFn: async () => (await api.get('/inventory/low-stock')).data.data,
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => <SkeletonCard key={n} className="h-32" />)}
      </div>
    );
  }

  const cards = [
    { label: "Today's Orders", value: stats?.todayOrders ?? 0, icon: ClipboardList, to: '/app/chef/orders' },
    { label: "Tomorrow's Orders", value: stats?.tomorrowOrders ?? 0, icon: CalendarSync, to: '/app/chef/kitchen-sheet' },
    { label: "Today's Revenue", value: `₹${stats?.todayRevenue ?? 0}`, icon: IndianRupee, to: '/app/chef/orders' },
    { label: 'GPay Proofs Pending', value: stats?.pendingPayments ?? 0, icon: CreditCard, to: '/app/chef/payments', alert: (stats?.pendingPayments ?? 0) > 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
            Salads by Selva · Chef Kitchen
          </span>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Morning Kitchen Hub</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/chef/kitchen-sheet">
            <PillButton size="sm"><FileText className="w-4 h-4" /> Today’s Prep Sheet</PillButton>
          </Link>
          <Link to="/app/chef/shopping-list">
            <PillButton size="sm" variant="secondary"><ShoppingCart className="w-4 h-4" /> Shopping List</PillButton>
          </Link>
        </div>
      </div>

      {/* KPI Cards (2-col mobile, 4-col desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} to={c.to}>
              <BrandCard className={`p-5 h-full hover:border-[var(--color-primary)]/40 transition ${c.alert ? 'ring-2 ring-[var(--color-accent)]' : ''}`}>
                <div className="w-10 h-10 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-primary)] flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-primary)]">{c.value}</p>
                <p className="text-xs text-[var(--color-muted)] mt-1">{c.label}</p>
              </BrandCard>
            </Link>
          );
        })}
      </div>

      {/* Low Stock Alerts */}
      <BrandCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-[var(--color-primary)] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[var(--color-accent-ink)]" /> Low Stock Alerts ({lowStock.length})
          </h2>
          <Link to="/app/chef/inventory" className="text-xs font-semibold text-[var(--color-primary)] underline">
            Manage Inventory
          </Link>
        </div>
        {lowStock.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">All ingredients are well-stocked for tomorrow’s prep!</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {lowStock.map((item: any) => (
              <div key={item.id} className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm text-rose-900 dark:text-rose-200">{item.item_name}</p>
                  <p className="text-xs text-rose-700 dark:text-rose-300">Min: {item.min_stock_level} {item.unit}</p>
                </div>
                <span className="font-bold text-sm text-rose-800 dark:text-rose-200">{item.quantity} {item.unit}</span>
              </div>
            ))}
          </div>
        )}
      </BrandCard>

      {/* One-handed Quick Actions */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Link to="/app/chef/menu">
          <BrandCard className="p-5 hover:border-[var(--color-primary)]/40 transition flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-primary)]">
              <UtensilsCrossed className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-[var(--color-primary)]">Menu &amp; Sizes</h3>
              <p className="text-xs text-[var(--color-muted)]">Add categories, photos &amp; Regular/Large rates</p>
            </div>
          </BrandCard>
        </Link>
        <Link to="/app/chef/payments">
          <BrandCard className="p-5 hover:border-[var(--color-primary)]/40 transition flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-primary)]">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-[var(--color-primary)]">Verify GPay Proofs</h3>
              <p className="text-xs text-[var(--color-muted)]">Approve customer screenshots in one tap</p>
            </div>
          </BrandCard>
        </Link>
        <Link to="/app/chef/settings">
          <BrandCard className="p-5 hover:border-[var(--color-primary)]/40 transition flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-primary)]">
              <CalendarSync className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-[var(--color-primary)]">Kitchen &amp; GPay QR</h3>
              <p className="text-xs text-[var(--color-muted)]">Swap QR image, cutoff time &amp; pincodes</p>
            </div>
          </BrandCard>
        </Link>
      </div>
    </div>
  );
}
