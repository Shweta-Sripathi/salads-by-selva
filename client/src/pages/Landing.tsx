import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  Leaf,
  Heart,
  ShieldCheck,
  Sparkles,
  Wallet,
  Activity,
  MapPin,
  MessageCircle,
  Instagram,
  ArrowRight,
  CheckCircle2,
  XCircle,
  ShoppingBag,
} from 'lucide-react';
import api from '../lib/api';
import { useSeo } from '../lib/seo';
import { useAuthStore, useCartStore } from '../store';
import {
  BrandWordmark,
  PillButton,
  ThemeToggle,
  EmptyState,
} from '../components/ui/BrandPrimitives';
import FloatingWhatsApp from '../components/FloatingWhatsApp';
import CartDrawer from '../components/CartDrawer';

const BENEFITS = [
  { icon: Leaf, title: 'Freshly Prepared', desc: 'Made to order, never stockpiled — every bowl is put together close to delivery.' },
  { icon: Heart, title: 'Homemade With Care', desc: 'No factory lines, no shortcuts — just a warm home kitchen and attention to every detail.' },
  { icon: Sparkles, title: 'Quality Ingredients', desc: 'Chosen deliberately every morning for nutrition, crunch, and honest flavour.' },
  { icon: Wallet, title: 'Affordable Choices', desc: 'Healthy eating shouldn’t be a luxury. Priced to fit your everyday routine.' },
  { icon: ShieldCheck, title: 'Hygienic Preparation', desc: 'High home-hygiene standards followed at every step, from wash to eco-bowl.' },
  { icon: Activity, title: 'Health-Focused Lifestyle', desc: 'Built around real habits, not fads — food that fits a life you want to live.' },
];

const FALLBACK_SIGNATURE = [
  {
    slug: 'rajma-salad',
    name: 'Rajma Salad',
    tagline: 'Protein-packed & hearty',
    regular_price: 149,
    has_large_size: true,
    large_price: 219,
    image_url: 'https://salad-by-selva.vercel.app/offerings/rajma-salad.jpg',
  },
  {
    slug: 'sweet-corn-cucumber',
    name: 'Sweet Corn Cucumber Salad',
    tagline: 'Light & refreshing',
    regular_price: 129,
    has_large_size: true,
    large_price: 189,
    image_url: 'https://salad-by-selva.vercel.app/offerings/sweet-corn-cucumber.jpg',
  },
  {
    slug: 'paneer-protein-bowl',
    name: 'Paneer Protein Bowl',
    tagline: 'The everyday favourite',
    regular_price: 189,
    has_large_size: true,
    large_price: 269,
    image_url: 'https://salad-by-selva.vercel.app/offerings/paneer-protein-bowl.jpg',
  },
  {
    slug: 'fruit-bowl',
    name: 'Seasonal Fruit Bowl',
    tagline: 'Seasonal & vibrant',
    regular_price: 139,
    has_large_size: true,
    large_price: 199,
    image_url: 'https://salad-by-selva.vercel.app/offerings/fruit-bowl.jpg',
  },
  {
    slug: 'abc-juice',
    name: 'ABC Juice',
    tagline: 'Apple · Beetroot · Carrot',
    regular_price: 99,
    has_large_size: true,
    large_price: 149,
    image_url: 'https://salad-by-selva.vercel.app/offerings/abc-juice.jpg',
  },
  {
    slug: 'ash-gourd-juice',
    name: 'Ash Gourd Juice',
    tagline: 'A quiet morning ritual',
    regular_price: 79,
    has_large_size: false,
    large_price: null,
    image_url: 'https://salad-by-selva.vercel.app/offerings/ash-gourd-juice%20(2).jpg',
  },
];

