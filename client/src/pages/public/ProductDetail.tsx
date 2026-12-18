import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Star, Check, ShoppingBag, Flame, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { useSeo } from '../../lib/seo';
import { useCartStore, PortionSize } from '../../store';
import { BrandCard, PillButton, SkeletonCard } from '../../components/ui/BrandPrimitives';

export default function ProductDetail() {
  const { slug } = useParams();
  const { addItem } = useCartStore();
  const [size, setSize] = useState<PortionSize>('REGULAR');

  const { data: item, isLoading } = useQuery({
    queryKey: ['product-slug', slug],
    queryFn: async () => {
      const { data } = await api.get(`/menu/items/slug/${slug}`);
      return data.data;
    },
    enabled: Boolean(slug),
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['product-reviews', item?.id],
    queryFn: async () => {
      const { data } = await api.get(`/reviews/item/${item.id}`);
      return data.data;
    },
    enabled: Boolean(item?.id),
  });

  useSeo({
    title: item ? `${item.name} — Salads by Selva` : 'Menu Item — Salads by Selva',
    description: item?.description || 'Fresh homemade salad bowl from Salads by Selva.',
    jsonLd: item
      ? {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: item.name,
          description: item.description,
          image: item.image_url,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'INR',
            price: item.regular_price,
            availability: item.is_available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          },
          ...(item.review_count > 0 && {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: item.avg_rating,
              reviewCount: item.review_count,
            },
          }),
        }
      : undefined,
  });

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-6">
        <SkeletonCard className="h-96" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl text-[var(--color-primary)]">Dish not found</h1>
        <Link to="/menu" className="text-sm underline text-[var(--color-accent-ink)]">
          Return to full menu
        </Link>
      </div>
    );
  }

  const activePrice = size === 'LARGE' && item.has_large_size ? Number(item.large_price) : Number(item.regular_price);
  const activeServing =
    size === 'LARGE' && item.has_large_size ? item.large_serving_size || '450g' : item.regular_serving_size || '300g';

  const handleAdd = () => {
    addItem({
      menuItemId: item.id,
      name: item.name,
      size,
      servingSize: activeServing,
      price: activePrice,
      imageUrl: item.image_url,
    });
    toast.success(`Added ${item.name} (${size === 'LARGE' ? 'Large' : 'Regular'}) to basket`);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <Link
        to="/menu"
        className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-primary)]"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Menu
      </Link>

      <BrandCard className="overflow-hidden grid md:grid-cols-2">
        <div className="h-72 md:h-auto bg-[var(--color-bg-deep)]">
          <img src={item.image_url || '/logo.jpg'} alt={item.name} className="w-full h-full object-cover" />
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {item.category && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                  {item.category.icon} {item.category.name}
                </span>
              )}
              {item.review_count > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {item.avg_rating} ({item.review_count})
                </span>
              )}
            </div>

            <div>
              <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">{item.name}</h1>
              {item.tagline && <p className="text-sm italic text-[var(--color-accent-ink)] mt-1">{item.tagline}</p>}
            </div>

            <p className="text-sm text-[var(--color-muted)] leading-relaxed">{item.description}</p>

            {/* Regular & Large Size Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">Select Portion Size</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSize('REGULAR')}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                    size === 'REGULAR'
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                      : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                  }`}
                >
                  <div className="text-xs opacity-80">Regular ({item.regular_serving_size})</div>
                  <div className="font-serif text-xl font-bold mt-0.5">₹{item.regular_price}</div>
                </button>

                {item.has_large_size && item.large_price && (
                  <button
                    type="button"
                    onClick={() => setSize('LARGE')}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      size === 'LARGE'
                        ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                        : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                    }`}
                  >
                    <div className="text-xs opacity-80">Large ({item.large_serving_size || '450g'})</div>
                    <div className="font-serif text-xl font-bold mt-0.5">₹{item.large_price}</div>
                  </button>
                )}
              </div>
            </div>

            {/* Nutrition */}
            {item.nutrition_info && (
              <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[var(--color-bg)] text-center">
                <div>
                  <p className="text-xs text-[var(--color-muted)] flex items-center justify-center gap-1">
                    <Flame className="w-3 h-3" /> kcal
                  </p>
                  <p className="font-bold text-sm">{item.nutrition_info.calories || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-[var(--color-muted)]">Protein</p>
                  <p className="font-bold text-sm">{item.nutrition_info.protein || 0}g</p>
                </div>
                <div>
                  <p className="text-xs text-[var(--color-muted)]">Carbs</p>
                  <p className="font-bold text-sm">{item.nutrition_info.carbs || 0}g</p>
                </div>
                <div>
                  <p className="text-xs text-[var(--color-muted)]">Fibre</p>
                  <p className="font-bold text-sm">{item.nutrition_info.fiber || 0}g</p>
                </div>
              </div>
            )}

            {/* Highlights */}
            {item.highlights?.length > 0 && (
              <ul className="space-y-1.5">
                {item.highlights.map((h: string) => (
                  <li key={h} className="text-xs text-[var(--color-text)] flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> {h}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <PillButton size="lg" className="w-full" onClick={handleAdd} disabled={!item.is_available}>
            <ShoppingBag className="w-4 h-4" />
            {item.is_available ? `Add ${size === 'LARGE' ? 'Large' : 'Regular'} · ₹${activePrice}` : 'Currently Sold Out'}
          </PillButton>
        </div>
      </BrandCard>

      {/* Verified Reviews */}
      <BrandCard className="p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-2xl font-semibold text-[var(--color-primary)]">Verified Customer Reviews</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">
            No reviews yet. Order this bowl and share your rating right after delivery!
          </p>
        ) : (
          <div className="space-y-4">
            {reviews.map((rev: any) => (
              <div key={rev.id} className="p-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)]">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-sm">{rev.customer?.name || 'Verified Customer'}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified Delivery
                  </span>
                </div>
                <div className="flex items-center gap-0.5 mb-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-3.5 h-3.5 ${n <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                    />
                  ))}
                </div>
                {rev.comment && <p className="text-sm text-[var(--color-muted)]">{rev.comment}</p>}
              </div>
            ))}
          </div>
        )}
      </BrandCard>
    </div>
  );
}
