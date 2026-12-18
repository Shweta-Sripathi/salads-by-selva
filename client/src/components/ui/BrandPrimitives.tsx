import React from 'react';
import { Sparkles, Sun, Moon, X } from 'lucide-react';
import { useThemeStore } from '../../store';

/**
 * Official Salads *by* Selva wordmark ("by" always italic dusty-rose accent).
 */
export function BrandWordmark({
  size = 'md',
  showTagline = false,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}) {
  const sizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-3xl',
  };
  return (
    <div className={`inline-flex flex-col ${className}`}>
      <span className={`font-serif font-semibold tracking-tight text-[var(--color-primary)] ${sizes[size]}`}>
        Salads{' '}
        <span className="italic font-normal text-[var(--color-accent-ink)]">by</span>{' '}
        Selva
      </span>
      {showTagline && (
        <span className="text-[10px] tracking-[0.22em] uppercase text-[var(--color-muted)] font-medium">
          Eat Well • Live Better
        </span>
      )}
    </div>
  );
}

/**
 * Rounded-full brand pill button (primary forest, rose accent, whatsapp, outline).
 */
export function PillButton({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'whatsapp' | 'rose' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] hover:opacity-92 shadow-sm',
    secondary:
      'bg-[var(--color-surface)] text-[var(--color-primary)] border border-[var(--color-border)] hover:bg-[var(--color-bg-deep)]',
    whatsapp: 'bg-[#25D366] text-white hover:bg-[#1EB858] shadow-sm',
    rose: 'bg-[var(--color-accent)] text-white hover:opacity-92 shadow-sm',
    ghost: 'bg-transparent text-[var(--color-text)] hover:bg-[var(--color-bg-deep)]',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
  };
  const sizes = {
    sm: 'px-3.5 py-2 text-xs',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-7 py-3.5 text-base',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Warm Brand Card surface.
 */
export function BrandCard({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Branded Empty State — extends the live site's dashed-border sparkle "More on the way" card!
 */
export function EmptyState({
  title = 'More on the way',
  description = 'Fresh items and updates will appear here soon.',
  action,
  className = '',
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-3xl border-2 border-dashed border-[var(--color-accent)]/45 bg-[var(--color-surface)]/70 p-10 text-center flex flex-col items-center justify-center ${className}`}
    >
      <div className="w-12 h-12 rounded-full bg-[var(--color-accent-soft)] flex items-center justify-center text-[var(--color-accent-ink)] mb-4">
        <Sparkles className="w-5 h-5" />
      </div>
      <h3 className="font-serif text-xl font-medium text-[var(--color-primary)] mb-1.5">{title}</h3>
      <p className="text-sm text-[var(--color-muted)] max-w-md mb-5">{description}</p>
      {action}
    </div>
  );
}

/**
 * Light / Warm Dark Mode toggle button.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useThemeStore();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
      className={`w-10 h-10 rounded-full flex items-center justify-center border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-primary)] hover:bg-[var(--color-bg-deep)] transition-colors cursor-pointer ${className}`}
    >
      {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
    </button>
  );
}

/**
 * Order / Payment / Subscription status badge.
 */
export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PENDING_PAYMENT: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
    PENDING: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
    PAYMENT_VERIFIED: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
    VERIFIED: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
    CONFIRMED: 'bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-200',
    PREPARING: 'bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200',
    PACKED: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-200',
    OUT_FOR_DELIVERY: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-200',
    DELIVERED: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
    ACTIVE: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
    PAUSED: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
    CANCELLED: 'bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200',
    REJECTED: 'bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200',
    REFUNDED: 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100',
    OPEN: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
    IN_PROGRESS: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
    RESOLVED: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  };
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold tracking-wide ${
        styles[status] || 'bg-[var(--color-bg-deep)] text-[var(--color-text)]'
      }`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

/**
 * Reusable accessible modal dialog.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-serif text-xl font-semibold text-[var(--color-primary)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--color-bg-deep)] text-[var(--color-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SkeletonCard({ className = 'h-48' }: { className?: string }) {
  return <div className={`skeleton rounded-3xl ${className}`} />;
}
