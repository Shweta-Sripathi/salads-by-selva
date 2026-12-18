import { Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { BrandCard, BrandWordmark } from '../../components/ui/BrandPrimitives';

function PolicyShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-[var(--color-muted)] hover:text-[var(--color-primary)]">
            <ArrowLeft className="w-4 h-4" /> Home
          </Link>
          <BrandWordmark size="sm" />
        </div>
        <BrandCard className="p-6 sm:p-10 space-y-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--color-accent-ink)] font-semibold">{subtitle}</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[var(--color-primary)] mt-1">{title}</h1>
          </div>
          <div className="space-y-4 text-sm text-[var(--color-text)]/85 leading-relaxed">{children}</div>
        </BrandCard>
      </div>
    </div>
  );
}

export function AboutFAQ() {
  return (
    <PolicyShell title="About Salads by Selva & FAQ" subtitle="A Home-Based Healthy Food Brand">
      <div className="flex flex-col sm:flex-row gap-6 items-center pb-4 border-b border-[var(--color-border)]">
        <img src="/founder.jpg?v=2" alt="Selva Priya" className="w-28 h-28 rounded-full object-cover object-[50%_20%] border-2 border-[var(--color-accent)]" />
        <p>
          <strong>Selva Priya</strong> — an English teacher by profession and a passionate home cook — founded Salads{' '}
          <em>by</em> Selva to make clean, freshly prepared bowls and traditional
          detox drinks an effortless daily habit.
        </p>
      </div>
      <div className="grid sm:grid-cols-3 gap-4 py-2">
        <div className="p-4 rounded-2xl bg-[var(--color-bg)]">
          <MapPin className="w-4 h-4 text-[var(--color-primary)] mb-1" />
          <p className="font-semibold text-xs">Kitchen Location</p>
          <p className="text-xs text-[var(--color-muted)]">Madipakkam, Chennai 600091</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--color-bg)]">
          <Clock className="w-4 h-4 text-[var(--color-primary)] mb-1" />
          <p className="font-semibold text-xs">Daily Order Cutoff</p>
          <p className="text-xs text-[var(--color-muted)]">6:00 PM for next-day delivery</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--color-bg)]">
          <ShieldCheck className="w-4 h-4 text-[var(--color-primary)] mb-1" />
          <p className="font-semibold text-xs">Zero Overnight Storage</p>
          <p className="text-xs text-[var(--color-muted)]">Prepared fresh to order daily</p>
        </div>
      </div>
      <h2 className="font-serif text-xl text-[var(--color-primary)] pt-2">Frequently Asked Questions</h2>
      <p><strong>1. Why is there a 6:00 PM cutoff?</strong><br />We source fresh vegetables and fruits early every morning strictly for confirmed orders, ensuring zero waste and peak crispness.</p>
      <p><strong>2. Do you offer both Regular and Large bowls?</strong><br />Yes! Most salads, bowls, and juices can be ordered in Regular or Large sizes directly on the menu.</p>
      <p><strong>3. Can I pause or skip a day on my subscription?</strong><br />Yes — pause anytime (your end date extends automatically) or skip any upcoming day before 6:00 PM for instant proration credit.</p>
    </PolicyShell>
  );
}

export function PrivacyPolicy() {
  return (
    <PolicyShell title="Privacy Policy" subtitle="Compliance & Trust">
      <p>Salads <em>by</em> Selva ("we", "our") respects your privacy. This policy explains how we collect and protect information when you order from our home-based cloud kitchen platform.</p>
      <h2 className="font-serif text-lg text-[var(--color-primary)]">1. Information We Collect</h2>
      <p>Name, email address, mobile number (for delivery &amp; WhatsApp order updates), saved delivery addresses, dietary preferences, and UPI payment proof references.</p>
      <h2 className="font-serif text-lg text-[var(--color-primary)]">2. How We Use It</h2>
      <p>Strictly to prepare and deliver your orders, send order/subscription alerts, verify UPI payments, and improve menu offerings. We never sell customer data to third parties.</p>
      <h2 className="font-serif text-lg text-[var(--color-primary)]">3. Data Security &amp; Deletion</h2>
      <p>Authentication and database storage are secured via Supabase PostgreSQL with Row-Level Security (RLS). Email us anytime to request account or data deletion.</p>
    </PolicyShell>
  );
}

export function TermsOfService() {
  return (
    <PolicyShell title="Terms of Service" subtitle="Legal">
      <p>By placing an order or subscription with Salads <em>by</em> Selva, you agree to the following terms:</p>
      <ul className="list-disc pl-5 space-y-2">
        <li>All one-time orders for next-day delivery must be placed before the daily 6:00 PM cutoff.</li>
        <li>Orders are confirmed upon verification of the customer’s UPI / GPay payment proof.</li>
        <li>Customers must disclose food allergies in the item special-instructions field before checkout.</li>
        <li>Delivery availability is subject to serviceable pincodes and per-slot kitchen capacity.</li>
      </ul>
    </PolicyShell>
  );
}

export function RefundPolicy() {
  return (
    <PolicyShell title="Refund & Cancellation Policy" subtitle="Fair & Transparent">
      <p>Because every Salads <em>by</em> Selva bowl is prepared fresh to order with perishable produce:</p>
      <ul className="list-disc pl-5 space-y-2">
        <li><strong>One-Time Orders:</strong> Full cancellation &amp; UPI refund is available anytime before preparation starts (before 6:00 PM the evening prior to delivery).</li>
        <li><strong>Subscription Skips:</strong> Skip any scheduled delivery before 6:00 PM the day prior and receive 100% per-delivery value as instant subscription credit.</li>
        <li><strong>Subscription Pauses &amp; Cancellations:</strong> Pausing automatically extends your plan end date. Cancelling refunds the prorated value of all remaining unserved deliveries + existing credit balance within 3–5 business days via UPI.</li>
        <li><strong>Quality Concerns:</strong> If anything arrives damaged or below our home-kitchen standard, raise a support ticket on your order within 4 hours for a replacement or refund.</li>
      </ul>
    </PolicyShell>
  );
}
