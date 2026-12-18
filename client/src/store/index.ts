import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { queryClient } from '../lib/queryClient';

// ===== USER & AUTH UI STORE (Server data stays in TanStack Query) =====
export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'CUSTOMER' | 'CHEF' | 'ADMIN';
  phone?: string;
  dietary_preferences?: string[];
  loyalty_points?: number;
  avatar_url?: string;
  effectivePermissions?: string[];
}

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  setAuth: (user: UserProfile, token: string) => void;
  setAuthLoading: (loading: boolean) => void;
  updateUser: (partial: Partial<UserProfile>) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      authLoading: true,
      setAuth: (user, token) =>
        set((state) => {
          // If switching to a different account on the same browser, clear previous account's cart & query cache
          if (state.user && state.user.id !== user.id) {
            useCartStore.getState().clearCart();
            useCartStore.getState().setCartOpen(false);
            queryClient.clear();
          }
          return { user, token, isAuthenticated: true, authLoading: false };
        }),
      setAuthLoading: (authLoading) => set({ authLoading }),
      updateUser: (partial) =>
        set((state) => ({ user: state.user ? { ...state.user, ...partial } : null })),
      logout: () => {
        // Always wipe cart & React Query cache on sign-out so previous user's items never linger
        useCartStore.getState().clearCart();
        useCartStore.getState().setCartOpen(false);
        queryClient.clear();
        set({ user: null, token: null, isAuthenticated: false, authLoading: false });
      },
    }),
    {
      name: 'sbs-auth-store',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

// ===== THEME STORE (Warm Cream Light + Deep Forest Dark) =====
interface ThemeState {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      toggleTheme: () => {
        const next = get().theme === 'light' ? 'dark' : 'light';
        document.documentElement.classList.toggle('dark', next === 'dark');
        set({ theme: next });
      },
      setTheme: (theme) => {
        document.documentElement.classList.toggle('dark', theme === 'dark');
        set({ theme });
      },
    }),
    { name: 'sbs-theme-store' }
  )
);

// ===== CART STORE (Supports Regular & Large sizes independently!) =====
export type PortionSize = 'REGULAR' | 'LARGE';

export interface CartItem {
  key: string; // `${menuItemId}::${size}`
  menuItemId: string;
  name: string;
  size: PortionSize;
  servingSize: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  specialInstructions?: string;
}

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  couponCode: string;
  ownerId: string | null;
  addItem: (item: Omit<CartItem, 'key' | 'quantity'>) => void;
  removeItem: (key: string) => void;
  updateQuantity: (key: string, quantity: number) => void;
  updateInstructions: (key: string, instructions: string) => void;
  setCouponCode: (code: string) => void;
  clearCart: () => void;
  toggleCart: () => void;
  setCartOpen: (open: boolean) => void;
  total: () => number;
  itemCount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      couponCode: '',
      ownerId: null,
      addItem: (item) =>
        set((state) => {
          const currentOwner = useAuthStore.getState().user?.id || null;
          const key = `${item.menuItemId}::${item.size}`;
          const existing = state.items.find((i) => i.key === key);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.key === key ? { ...i, quantity: i.quantity + 1 } : i
              ),
              ownerId: currentOwner,
              isOpen: true,
            };
          }
          return {
            items: [...state.items, { ...item, key, quantity: 1 }],
            ownerId: currentOwner,
            isOpen: true,
          };
        }),
      removeItem: (key) =>
        set((state) => ({ items: state.items.filter((i) => i.key !== key) })),
      updateQuantity: (key, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((i) => i.key !== key) };
          }
          return {
            items: state.items.map((i) => (i.key === key ? { ...i, quantity } : i)),
          };
        }),
      updateInstructions: (key, instructions) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.key === key ? { ...i, specialInstructions: instructions } : i
          ),
        })),
      setCouponCode: (couponCode) => set({ couponCode }),
      clearCart: () => set({ items: [], couponCode: '', ownerId: null }),
      toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),
      setCartOpen: (isOpen) => set({ isOpen }),
      total: () => get().items.reduce((sum, i) => sum + i.price * i.quantity, 0),
      itemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
    }),
    {
      name: 'sbs-cart-store',
      version: 2,
      migrate: () => ({ items: [], couponCode: '', ownerId: null, isOpen: false }),
      partialize: (state) => ({ items: state.items, couponCode: state.couponCode, ownerId: state.ownerId }),
    }
  )
);
