import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Heart, Plus, Star, Flame } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { useAuthStore, useCartStore, PortionSize } from '../../store';
import { BrandCard, PillButton, EmptyState, SkeletonCard } from '../../components/ui/BrandPrimitives';

const TAGS = ['All', 'Vegan', 'Vegetarian', 'High-Protein', 'Detox', 'Gluten-Free', 'Bestseller'];

export default function Menu() {
  const { isAuthenticated } = useAuthStore();
  const { addItem } = useCartStore();
  const qc = useQueryClient();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedSizes, setSelectedSizes] = useState<Record<string, PortionSize>>({});

  const { data: categories = [] } = useQuery({
    queryKey: ['menu-categories'],
    queryFn: async () => (await api.get('/menu/categories')).data.data,
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['menu-items', selectedCategory, selectedTag, search],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (selectedCategory !== 'all') params.category = selectedCategory;
      if (selectedTag !== 'All') params.tag = selectedTag;
      if (search.trim()) params.search = search.trim();
      return (await api.get('/menu/items', { params })).data.data;
    },
  });

  const { data: wishlist = [] } = useQuery({
    queryKey: ['my-wishlist'],
    queryFn: async () => (await api.get('/reviews/wishlist')).data.data,
    enabled: isAuthenticated,
  });

  const wishlistIds = new Set((wishlist || []).map((w: any) => w.menu_item_id));

  const toggleWishlist = useMutation({
    mutationFn: async (menuItemId: string) => (await api.post(`/reviews/wishlist/${menuItemId}`)).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['my-wishlist'] });
      toast.success(res.message);
    },
    onError: () => toast.error('Sign in to save favorites'),
  });

  const handleAddToCart = (item: any) => {
    const size: PortionSize =
      selectedSizes[item.id] === 'LARGE' && item.has_large_size ? 'LARGE' : 'REGULAR';
    const price =
      size === 'LARGE'
        ? Number(item.large_discount_price || item.large_price)
        : Number(item.regular_discount_price || item.regular_price);
    const servingSize =
      size === 'LARGE' ? item.large_serving_size || '450g' : item.regular_serving_size || '300g';

    addItem({
      menuItemId: item.id,
      name: item.name,
      size,
      servingSize,
      price,
      imageUrl: item.image_url,
    });
    toast.success(`Added ${item.name} (${size === 'LARGE' ? 'Large' : 'Regular'})`);
  };

  return (
    <div className="space-y-6">
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent-ink)]">
            Salads by Selva · Daily Menu
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[var(--color-primary)] mt-1">
            Daily Salads, Bowls &amp; Detox Drinks
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-1">
            Order before 6:00 PM for fresh next-day delivery. Pick Regular or Large portions on every eligible bowl.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search salads, paneer, juice..."
            className="w-full pl-11 pr-4 py-3 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium shrink-0 transition cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
              : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)]'
          }`}
        >
          All Offerings
        </button>
        {categories.map((cat: any) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.slug)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium shrink-0 transition cursor-pointer ${
              selectedCategory === cat.slug
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
                : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)]'
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      {/* Dietary Tag Filter */}
      <div className="flex gap-2 flex-wrap">
        {TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
              selectedTag === tag
                ? 'bg-[var(--color-accent)] text-white'
                : 'bg-[var(--color-bg-deep)] text-[var(--color-muted)] hover:text-[var(--color-primary)]'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Menu Grid */}
      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <SkeletonCard key={n} className="h-96" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching bowls right now"
          description="Try clearing your filter or check back soon — Chef Selva adds fresh seasonal specials every week."
          action={
            <PillButton
              variant="secondary"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedTag('All');
                setSearch('');
              }}
            >
              Reset Filters
            </PillButton>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item: any) => {
            const currentSize: PortionSize =
              selectedSizes[item.id] === 'LARGE' && item.has_large_size ? 'LARGE' : 'REGULAR';
            const displayPrice =
              currentSize === 'LARGE'
                ? Number(item.large_discount_price || item.large_price)
                : Number(item.regular_discount_price || item.regular_price);
            const displayServing =
              currentSize === 'LARGE'
                ? item.large_serving_size || '450g'
                : item.regular_serving_size || '300g';
            const liked = wishlistIds.has(item.id);

            return (
              <BrandCard key={item.id} className="overflow-hidden flex flex-col">
                <div className="relative h-52 bg-[var(--color-bg-deep)]">
                  <Link to={`/products/${item.slug}`}>
                    <img
                      src={item.image_url || '/logo.jpg'}
                      alt={item.name}
                      loading="lazy"
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#20372B]/80 via-transparent to-transparent" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => toggleWishlist.mutate(item.id)}
                    aria-label="Toggle favorite"
                    className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-[#2C4A3B] flex items-center justify-center shadow cursor-pointer"
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-[#C07C92] text-[#C07C92]' : ''}`} />
                  </button>

                  <div className="absolute bottom-3 left-4 right-4 text-[#F8F1E4]">
                    {item.tagline && (
                      <p className="text-[11px] uppercase tracking-wider text-[#EAB8C9] font-medium">{item.tagline}</p>
                    )}
                    <Link to={`/products/${item.slug}`} className="font-serif text-xl font-semibold hover:underline">
                      {item.name}
                    </Link>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--color-muted)] line-clamp-2 leading-relaxed">{item.description}</p>

                    <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-[var(--color-accent-ink)]" />
                        {item.nutrition_info?.calories || 0} kcal · {item.nutrition_info?.protein || 0}g protein
                      </span>
                      {item.review_count > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-300">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {item.avg_rating}
                        </span>
                      )}
                    </div>

                    {/* Regular & Large Toggle (Shown whenever Large is enabled by Chef!) */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSizes((s) => ({ ...s, [item.id]: 'REGULAR' }))}
                        className={`px-3 py-2 rounded-2xl border text-left transition cursor-pointer ${
                          currentSize === 'REGULAR'
                            ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                            : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                        }`}
                      >
                        <span className="block text-[10px] opacity-80">Regular · {item.regular_serving_size}</span>
                        <span className="font-semibold text-sm">₹{item.regular_discount_price || item.regular_price}</span>
                      </button>

                      {item.has_large_size && item.large_price ? (
                        <button
                          type="button"
                          onClick={() => setSelectedSizes((s) => ({ ...s, [item.id]: 'LARGE' }))}
                          className={`px-3 py-2 rounded-2xl border text-left transition cursor-pointer ${
                            currentSize === 'LARGE'
                              ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                              : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                          }`}
                        >
                          <span className="block text-[10px] opacity-80">Large · {item.large_serving_size || '450g'}</span>
                          <span className="font-semibold text-sm">₹{item.large_discount_price || item.large_price}</span>
                        </button>
                      ) : (
                        <div className="px-3 py-2 rounded-2xl border border-dashed border-[var(--color-border)] flex items-center justify-center text-[11px] text-[var(--color-muted)]">
                          Standard Size
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--color-border)]">
                    <div>
                      <p className="text-[11px] text-[var(--color-muted)]">{displayServing}</p>
                      <p className="font-serif text-xl font-bold text-[var(--color-primary)]">₹{displayPrice}</p>
                    </div>
                    <PillButton size="sm" onClick={() => handleAddToCart(item)}>
                      <Plus className="w-4 h-4" /> Add
                    </PillButton>
                  </div>
                </div>
              </BrandCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
