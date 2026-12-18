import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import api from '../lib/api';
import { useAuthStore } from '../store';

/**
 * Handles Google OAuth redirect from Supabase Auth, loads authoritative DB profile & role, and routes to the right portal.
 */
export default function AuthCallback() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();

  useEffect(() => {
    const finish = async () => {
      if (!supabase) return navigate('/login', { replace: true });
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session?.access_token) {
        toast.error('Could not complete Google sign-in. Please try again.');
        return navigate('/login', { replace: true });
      }
      try {
        const res = await api.get('/auth/me', {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        setAuth(res.data.user, data.session.access_token);
        toast.success(`Welcome, ${res.data.user.name}!`);
        if (res.data.user.role === 'ADMIN') navigate('/app/admin/dashboard', { replace: true });
        else if (res.data.user.role === 'CHEF') navigate('/app/chef/dashboard', { replace: true });
        else navigate('/menu', { replace: true });
      } catch {
        toast.error('Failed to load profile after Google sign-in.');
        navigate('/login', { replace: true });
      }
    };
    finish();
  }, [navigate, setAuth]);

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col items-center justify-center gap-4">
      <img src="/logo.jpg" alt="Salads by Selva" className="w-16 h-16 rounded-full animate-pulse" />
      <p className="font-serif text-lg text-[var(--color-primary)]">Completing your sign-in...</p>
    </div>
  );
}
