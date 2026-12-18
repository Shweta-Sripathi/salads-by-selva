import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar, CartesianGrid } from 'recharts';
import api from '../../lib/api';
import { BrandCard, PillButton, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function AdminAnalytics() {
  const [period, setPeriod] = useState('30');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-analytics', period],
    queryFn: async () => (await api.get('/admin/analytics', { params: { period } })).data.data,
  });

  if (isLoading) return <SkeletonCard className="h-96" />;
  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Business Analytics</h1>
          <p className="text-sm text-[var(--color-muted)]">Live on-the-fly aggregations — revenue, retention, waste, profit &amp; coupons</p>
        </div>
        <div className="flex gap-2">
          {['7', '30', '90'].map((d) => (
            <PillButton key={d} size="sm" variant={period === d ? 'primary' : 'secondary'} onClick={() => setPeriod(d)}>
              {d} Days
            </PillButton>
          ))}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <BrandCard className="p-4"><p className="text-xs text-[var(--color-muted)]">Revenue</p><p className="font-serif text-2xl font-bold text-[var(--color-primary)]">₹{s.totalRevenue}</p><p className="text-[11px] text-[var(--color-muted)]">{s.totalOrders} orders · AOV ₹{s.avgOrderValue}</p></BrandCard>
        <BrandCard className="p-4"><p className="text-xs text-[var(--color-muted)]">Est. Net Profit</p><p className="font-serif text-2xl font-bold text-[var(--color-primary)]">₹{s.estimatedProfit}</p><p className="text-[11px] text-[var(--color-muted)]">Purchases ₹{s.purchaseCost} · Waste ₹{s.wasteLoss}</p></BrandCard>
        <BrandCard className="p-4"><p className="text-xs text-[var(--color-muted)]">Customer Retention</p><p className="font-serif text-2xl font-bold text-[var(--color-primary)]">{s.retentionRate}%</p><p className="text-[11px] text-[var(--color-muted)]">+{s.newCustomersInPeriod} new customers</p></BrandCard>
        <BrandCard className="p-4"><p className="text-xs text-[var(--color-muted)]">Est. Monthly Sub MRR</p><p className="font-serif text-2xl font-bold text-[var(--color-primary)]">₹{s.monthlyRecurringEstimate}</p><p className="text-[11px] text-[var(--color-muted)]">{s.activeSubscribers} active plans</p></BrandCard>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <BrandCard className="p-6">
          <h2 className="font-serif text-lg font-semibold text-[var(--color-primary)] mb-4">Daily Revenue (₹)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.daily || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(44,74,59,0.1)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="#2C4A3B" fill="#C07C92" fillOpacity={0.28} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </BrandCard>

        <BrandCard className="p-6">
          <h2 className="font-serif text-lg font-semibold text-[var(--color-primary)] mb-4">Top Bowls (Regular &amp; Large)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.popularProducts || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(44,74,59,0.1)" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="quantity" fill="#2C4A3B" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </BrandCard>
      </div>

      {/* Coupon Campaign Performance */}
      <BrandCard className="p-6 space-y-3">
        <h2 className="font-serif text-lg font-semibold text-[var(--color-primary)]">Coupon Campaign Performance</h2>
        {(data?.couponPerformance || []).length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">No coupon redemptions in this period yet.</p>
        ) : (
          <div className="grid sm:grid-cols-3 gap-3">
            {data.couponPerformance.map((c: any) => (
              <div key={c.code} className="p-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs space-y-1">
                <p className="font-mono font-bold text-sm text-[var(--color-primary)]">{c.code}</p>
                <p>Redemptions: <strong>{c.redemptions}</strong></p>
                <p>Revenue Generated: <strong>₹{c.revenueGenerated.toFixed(0)}</strong></p>
                <p>Discount Given: ₹{c.discountGiven.toFixed(0)}</p>
              </div>
            ))}
          </div>
        )}
      </BrandCard>
    </div>
  );
}
