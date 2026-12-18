import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, Smartphone, ArrowRight, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, isSupabaseClientConfigured } from '../lib/supabase';
import api from '../lib/api';
import { useAuthStore } from '../store';
import { BrandWordmark, PillButton, BrandCard } from '../components/ui/BrandPrimitives';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth } = useAuthStore();
  const [mode, setMode] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [loading, setLoading] = useState(false);

  const redirectForRole = (role?: string) => {
    const from = (location.state as { from?: string })?.from;
    if (from) return navigate(from, { replace: true });
    if (role === 'ADMIN') return navigate('/app/admin/dashboard', { replace: true });
    if (role === 'CHEF') return navigate('/app/chef/dashboard', { replace: true });
    return navigate('/menu', { replace: true });
  };

  const syncProfileAndRedirect = async (accessToken: string) => {
    const { data } = await api.get('/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    setAuth(data.user, accessToken);
    toast.success(`Welcome back, ${data.user.name}!`);
    redirectForRole(data.user.role);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      toast.error('Please add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY in client/.env first.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session?.access_token) {
        await syncProfileAndRedirect(data.session.access_token);
      }
    } catch (err: any) {
      toast.error(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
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

  const handleSendOtp = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error('Enter a valid 10-digit Indian mobile number');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/otp/send', { phone });
      setOtpSent(true);
      if (data.devOtp) setDevOtpHint(data.devOtp);
      toast.success('OTP sent!');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      toast.error('Configure Supabase keys in client/.env to complete OTP login.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/otp/verify', { phone, otp });
      const { data: sessionData, error } = await supabase.auth.verifyOtp({
        type: 'magiclink',
        token_hash: data.tokenHash,
      });
      if (error) throw error;
      if (sessionData.session?.access_token) {
        await syncProfileAndRedirect(sessionData.session.access_token);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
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
            <h1 className="font-serif text-2xl font-semibold text-[var(--color-primary)]">Welcome Back</h1>
            <p className="text-sm text-[var(--color-muted)] mt-1">
              Sign in to order fresh bowls or manage your subscription
            </p>
          </div>

          {!isSupabaseClientConfigured && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 text-xs text-amber-900 dark:text-amber-200">
              <strong>Setup notice:</strong> Copy <code>client/.env.example</code> to <code>client/.env</code> and add
              your Supabase URL &amp; Publishable Key to activate Email, Google OAuth &amp; OTP login.
            </div>
          )}

          {/* Google OAuth Button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] hover:bg-[var(--color-bg-deep)] text-sm font-semibold text-[var(--color-text)] transition cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
              <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
              <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
            Continue with Google
          </button>

          <div className="flex items-center gap-3 text-xs text-[var(--color-muted)]">
            <div className="flex-1 h-px bg-[var(--color-border)]" />
            <span>or sign in with</span>
            <div className="flex-1 h-px bg-[var(--color-border)]" />
          </div>

          {/* Mode tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setMode('email')}
              className={`py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                mode === 'email'
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
                  : 'text-[var(--color-muted)]'
              }`}
            >
              Email &amp; Password
            </button>
            <button
              type="button"
              onClick={() => setMode('otp')}
              className={`py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                mode === 'otp'
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-contrast)]'
                  : 'text-[var(--color-muted)]'
              }`}
            >
              Mobile OTP
            </button>
          </div>

          {mode === 'email' ? (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--color-muted)] mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--color-muted)] mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                  />
                </div>
              </div>
              <PillButton type="submit" disabled={loading} className="w-full" size="lg">
                {loading ? 'Signing in...' : 'Sign In'} <ArrowRight className="w-4 h-4" />
              </PillButton>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--color-muted)] mb-1.5">Indian Mobile Number</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Smartphone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                    <input
                      type="tel"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                    />
                  </div>
                  <PillButton type="button" variant="secondary" onClick={handleSendOtp} disabled={loading}>
                    {otpSent ? 'Resend' : 'Send OTP'}
                  </PillButton>
                </div>
              </div>

              {otpSent && (
                <div>
                  <label className="block text-xs font-medium text-[var(--color-muted)] mb-1.5">6-Digit OTP</label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="w-full px-4 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm tracking-widest text-center font-mono"
                  />
                  {devOtpHint && (
                    <p className="text-xs text-[var(--color-accent-ink)] mt-2 flex items-center gap-1 justify-center">
                      <Sparkles className="w-3.5 h-3.5" /> Dev sandbox OTP: <strong>{devOtpHint}</strong>
                    </p>
                  )}
                </div>
              )}

              {otpSent && (
                <PillButton type="submit" disabled={loading} className="w-full" size="lg">
                  {loading ? 'Verifying...' : 'Verify & Continue'}
                </PillButton>
              )}
            </form>
          )}

          <p className="text-center text-xs text-[var(--color-muted)] pt-2">
            New to Salads <em>by</em> Selva?{' '}
            <Link to="/register" className="font-semibold text-[var(--color-primary)] underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </BrandCard>
      </div>
    </div>
  );
}
