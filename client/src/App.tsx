import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { supabase } from './lib/supabase';
import api from './lib/api';
import { useAuthStore, useThemeStore } from './store';

// Layouts
import CustomerLayout from './layouts/CustomerLayout';
import DashboardLayout from './layouts/DashboardLayout';
import CreatorMark from './components/CreatorMark';

// Public & Legal
import Landing from './pages/Landing';
import ProductDetail from './pages/public/ProductDetail';
import { AboutFAQ, PrivacyPolicy, TermsOfService, RefundPolicy } from './pages/public/LegalPages';

// Auth
import Login from './pages/Login';
import Register from './pages/Register';
import AuthCallback from './pages/AuthCallback';

// Customer Portal
import Menu from './pages/customer/Menu';
import Checkout from './pages/customer/Checkout';
import Orders from './pages/customer/Orders';
import OrderDetail from './pages/customer/OrderDetail';
import Subscriptions from './pages/customer/Subscriptions';
import Profile from './pages/customer/Profile';

// Chef Portal
import ChefDashboard from './pages/chef/Dashboard';
import ChefOrders from './pages/chef/Orders';
import ChefMenu from './pages/chef/MenuManage';
import ChefRecipes from './pages/chef/Recipes';
import ChefInventory from './pages/chef/Inventory';
import KitchenSheet from './pages/chef/KitchenSheet';
import ShoppingList from './pages/chef/ShoppingList';
import DeliverySlots from './pages/chef/DeliverySlots';
import ChefPayments from './pages/chef/Payments';
import ChefSubscribers from './pages/chef/Subscribers';
import ChefSettings from './pages/chef/Settings';

// Admin Portal
import AdminDashboard from './pages/admin/Dashboard';
import AdminAnalytics from './pages/admin/Analytics';
import AdminUsers from './pages/admin/Users';
import AdminOrders from './pages/admin/Orders';
import AdminCoupons from './pages/admin/Coupons';
import AdminSupport from './pages/admin/Support';
import AdminAuditLogs from './pages/admin/AuditLogs';

function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { isAuthenticated, user, authLoading } = useAuthStore();
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-4 border-[var(--color-primary)]/20 border-t-[var(--color-primary)] animate-spin" />
      </div>
    );
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && user && !roles.includes(user.role)) return <Navigate to="/menu" replace />;
  return <>{children}</>;
}

export default function App() {
  const { setAuth, logout, setAuthLoading } = useAuthStore();
  const { theme } = useThemeStore();

  // Initialize warm cream / forest dark theme class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Sync Supabase Auth session with authoritative DB profile/role
  useEffect(() => {
    let active = true;
    const syncSession = async () => {
      if (!supabase) {
        setAuthLoading(false);
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session?.access_token) {
        try {
          const res = await api.get('/auth/me', {
            headers: { Authorization: `Bearer ${data.session.access_token}` },
          });
          if (active) setAuth(res.data.user, data.session.access_token);
        } catch {
          if (active) logout();
        }
      } else {
        // If persisted auth store thought we were logged in but Supabase has no session, cleanly log out & wipe stale cart
        if (useAuthStore.getState().isAuthenticated) {
          logout();
        } else {
          setAuthLoading(false);
        }
      }
    };

    syncSession();

    const sub = supabase?.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (!session && useAuthStore.getState().isAuthenticated)) {
        logout();
      }
    });

    return () => {
      active = false;
      sub?.data?.subscription?.unsubscribe();
    };
  }, [setAuth, logout, setAuthLoading]);

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3200,
          style: {
            background: '#2C4A3B',
            color: '#F8F1E4',
            borderRadius: '999px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
          },
        }}
      />

      <Routes>
        {/* Public Marketing & Legal Pages */}
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<AboutFAQ />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/refund-policy" element={<RefundPolicy />} />

        {/* Auth */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/auth/callback" element={<AuthCallback />} />

        {/* Storefront & Customer Portal (/menu, /products/:slug, /app/customer/*) */}
        <Route element={<CustomerLayout />}>
          <Route path="/menu" element={<Menu />} />
          <Route path="/products/:slug" element={<ProductDetail />} />
          <Route path="/app/customer/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
          <Route path="/app/customer/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
          <Route path="/app/customer/orders/:id" element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
          <Route path="/app/customer/subscriptions" element={<ProtectedRoute><Subscriptions /></ProtectedRoute>} />
          <Route path="/app/customer/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          {/* Friendly legacy aliases */}
          <Route path="/checkout" element={<Navigate to="/app/customer/checkout" replace />} />
          <Route path="/orders" element={<Navigate to="/app/customer/orders" replace />} />
          <Route path="/subscriptions" element={<Navigate to="/app/customer/subscriptions" replace />} />
          <Route path="/profile" element={<Navigate to="/app/customer/profile" replace />} />
        </Route>

        {/* Chef Portal (/app/chef/*) */}
        <Route
          path="/app/chef"
          element={
            <ProtectedRoute roles={['CHEF', 'ADMIN']}>
              <DashboardLayout role="CHEF" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/app/chef/dashboard" replace />} />
          <Route path="dashboard" element={<ChefDashboard />} />
          <Route path="orders" element={<ChefOrders />} />
          <Route path="kitchen-sheet" element={<KitchenSheet />} />
          <Route path="shopping-list" element={<ShoppingList />} />
          <Route path="menu" element={<ChefMenu />} />
          <Route path="recipes" element={<ChefRecipes />} />
          <Route path="inventory" element={<ChefInventory />} />
          <Route path="slots" element={<DeliverySlots />} />
          <Route path="payments" element={<ChefPayments />} />
          <Route path="subscribers" element={<ChefSubscribers />} />
          <Route path="settings" element={<ChefSettings />} />
        </Route>
        <Route path="/chef/*" element={<Navigate to="/app/chef/dashboard" replace />} />

        {/* Admin Portal (/app/admin/*) */}
        <Route
          path="/app/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <DashboardLayout role="ADMIN" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/app/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="coupons" element={<AdminCoupons />} />
          <Route path="support" element={<AdminSupport />} />
          <Route path="audit-logs" element={<AdminAuditLogs />} />
        </Route>
        <Route path="/admin/*" element={<Navigate to="/app/admin/dashboard" replace />} />

        {/* Catch all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <CreatorMark />
    </BrowserRouter>
  );
}