let hasPlayedLandingIntro = false;

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();
  const { toggleCart, itemCount } = useCartStore();
  const [introPhase, setIntroPhase] = useState<'logo' | 'writing' | 'docked'>(() =>
    hasPlayedLandingIntro ? 'docked' : 'logo'
  );
  const [pincode, setPincode] = useState('');
  const [pinResult, setPinResult] = useState<{ serviceable: boolean; message: string } | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  useEffect(() => {
    if (introPhase === 'docked') return;
    const t1 = setTimeout(() => setIntroPhase('writing'), 850);
    const t2 = setTimeout(() => {
      hasPlayedLandingIntro = true;
      setIntroPhase('docked');
    }, 2650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const skipIntro = () => {
    hasPlayedLandingIntro = true;
    setIntroPhase('docked');
  };

  useSeo({
    title: 'Salads by Selva — Eat Well • Live Better',
    description:
      'Fresh salads, fruit bowls, paneer protein bowls, and traditional detox drinks prepared with care by Selva Priya.',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'FoodEstablishment',
      name: 'Salads by Selva',
      description: 'A home-based healthy food brand by Selva Priya.',
      servesCuisine: ['Salads', 'Healthy Food', 'Fruit Bowls', 'Detox Drinks'],
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Madipakkam, Chennai',
        addressRegion: 'Tamil Nadu',
        postalCode: '600091',
        addressCountry: 'IN',
      },
    },
  });

  const { data: liveMenu } = useQuery({
    queryKey: ['public-menu-preview'],
    queryFn: async () => {
      const { data } = await api.get('/menu/items?limit=6');
      return data.data;
    },
    retry: false,
  });

  const { data: settings } = useQuery({
    queryKey: ['public-settings'],
    queryFn: async () => {
      const { data } = await api.get('/settings');
      return data.data;
    },
    retry: false,
  });

  const showcaseItems = liveMenu && liveMenu.length > 0 ? liveMenu : FALLBACK_SIGNATURE;
  const whatsappNumber = settings?.whatsapp_number || '919940464150';
  const instagramUrl = settings?.instagram_url || 'https://instagram.com/saladsbyselva';

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pincode)) {
      setPinResult({ serviceable: false, message: 'Please enter a valid 6-digit Chennai pincode.' });
      return;
    }
    setCheckingPin(true);
    try {
      const { data } = await api.get(`/slots/check-pincode/${pincode}`);
      setPinResult(data.data);
    } catch {
      const localMatch = ['600091', '600088', '600042', '600061', '600117', '600100', '600043', '600073'].includes(pincode);
      setPinResult({
        serviceable: localMatch,
        message: localMatch
          ? 'Yes! We deliver fresh daily to your pincode.'
          : 'Outside our regular delivery zone — chat with us on WhatsApp for special orders!',
      });
    } finally {
      setCheckingPin(false);
    }
  };

  const portalTarget =
    user?.role === 'ADMIN'
      ? '/app/admin/dashboard'
      : user?.role === 'CHEF'
      ? '/app/chef/dashboard'
      : '/menu';

  const isDocked = introPhase === 'docked';

  return (
    <LayoutGroup>
      <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
        {/* ============ CINEMATIC BRAND INTRO OVERLAY ============ */}
        <AnimatePresence>
          {!isDocked && (
            <motion.div
              key="brand-intro-backdrop"
              onClick={skipIntro}
              initial={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] } }}
              className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--color-bg)] cursor-pointer overflow-hidden px-6"
            >
              {/* Subtle warm ambient botanical glow */}
              <motion.div
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1.25, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.4, ease: 'easeOut' }}
                className="pointer-events-none absolute w-[460px] h-[460px] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(192,124,146,0.16) 0%, rgba(44,74,59,0.06) 45%, transparent 72%)',
                }}
              />

              {/* Centered Brand Logo — glides smoothly to top-left navbar via shared layoutId */}
              <motion.div
                layoutId="sbs-brand-logo"
                initial={{ scale: 0.68, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border-2 border-[var(--color-accent)]/70 shadow-[0_24px_60px_-15px_rgba(44,74,59,0.28)]"
              >
                <img
                  src="/logo.jpg"
                  alt="Salads by Selva Logo"
                  className="w-full h-full object-cover"
                />
              </motion.div>

              {/* Floating Cinematic Writing Reveal directly below logo */}
              <div className="relative z-10 mt-6 h-20 flex flex-col items-center justify-start">
                {introPhase === 'writing' && (
                  <>
                    <motion.div
                      layoutId="sbs-brand-wordmark"
                      initial={{ opacity: 0, y: 14, clipPath: 'inset(0 100% 0 0)' }}
                      animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0% 0 0)' }}
                      transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
                      className="font-serif text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--color-primary)] whitespace-nowrap"
                    >
                      Salads{' '}
                      <span className="italic font-normal text-[var(--color-accent-ink)]">by</span>{' '}
                      Selva
                    </motion.div>

                    <motion.div
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{ duration: 0.7, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="w-28 h-[1.5px] bg-[var(--color-accent)]/60 mt-3 origin-center"
                    />

                    <motion.p
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.7, delay: 0.6, ease: 'easeOut' }}
                      className="mt-2.5 text-[11px] tracking-[0.28em] uppercase font-medium text-[var(--color-muted)]"
                    >
                      Eat Well • Live Better
                    </motion.p>
                  </>
                )}
              </div>

              <span className="absolute bottom-8 text-[11px] tracking-widest uppercase text-[var(--color-muted)]/70">
                Tap anywhere to skip
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header */}
        <header className="sticky top-0 z-40 bg-[var(--color-bg)]/90 backdrop-blur-md border-b border-[var(--color-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-3 min-w-[180px]">
              {isDocked && (
                <>
                  <motion.div
                    layoutId="sbs-brand-logo"
                    transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                    className="w-11 h-11 rounded-full overflow-hidden border border-[var(--color-accent)]/60 shrink-0"
                  >
                    <img
                      src="/logo.jpg"
                      alt="Salads by Selva Logo"
                      className="w-full h-full object-cover"
                    />
                  </motion.div>
                  <div className="inline-flex flex-col">
                    <motion.span
                      layoutId="sbs-brand-wordmark"
                      transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                      className="font-serif font-semibold tracking-tight text-[var(--color-primary)] text-xl whitespace-nowrap"
                    >
                      Salads{' '}
                      <span className="italic font-normal text-[var(--color-accent-ink)]">by</span>{' '}
                      Selva
                    </motion.span>
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.35, duration: 0.45 }}
                      className="text-[10px] tracking-[0.22em] uppercase text-[var(--color-muted)] font-medium"
                    >
                      Eat Well • Live Better
                    </motion.span>
                  </div>
                </>
              )}
            </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--color-text)]">
            <a href="#founder" className="hover:text-[var(--color-primary)]">Founder</a>
            <a href="#offerings" className="hover:text-[var(--color-primary)]">Offerings</a>
            <a href="#packages" className="hover:text-[var(--color-primary)]">Subscriptions</a>
            <Link to="/about" className="hover:text-[var(--color-primary)]">About &amp; FAQ</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={toggleCart}
              aria-label="Open cart"
              className="relative w-10 h-10 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-center text-[var(--color-primary)] cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {itemCount() > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[var(--color-accent)] text-white text-[10px] font-bold flex items-center justify-center">
                  {itemCount()}
                </span>
              )}
            </button>
            <PillButton size="sm" onClick={() => navigate(isAuthenticated ? portalTarget : '/login')}>
              {isAuthenticated ? 'Open Portal' : 'Order / Sign In'}
            </PillButton>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden py-14 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-[1.1fr_0.9fr] gap-12 items-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)] text-xs font-semibold tracking-wider uppercase mb-5">
              <Leaf className="w-3.5 h-3.5" /> A home-based healthy food brand
            </span>
            <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tight text-[var(--color-primary)] leading-[1.04]">
              Fresh.
              <br />
              Wholesome.
              <br />
              <span className="italic font-normal text-[var(--color-accent-ink)]">Homemade.</span>
            </h1>
            <p className="mt-6 text-base sm:text-lg text-[var(--color-muted)] max-w-xl leading-relaxed">
              Fresh salads, vibrant fruit bowls, paneer protein bowls, and traditional cold-pressed detox juices —
              prepared fresh in Regular &amp; Large portions every morning by Selva Priya.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <PillButton size="lg" onClick={() => navigate('/menu')}>
                Explore Full Menu <ArrowRight className="w-4 h-4" />
              </PillButton>
              <a
                href={`https://wa.me/${whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#25D366] hover:bg-[#1EB858] text-white font-medium transition shadow-sm"
              >
                <MessageCircle className="w-5 h-5" /> Order on WhatsApp
              </a>
            </div>

            {/* Delivery Pincode Checker */}
            <form onSubmit={handleCheckPincode} className="mt-8 max-w-md">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)] mb-2">
                Check Delivery Availability
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit pincode (e.g. 600091)"
                  className="flex-1 px-4 py-2.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                />
                <PillButton type="submit" variant="secondary" disabled={checkingPin}>
                  {checkingPin ? 'Checking...' : 'Check'}
                </PillButton>
              </div>
              {pinResult && (
                <p
                  className={`mt-2 text-xs flex items-center gap-1.5 font-medium ${
                    pinResult.serviceable ? 'text-emerald-700 dark:text-emerald-300' : 'text-[var(--color-accent-ink)]'
                  }`}
                >
                  {pinResult.serviceable ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                  {pinResult.message}
                </p>
              )}
            </form>
          </motion.div>

          {/* Organic-framed Hero Logo / Dish Visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7 }}
            className="relative flex items-center justify-center"
          >
            <div className="relative w-72 h-72 sm:w-96 sm:h-96 organic-blob bg-gradient-to-br from-[#C07C92]/25 via-[#EFE5D2] to-[#2C4A3B]/15 p-5 shadow-[var(--shadow-soft)]">
              <img
                src="/logo.jpg"
                alt="Salads by Selva — Eat Well Live Better"
                className="w-full h-full object-cover rounded-full border-4 border-[var(--color-surface)] shadow-xl"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Founder Story Section */}
      <section id="founder" className="py-20 bg-[var(--color-bg-deep)] border-y border-[var(--color-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-[0.85fr_1.15fr] gap-12 items-center">
          <div className="flex justify-center">
            <div className="relative w-64 h-80 sm:w-80 sm:h-96 organic-blob overflow-hidden border-4 border-[var(--color-surface)] shadow-[var(--shadow-soft)]">
              <img
                src="/founder.jpg?v=2"
                alt="Selva Priya — Founder of Salads by Selva"
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>

          <div className="space-y-5">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
              Meet the Founder
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--color-primary)]">
              Selva Priya — <span className="italic font-normal">teacher by profession, home cook by passion.</span>
            </h2>
            <p className="text-[var(--color-text)]/85 leading-relaxed">
              Started from a sunlit home kitchen, Salads <em>by</em> Selva was
              born from a simple belief: eating clean shouldn’t feel boring, overpriced, or rushed. Every bowl is
              washed, chopped, and seasoned fresh on the day of delivery — never stored overnight.
            </p>
            <blockquote className="rounded-3xl bg-[var(--color-surface)] border-l-4 border-[var(--color-accent)] p-6 shadow-sm">
              <p className="font-serif italic text-lg text-[var(--color-primary)] leading-relaxed">
                “Good health is built quietly in the bowls you choose every single day. When you eat well from a
                kitchen that cares, living better follows naturally.”
              </p>
              <footer className="mt-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-accent-ink)]">
                — Selva Priya, Founder
              </footer>
            </blockquote>
          </div>
        </div>
      </section>

      {/* Benefits Grid — 2-col Mobile / 3-col Desktop */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
              Why people choose us
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--color-primary)] mt-2">
              Built on habits, not hype
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {BENEFITS.map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.title}
                  className="group rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-7 shadow-[var(--shadow-card)] hover:-translate-y-1 transition-all"
                >
                  <div className="w-11 h-11 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-primary)] flex items-center justify-center mb-4 group-hover:bg-[var(--color-primary)] group-hover:text-[var(--color-primary-contrast)] transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-serif text-base sm:text-xl font-semibold text-[var(--color-primary)] mb-1.5">
                    {b.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">{b.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Offerings Showcase */}
      <section id="offerings" className="py-20 bg-[var(--color-bg-deep)] border-y border-[var(--color-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
                Fresh Daily Menu
              </span>
              <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--color-primary)] mt-2">
                Crafted in Regular &amp; Large Bowls
              </h2>
            </div>
            <PillButton onClick={() => navigate('/menu')}>
              View Full Menu &amp; Order <ArrowRight className="w-4 h-4" />
            </PillButton>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {showcaseItems.map((item: any) => (
              <Link
                key={item.slug}
                to={`/products/${item.slug}`}
                className="group relative rounded-3xl overflow-hidden bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] flex flex-col"
              >
                <div className="relative h-60 overflow-hidden bg-[var(--color-bg)]">
                  <img
                    src={item.image_url || '/logo.jpg'}
                    alt={item.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#20372B]/85 via-[#20372B]/20 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-[#F8F1E4]">
                    <p className="text-xs uppercase tracking-wider text-[#EAB8C9] font-medium">{item.tagline}</p>
                    <h3 className="font-serif text-xl font-semibold">{item.name}</h3>
                  </div>
                </div>
                <div className="p-4 flex items-center justify-between text-xs font-semibold">
                  <span className="px-3 py-1 rounded-full bg-[var(--color-bg)] text-[var(--color-primary)]">
                    Regular ₹{item.regular_price}
                  </span>
                  {item.has_large_size && item.large_price ? (
                    <span className="px-3 py-1 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                      Large ₹{item.large_price}
                    </span>
                  ) : (
                    <span className="text-[var(--color-muted)]">Single serving</span>
                  )}
                </div>
              </Link>
            ))}

            {/* Signature "More on the way" sparkle card */}
            <EmptyState
              title="More on the way"
              description="Seasonal millet bowls, sprouted chaats, and traditional Chennai wellness drinks rotate weekly."
              action={
                <PillButton variant="secondary" size="sm" onClick={() => navigate('/menu')}>
                  Explore Today’s Kitchen
                </PillButton>
              }
            />
          </div>
        </div>
      </section>

      {/* Subscription Packages */}
      <section id="packages" className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
              Flexible Subscriptions
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--color-primary)] mt-2">
              Consistent health, zero effort
            </h2>
            <p className="text-sm sm:text-base text-[var(--color-muted)] mt-3">
              Pick your bowls, pick your days, pause anytime, or skip a single delivery with instant proration credit.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { name: 'Weekly Fresh', badge: 'Save 5%', desc: 'Pick any days of the week with Regular or Large bowls.' },
              { name: 'Monthly Routine', badge: 'Save 12%', desc: 'Our most loved plan with automatic pause extensions.', highlight: true },
              { name: 'Family Wellness', badge: 'Save 15%', desc: 'Multi-bowl home deliveries customized for every family member.' },
              { name: 'Office / Team', badge: 'Save 18%', desc: 'Bulk fresh lunches & detox drinks delivered to Chennai teams.' },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl p-6 border flex flex-col justify-between ${
                  plan.highlight
                    ? 'bg-[#2C4A3B] text-[#F8F1E4] border-[#2C4A3B] shadow-xl'
                    : 'bg-[var(--color-surface)] border-[var(--color-border)]'
                }`}
              >
                <div>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-xs font-semibold mb-4 ${
                      plan.highlight
                        ? 'bg-[#C07C92] text-white'
                        : 'bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]'
                    }`}
                  >
                    {plan.badge}
                  </span>
                  <h3 className={`font-serif text-2xl font-semibold ${plan.highlight ? 'text-[#F8F1E4]' : 'text-[var(--color-primary)]'}`}>
                    {plan.name}
                  </h3>
                  <p className={`mt-2 text-sm leading-relaxed ${plan.highlight ? 'text-[#F8F1E4]/80' : 'text-[var(--color-muted)]'}`}>
                    {plan.desc}
                  </p>
                </div>
                <PillButton
                  variant={plan.highlight ? 'rose' : 'primary'}
                  className="w-full mt-6"
                  onClick={() => navigate(isAuthenticated ? '/app/customer/subscriptions' : '/login')}
                >
                  Build My Plan
                </PillButton>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Dark-Green Full-Bleed CTA Section */}
      <section className="bg-[#2C4A3B] text-[#F8F1E4] py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <p className="text-xs uppercase tracking-[0.25em] text-[#EAB8C9] font-semibold">
            Salads by Selva · Eat Well • Live Better
          </p>
          <h2 className="font-serif text-3xl sm:text-5xl font-semibold">
            Ready to start eating fresh every day?
          </h2>
          <p className="text-[#F8F1E4]/80 max-w-xl mx-auto text-sm sm:text-base">
            Place your order online before 6:00 PM for next-day morning, lunch, or evening fresh delivery — or say hello on WhatsApp.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#25D366] hover:bg-[#1EB858] text-white font-semibold"
            >
              <MessageCircle className="w-5 h-5" /> Chat on WhatsApp
            </a>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F8F1E4] font-semibold border border-white/20"
            >
              <Instagram className="w-5 h-5" /> Follow on Instagram
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[var(--color-bg-deep)] border-t border-[var(--color-border)] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <BrandWordmark size="md" showTagline />
            <p className="text-xs text-[var(--color-muted)] leading-relaxed">
              A home-based healthy food brand crafted with care by Selva Priya.
            </p>
          </div>
          <div>
            <h4 className="font-serif font-semibold text-[var(--color-primary)] mb-3">Explore</h4>
            <ul className="space-y-2 text-xs text-[var(--color-muted)]">
              <li><Link to="/menu" className="hover:text-[var(--color-primary)]">Daily Menu</Link></li>
              <li><Link to="/about" className="hover:text-[var(--color-primary)]">About &amp; FAQ</Link></li>
              <li><Link to="/login" className="hover:text-[var(--color-primary)]">Customer Portal</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-serif font-semibold text-[var(--color-primary)] mb-3">Policies</h4>
            <ul className="space-y-2 text-xs text-[var(--color-muted)]">
              <li><Link to="/privacy-policy" className="hover:text-[var(--color-primary)]">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-[var(--color-primary)]">Terms of Service</Link></li>
              <li><Link to="/refund-policy" className="hover:text-[var(--color-primary)]">Refund &amp; Cancellation Policy</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-serif font-semibold text-[var(--color-primary)] mb-3">Kitchen Location</h4>
            <p className="text-xs text-[var(--color-muted)]">
              {settings?.kitchen_address || 'Madipakkam, Chennai, Tamil Nadu 600091'}
            </p>
            <p className="text-xs text-[var(--color-muted)] mt-1">
              {settings?.contact_email || 'hello@saladsbyselva.com'}
            </p>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-[var(--color-border)] text-center text-xs text-[var(--color-muted)]">
          © {new Date().getFullYear()} Salads <em>by</em> Selva. Eat Well • Live Better.
        </div>
      </footer>

      <CartDrawer />
      <FloatingWhatsApp phone={whatsappNumber} />
      </div>
    </LayoutGroup>
  );
}
