import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users, ClipboardList, IndianRupee, CalendarSync, TrendingUp, Tag, LifeBuoy, ShieldCheck } from 'lucide-react';
import api from '../../lib/api';
import { BrandCard, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function AdminDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-analytics-30'],
    queryFn: async () => (await api.get('/admin/analytics?period=30')).data.data,
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => <SkeletonCard key={n} className="h-32" />)}
      </div>
    );
  }

  const s = data?.summary || {};
  const kpis = [
    { label: '30d Revenue', value: `₹${s.totalRevenue ?? 0}`, icon: IndianRupee },
    { label: 'Est. Profit (Net)', value: `₹${s.estimatedProfit ?? 0}`, icon: TrendingUp },
    { label: 'Active Subscribers', value: s.activeSubscribers ?? 0, icon: CalendarSync },
    { label: 'Total Accounts', value: s.totalUsers ?? 0, icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
          Executive Overview
        </span>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Admin Console</h1>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <BrandCard key={k.label} className="p-5">
              <div className="w-10 h-10 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-primary)] flex items-center justify-center mb-3">
                <Icon className="w-5 h-5" />
              </div>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-[var(--color-primary)]">{k.value}</p>
              <p className="text-xs text-[var(--color-muted)] mt-1">{k.label}</p>
            </BrandCard>
          );
        })}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { title: 'Deep Analytics', desc: 'Revenue, retention, waste & coupons', to: '/app/admin/analytics', icon: TrendingUp },
          { title: 'Users & RBAC', desc: 'Assign Customer, Chef & Admin roles', to: '/app/admin/users', icon: Users },
          { title: 'Coupons', desc: 'Launch promo codes & caps', to: '/app/admin/coupons', icon: Tag },
          { title: 'Support Tickets', desc: 'Resolve customer complaints', to: '/app/admin/support', icon: LifeBuoy },
          { title: 'Orders & Refunds', desc: 'All orders & UPI refund logs', to: '/app/admin/orders', icon: ClipboardList },
          { title: 'Audit Logs', desc: 'Track Chef & Admin mutations', to: '/app/admin/audit-logs', icon: ShieldCheck },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.to} to={card.to}>
              <BrandCard className="p-5 hover:border-[var(--color-primary)]/40 transition h-full">
                <Icon className="w-5 h-5 text-[var(--color-accent-ink)] mb-3" />
                <h3 className="font-serif text-lg font-semibold text-[var(--color-primary)]">{card.title}</h3>
                <p className="text-xs text-[var(--color-muted)] mt-1">{card.desc}</p>
              </BrandCard>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
