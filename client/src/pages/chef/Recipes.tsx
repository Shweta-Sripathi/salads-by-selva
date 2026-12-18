import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Save, BookOpen } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { BrandCard, PillButton, EmptyState } from '../../components/ui/BrandPrimitives';

export default function Recipes() {
  const qc = useQueryClient();
  const [selectedItemId, setSelectedItemId] = useState('');
  const [instructions, setInstructions] = useState('');
  const [ingredients, setIngredients] = useState<Array<{ inventory_id: string; quantity_regular: number; quantity_large: number | ''; unit: string }>>([]);

  const { data: menuItems = [] } = useQuery({
    queryKey: ['chef-menu-items'],
    queryFn: async () => (await api.get('/menu/items/all')).data.data,
  });

  const { data: inventory = [] } = useQuery({
    queryKey: ['chef-inventory'],
    queryFn: async () => (await api.get('/inventory')).data.data,
  });

  const { data: recipes = [] } = useQuery({
    queryKey: ['chef-recipes'],
    queryFn: async () => (await api.get('/recipes')).data.data,
  });

  const loadRecipe = (menuItemId: string) => {
    setSelectedItemId(menuItemId);
    const existing = recipes.find((r: any) => r.menu_item_id === menuItemId);
    if (existing) {
      setInstructions(existing.instructions || '');
      setIngredients(
        (existing.ingredients || []).map((ing: any) => ({
          inventory_id: ing.inventory_id,
          quantity_regular: Number(ing.quantity_regular),
          quantity_large: ing.quantity_large != null ? Number(ing.quantity_large) : '',
          unit: ing.unit,
        }))
      );
    } else {
      setInstructions('');
      setIngredients([]);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () =>
      (
        await api.put(`/recipes/item/${selectedItemId}`, {
          instructions,
          ingredients: ingredients.map((i) => ({
            inventory_id: i.inventory_id,
            quantity_regular: Number(i.quantity_regular),
            quantity_large: i.quantity_large === '' ? null : Number(i.quantity_large),
            unit: i.unit,
          })),
        })
      ).data,
    onSuccess: () => {
      toast.success('Recipe saved! Auto-deduction & shopping list updated.');
      qc.invalidateQueries({ queryKey: ['chef-recipes'] });
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Save failed'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-primary)]">Ingredient-Linked Recipes</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Link every dish strictly to Inventory items so Regular &amp; Large orders auto-deduct stock atomically
        </p>
      </div>

      <div className="grid lg:grid-cols-[0.9fr_1.3fr] gap-6 items-start">
        <BrandCard className="p-5 space-y-2">
          <h2 className="font-serif text-lg font-semibold text-[var(--color-primary)] mb-2">Select Menu Item</h2>
          {menuItems.map((m: any) => {
            const hasRec = recipes.some((r: any) => r.menu_item_id === m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => loadRecipe(m.id)}
                className={`w-full p-3 rounded-2xl text-left text-sm flex items-center justify-between border transition cursor-pointer ${
                  selectedItemId === m.id
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)] border-[var(--color-primary)]'
                    : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                }`}
              >
                <span className="font-medium truncate">{m.name}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/15">
                  {hasRec ? 'Linked ✓' : 'No recipe'}
                </span>
              </button>
            );
          })}
        </BrandCard>

        <BrandCard className="p-6 space-y-4">
          {!selectedItemId ? (
            <EmptyState
              title="Pick a dish on the left"
              description="Define exact Regular & Large ingredient quantities linked to your kitchen inventory."
            />
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-semibold text-[var(--color-primary)] flex items-center gap-2">
                  <BookOpen className="w-5 h-5" /> Recipe Ingredients
                </h2>
                <PillButton
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setIngredients((prev) => [
                      ...prev,
                      { inventory_id: inventory[0]?.id || '', quantity_regular: 0.1, quantity_large: 0.15, unit: inventory[0]?.unit || 'kg' },
                    ])
                  }
                >
                  <Plus className="w-3.5 h-3.5" /> Add Ingredient
                </PillButton>
              </div>

              <div className="space-y-2.5">
                {ingredients.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center p-3 rounded-2xl bg-[var(--color-bg)]">
                    <select
                      value={row.inventory_id}
                      onChange={(e) => {
                        const inv = inventory.find((i: any) => i.id === e.target.value);
                        setIngredients((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, inventory_id: e.target.value, unit: inv?.unit || r.unit } : r))
                        );
                      }}
                      className="col-span-12 sm:col-span-5 px-3 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
                    >
                      {inventory.map((inv: any) => (
                        <option key={inv.id} value={inv.id}>{inv.item_name} ({inv.unit})</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      value={row.quantity_regular}
                      onChange={(e) =>
                        setIngredients((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity_regular: Number(e.target.value) } : r)))
                      }
                      placeholder="Reg qty"
                      className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={row.quantity_large}
                      onChange={(e) =>
                        setIngredients((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, quantity_large: e.target.value === '' ? '' : Number(e.target.value) } : r))
                        )
                      }
                      placeholder="Large qty"
                      className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-2 sm:col-span-1 text-rose-600 flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Kitchen prep & seasoning instructions..."
                className="w-full p-3.5 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />

              <PillButton className="w-full" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                <Save className="w-4 h-4" /> Save Ingredient-Linked Recipe
              </PillButton>
            </>
          )}
        </BrandCard>
      </div>
    </div>
  );
}
