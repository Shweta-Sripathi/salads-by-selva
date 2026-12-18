import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, Smartphone, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import api from '../lib/api';
import { useAuthStore } from '../store';
import { BrandWordmark, PillButton, BrandCard } from '../components/ui/BrandPrimitives';

export default function Register() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      toast.error('Please configure Supabase keys in client/.env first.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: {
          data: { full_name: form.name, phone: form.phone },
        },
      });
      if (error) throw error;

      if (data.session?.access_token) {
        const res = await api.get('/auth/me', {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        setAuth(res.data.user, data.session.access_token);
        toast.success('Account created! Welcome to Salads by Selva.');
        navigate('/menu');
      } else {
        toast.success('Verification email sent! Please confirm your email and sign in.');
        navigate('/login');
      }
    } catch (err: any) {
      toast.error(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    if (!supabase) {
      toast.error('Configure Supabase keys in client/.env to enable Google OAuth.');
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) toast.error(error.message);
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex flex-col items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Salads by Selva"
              className="w-20 h-20 rounded-full object-cover border-2 border-[var(--color-accent)] shadow-md"
            />
            <BrandWordmark size="lg" showTagline />
          </Link>
        </div>

        <BrandCard className="p-6 sm:p-8 space-y-5">
          <div className="text-center">
            <h1 className="font-serif text-2xl font-semibold text-[var(--color-primary)]">Join Our Healthy Habit</h1>
            <p className="text-sm text-[var(--color-muted)] mt-1">Fresh homemade salads &amp; bowls prepared with care by Selva Priya</p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignup}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] hover:bg-[var(--color-bg-deep)] text-sm font-semibold transition cursor-pointer"
          >
            Continue with Google
          </button>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="relative">
              <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full Name"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Email Address"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>
            <div className="relative">
              <Smartphone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="tel"
                maxLength={10}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
                placeholder="10-digit WhatsApp / Mobile (optional)"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Password (min 6 characters)"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>
            <PillButton type="submit" disabled={loading} className="w-full" size="lg">
              {loading ? 'Creating account...' : 'Create Account'} <ArrowRight className="w-4 h-4" />
            </PillButton>
          </form>

          <p className="text-center text-xs text-[var(--color-muted)]">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[var(--color-primary)] underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </BrandCard>
      </div>
    </div>
  );
}
