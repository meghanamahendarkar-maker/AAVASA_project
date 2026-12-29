import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Clock, ShieldCheck, User as UserIcon } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';
import type { UserRole } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (res: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export function AuthPage() {
  const { login, loginWithGoogle, register, setupFirstAdmin, hasAdmin, googleClientId, backendOnline, notify } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectFrom = (location.state as { from?: string } | null)?.from;

  const [accountType, setAccountType] = useState<UserRole | null>(null);
  const [flow, setFlow] = useState<'login' | 'register'>('login');
  const [pendingBuilderName, setPendingBuilderName] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [showGoogleNote, setShowGoogleNote] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const handleSelectAccountType = (type: UserRole) => {
    setAccountType(type);
    setFlow(type === 'admin' && !hasAdmin ? 'register' : 'login');
    setPendingBuilderName(null);
    setShowGoogleNote(false);
  };

  // Mount real Google Identity Services button whenever configured & on Customer/Builder screen
  useEffect(() => {
    if (!googleClientId || !accountType || accountType === 'admin' || !googleBtnRef.current) return;
    const g = window.google?.accounts?.id;
    if (!g) return;

    g.initialize({
      client_id: googleClientId,
      callback: async (response) => {
        setLoading(true);
        try {
          const u = await loginWithGoogle(
            response.credential,
            accountType,
            accountType === 'builder' ? company || undefined : undefined,
          );
          if (u.role === 'builder' && !u.is_verified) {
            setPendingBuilderName(u.company_name || u.full_name);
            return;
          }
          navigate(redirectFrom && u.role === 'customer' ? redirectFrom : `/${u.role}`, { replace: true });
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Google sign-in failed', 'danger');
        } finally {
          setLoading(false);
        }
      },
    });

    googleBtnRef.current.innerHTML = '';
    g.renderButton(googleBtnRef.current, {
      theme: 'filled_black',
      size: 'large',
      width: 380,
      text: 'continue_with',
      shape: 'pill',
    });
  }, [googleClientId, accountType, company, loginWithGoogle, navigate, redirectFrom, notify]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountType) return;
    setLoading(true);
    try {
      if (accountType === 'admin' && !hasAdmin) {
        const u = await setupFirstAdmin({ full_name: fullName, email, password });
        navigate(`/${u.role}`, { replace: true });
        return;
      }
      if (flow === 'register' && accountType !== 'admin') {
        const u = await register({
          full_name: fullName,
          email,
          password,
          role: accountType,
          company_name: accountType === 'builder' ? company : undefined,
          phone: phone || undefined,
        });
        if (accountType === 'builder' && !u.is_verified) {
          setPendingBuilderName(company || fullName);
          return;
        }
        navigate(redirectFrom && u.role === 'customer' ? redirectFrom : `/${u.role}`, { replace: true });
      } else {
        const u = await login(email, password);
        if (u.role === 'builder' && !u.is_verified) {
          setPendingBuilderName(u.company_name || u.full_name);
          return;
        }
        navigate(redirectFrom && u.role === 'customer' ? redirectFrom : `/${u.role}`, { replace: true });
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Authentication failed', 'danger');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-obsidian lg:grid-cols-2">
      {/* Left Architectural Panel */}
      <div className="relative hidden overflow-hidden border-r border-ivory/[0.08] lg:block">
        <img
          src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=85"
          alt="AAVASA luxury residence interior"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/45 to-obsidian/65" />
        <div className="absolute bottom-12 left-12 right-12">
          <BrandLogo size="md" subtitle="Experience the art of living." />
          <h2 className="mt-6 font-serif text-4xl leading-tight text-ivory">
            Secure, role-based access for Customers, Builders &amp; Administrators.
          </h2>
          <p className="mt-3 text-xs leading-relaxed text-stone">
            Instant Google Sign-In (no OTP required) or email/password authentication.
            New builders require Admin Verification before publishing listings.
          </p>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="glass-panel-gold w-full max-w-md rounded-2xl p-8 shadow-glass">
          {!backendOnline && (
            <div className="mb-4 rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
              FastAPI backend is unreachable. Start the server on port 8001 to sign in or register.
            </div>
          )}

          {pendingBuilderName ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold/50 bg-gold/10">
                <Clock className="h-7 w-7 text-gold" />
              </div>
              <h1 className="font-serif text-3xl text-ivory">Awaiting Admin Verification</h1>
              <p className="text-xs leading-relaxed text-stone">
                Thank you, <strong className="text-ivory">{pendingBuilderName}</strong>. Your Builder
                account is stored in the database and awaits approval by the Admin.
              </p>
              <button
                onClick={() => { setPendingBuilderName(null); setAccountType(null); }}
                className="btn-ghost w-full text-xs"
              >
                Return to Account Selection
              </button>
            </div>
          ) : !accountType ? (
            <div className="space-y-6">
              <div>
                <div className="text-[10px] uppercase tracking-[0.24em] text-gold">
                  Authentication Required
                </div>
                <h1 className="mt-1 font-serif text-3xl text-ivory">Select Account Type</h1>
                <p className="mt-1 text-xs text-stone">
                  Sign in with Google (no OTP) or email to enter AAVASA.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    role: 'customer' as const,
                    title: 'Customer',
                    desc: 'Discover verified homes, save, compare & book visits',
                    icon: UserIcon,
                  },
                  {
                    role: 'builder' as const,
                    title: 'Builder Partner',
                    desc: 'Submit listings, upload media & manage your enquiries',
                    icon: Building2,
                  },
                  {
                    role: 'admin' as const,
                    title: hasAdmin ? 'Admin Governance' : 'Admin Setup (First Run)',
                    desc: hasAdmin
                      ? 'Verify builders & approve published properties'
                      : 'No admin exists yet — create your owner Admin account',
                    icon: ShieldCheck,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.role}
                      onClick={() => handleSelectAccountType(opt.role)}
                      className="flex w-full items-center gap-4 rounded-xl border border-ivory/[0.12] bg-surface p-4 text-left transition hover:border-gold/65 hover:bg-gold/[0.06]"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/40 bg-gold/10">
                        <Icon className="h-5 w-5 text-gold" />
                      </div>
                      <div>
                        <div className="font-serif text-xl text-ivory">{opt.title}</div>
                        <div className="text-[11px] text-stone">{opt.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <button
                onClick={() => setAccountType(null)}
                className="mb-4 inline-flex items-center gap-1.5 text-xs text-stone hover:text-gold-light"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change Account Type
              </button>

              {accountType !== 'admin' && (
                <div className="mb-5 flex rounded-lg border border-ivory/10 bg-obsidian p-1">
                  <button
                    onClick={() => setFlow('login')}
                    className={`flex-1 rounded-md py-2 text-xs font-medium transition ${
                      flow === 'login' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => setFlow('register')}
                    className={`flex-1 rounded-md py-2 text-xs font-medium transition ${
                      flow === 'register' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    Register
                  </button>
                </div>
              )}

              <h1 className="font-serif text-3xl text-ivory">
                {accountType === 'admin'
                  ? hasAdmin
                    ? 'Admin Sign In'
                    : 'Create Owner Admin'
                  : flow === 'register'
                  ? `${accountType === 'builder' ? 'Builder' : 'Customer'} Registration`
                  : `${accountType === 'builder' ? 'Builder' : 'Customer'} Sign In`}
              </h1>
              <p className="mt-1 text-xs text-stone">
                {accountType === 'admin' && !hasAdmin
                  ? 'One-time setup — locks permanently once created.'
                  : accountType === 'builder' && flow === 'register'
                  ? 'Requires Admin approval before publishing listings.'
                  : 'Instant sign-in with Google (no OTP) or enter your credentials.'}
              </p>

              {/* Continue with Google (NO OTP required) */}
              {accountType !== 'admin' && (
                <div className="mt-5 space-y-2.5">
                  {googleClientId ? (
                    <div ref={googleBtnRef} className="flex justify-center" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowGoogleNote((v) => !v)}
                      className="flex w-full items-center justify-center gap-3 rounded-full border border-ivory/20 bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] transition hover:bg-ivory"
                    >
                      <GoogleGIcon />
                      Continue with Google
                    </button>
                  )}

                  {showGoogleNote && !googleClientId && (
                    <div className="rounded-lg border border-gold/35 bg-gold/[0.06] p-3 text-[11px] leading-relaxed text-stone">
                      To activate real one-click Google login (no OTP), add your free Google OAuth 2.0 Client ID from{' '}
                      <strong className="text-gold-light">Google Cloud Console</strong> as{' '}
                      <code className="text-ivory">AAVASA_GOOGLE_CLIENT_ID</code> and{' '}
                      <code className="text-ivory">VITE_GOOGLE_CLIENT_ID</code> in <code className="text-ivory">.env</code>, then restart the backend.
                    </div>
                  )}

                  <div className="flex items-center gap-3 py-1 text-[10px] uppercase tracking-[0.2em] text-stone">
                    <span className="h-px flex-1 bg-ivory/10" />
                    or continue with email
                    <span className="h-px flex-1 bg-ivory/10" />
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                {(flow === 'register' || (accountType === 'admin' && !hasAdmin)) && (
                  <>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full name"
                      className="input-luxury"
                    />
                    {accountType === 'builder' && (
                      <input
                        required
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="Builder Company / Studio name"
                        className="input-luxury"
                      />
                    )}
                    {accountType !== 'admin' && (
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone number (optional)"
                        className="input-luxury"
                      />
                    )}
                  </>
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="input-luxury"
                />
                <input
                  type="password"
                  required
                  minLength={accountType === 'admin' && !hasAdmin ? 8 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={accountType === 'admin' && !hasAdmin ? 'Password (min 8 chars)' : 'Password'}
                  className="input-luxury"
                />
                <button disabled={loading || !backendOnline} type="submit" className="btn-gold w-full">
                  {loading
                    ? 'Please wait...'
                    : accountType === 'admin' && !hasAdmin
                    ? 'Create Owner Admin Account'
                    : flow === 'register'
                    ? 'Create Account'
                    : 'Sign In'}
                </button>
              </form>
            </div>
          )}

          <p className="mt-6 text-center text-[11px] text-stone">
            <Link to="/" className="hover:text-gold-light">← Back to Welcome Screen</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function GoogleGIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.56c2.08-1.92 3.28-4.74 3.28-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.94 6.94 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52Z" />
    </svg>
  );
}
