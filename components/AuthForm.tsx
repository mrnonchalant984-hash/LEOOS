'use client';

import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import posthog from 'posthog-js';
import { ArrowRight, Chrome, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { readApiResponse } from '@/lib/api-response';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
type StoreAccountType = 'buyer' | 'seller';

function subscribeAuthLocation(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener('hashchange', onChange);
  };
}

function getAuthLocationMode(): Mode {
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'reset' || window.location.hash.includes('type=recovery')) return 'reset';
  return params.get('mode') === 'signup' ? 'signup' : 'login';
}

function getServerAuthLocationMode(): Mode { return 'login'; }
function getStoreSignupMode() {
  const params = new URLSearchParams(window.location.search);
  return params.get('store') === '1' || params.get('next') === '/store' || params.get('next')?.startsWith('/store/') === true;
}
function getServerStoreSignupMode() { return false; }
function getRequestedStoreAccountType(): StoreAccountType {
  return new URLSearchParams(window.location.search).get('account_type') === 'seller' ? 'seller' : 'buyer';
}
function getServerStoreAccountType(): StoreAccountType { return 'buyer'; }
function safeInternalNext(value: string | null) {
  return value?.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !/^\/(?:api|_next|workers?)(?:\/|$)/i.test(value) && !/(?:^|\/)preview(?:\/|$)/i.test(value) ? value : null;
}
function storeDestination(accountType: StoreAccountType) {
  return accountType === 'seller' ? '/store/seller' : '/store/account';
}

export function AuthForm() {
  const locationMode = useSyncExternalStore(subscribeAuthLocation, getAuthLocationMode, getServerAuthLocationMode);
  const storeSignup = useSyncExternalStore(subscribeAuthLocation, getStoreSignupMode, getServerStoreSignupMode);
  const requestedStoreAccountType = useSyncExternalStore(subscribeAuthLocation, getRequestedStoreAccountType, getServerStoreAccountType);
  const [modeOverride, setModeOverride] = useState<Mode | null>(null);
  const mode = modeOverride ?? locationMode;
  const [storeAccountTypeChoice, setStoreAccountTypeChoice] = useState<{ requested: StoreAccountType; selected: StoreAccountType } | null>(null);
  const storeAccountType = storeAccountTypeChoice?.requested === requestedStoreAccountType ? storeAccountTypeChoice.selected : requestedStoreAccountType;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('');
  const [statusError, setStatusError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (locationMode === 'forgot' || locationMode === 'reset') return;
    let active = true;
    async function routeConfirmedSession() {
      try {
        if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
        const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
        const session = (await supabase.auth.getSession()).data.session;
        if (!session || !active) return;
        const response = await fetch('/api/auth/profile', {
          headers: { Authorization: 'Bearer ' + session.access_token },
          cache: 'no-store',
        });
        const parsed = await readApiResponse<{ user?: { onboarding_completed?: boolean }; error?: string }>(response);
        if (!active) return;
        if (!parsed.ok || !parsed.data?.user) {
          setStatus(parsed.error || 'Your account profile could not be checked. Please retry.');
          setStatusError(true);
          return;
        }
        const next = safeInternalNext(new URLSearchParams(window.location.search).get('next')) || '/dashboard';
        window.location.replace(parsed.data.user.onboarding_completed === true ? next : '/getting-started');
      } catch {
        if (active) {
          setStatus('Your existing session could not be checked. Please sign in again.');
          setStatusError(true);
        }
      }
    }
    void routeConfirmedSession();
    return () => { active = false; };
  }, [locationMode]);

  function changeMode(next: Mode) { setModeOverride(next); setStatus(''); setStatusError(false); }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setStatus(''); setStatusError(false);
    if ((mode === 'signup' || mode === 'reset') && password !== confirmPassword) { setStatus('Your passwords do not match.'); setStatusError(true); return; }
    if ((mode === 'signup' || mode === 'reset') && password.length < 8) { setStatus('Use at least 8 characters for your password.'); setStatusError(true); return; }
    setBusy(true);
    try {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) throw new Error('Authentication is not configured yet. Please contact the platform owner.');
      const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth?mode=reset` });
        if (error) throw error;
        setStatus('If an account exists for this email, Supabase will send password recovery instructions. Check your inbox.');
        return;
      }
      if (mode === 'reset') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setStatus('Your password has been updated. You can now sign in with the new password.');
        setModeOverride('login');
        setPassword(''); setConfirmPassword('');
        return;
      }
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const payload = mode === 'login'
        ? { email, password }
        : { email, password, full_name: fullName.trim(), ...(storeSignup ? { store_account_type: storeAccountType } : {}) };
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const parsedAuth = await readApiResponse<{ session?: { access_token: string; refresh_token: string }; user?: { id?: string; storeAccountType?: string }; message?: string; error?: string }>(response);
      const result = parsedAuth.data;
      if (!parsedAuth.ok || !result) throw new Error(parsedAuth.error || 'Authentication failed. Please try again.');
      if (result.session) {
        const { error } = await supabase.auth.setSession(result.session);
        if (error) throw error;
        if (result.user?.id && posthog.__loaded) {
          // Supabase user id is the stable distinct id; email and name are person properties.
          posthog.identify(result.user.id, {
            email,
            ...(mode === 'signup' && fullName.trim() ? { name: fullName.trim() } : {}),
            ...(result.user.storeAccountType ? { store_account_type: result.user.storeAccountType } : {}),
          });
          posthog.capture(mode === 'signup' ? 'user_signed_up' : 'user_logged_in', {
            method: 'password',
            ...(mode === 'signup' && storeSignup ? { store_account_type: storeAccountType } : {}),
          });
        }
        const requestedNext = safeInternalNext(new URLSearchParams(window.location.search).get('next'));
        const accountType = result.user?.storeAccountType;
        const next = mode === 'signup' && storeSignup
          ? storeDestination(storeAccountType)
          : requestedNext ?? (accountType === 'buyer' || accountType === 'seller' ? storeDestination(accountType) : '/dashboard');
        const profileResponse = await fetch('/api/auth/profile', { headers: { Authorization: `Bearer ${result.session.access_token}` }, cache: 'no-store' });
        const profileParsed = await readApiResponse<{ user?: { onboarding_completed?: boolean } }>(profileResponse);
        if (!profileParsed.ok || !profileParsed.data?.user) {
          throw new Error(profileParsed.error || 'Your account profile could not be checked. Please retry.');
        }
        const destinationAfterProfile = profileParsed.data.user.onboarding_completed !== true
          ? `/getting-started?next=${encodeURIComponent(next)}`
          : next;
        const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assuranceError) throw assuranceError;
        const destination = assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2'
          ? `/auth/mfa?next=${encodeURIComponent(destinationAfterProfile)}`
          : destinationAfterProfile;
        setStatus(mode === 'login' ? 'Signed in successfully. Redirecting to your workspace…' : 'Account created. Redirecting to your workspace…');
        window.location.assign(destination);
      } else {
        if (mode === 'signup' && posthog.__loaded) posthog.capture('user_signed_up', { method: 'password', email_confirmation_required: true });
        setStatus(result.message || 'Your account request was received. Check your email for any required confirmation steps.');
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Authentication failed. Please try again.');
      setStatusError(true);
    } finally { setBusy(false); }
  }

  async function signInWithGoogle() {
    setStatus('');
    setStatusError(false);
    setBusy(true);
    try {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        throw new Error('Authentication is not configured yet. Please contact the platform owner.');
      }
      const requestedNext = safeInternalNext(new URLSearchParams(window.location.search).get('next'));
      const next = mode === 'signup' && storeSignup
        ? storeDestination(storeAccountType)
        : requestedNext ?? '/dashboard';
      // Start OAuth on the server so the PKCE verifier is stored in the
      // same cookie jar that the server callback uses to exchange the code.
      const startUrl = new URL('/api/auth/google/start', window.location.origin);
      startUrl.searchParams.set('next', next);
      window.location.assign(startUrl.toString());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Google sign-in could not be started.');
      setStatusError(true);
      setBusy(false);
    }
  }

  const title = mode === 'login' ? 'Welcome back.' : mode === 'signup' ? storeSignup ? 'Join LeoX Store.' : 'Create your workspace.' : mode === 'reset' ? 'Set a new password.' : 'Recover your account.';
  const description = mode === 'login' ? 'Sign in to continue building with Braverton.' : mode === 'signup' ? storeSignup ? 'Choose your buyer or seller experience. Seller tools unlock after verification.' : 'One account for your projects, builds, deployments, and Bram workspace.' : mode === 'reset' ? 'Choose a new password for your Braverton account.' : 'Enter your account email and we’ll request password recovery instructions.';

  return <section className="auth-shell mx-auto max-w-6xl">
    <div className="auth-story"><div className="auth-brand-lockup"><span className="auth-brand-mark">LX</span><span>BRAVERTON<small>SOFTWARE CREATION PLATFORM</small></span></div><p className="auth-story-kicker">YOUR WORKSPACE, CONNECTED</p><h2>From first idea<br/>to <span>real software.</span></h2><p>Keep projects, AI-assisted work, builds, integrations, and deployments connected in one workspace.</p><div className="auth-flow"><span>IDEA</span><i>—</i><span>BUILD</span><i>—</i><span>TEST</span><i>—</i><span>DEPLOY</span></div><div className="auth-visual" aria-hidden="true"><div className="auth-visual-window window-back"><div/><div/><div/><div/></div><div className="auth-visual-laptop"><div className="laptop-screen"><div className="laptop-topline"><i/><i/><i/><span>workspace.tsx</span></div><div className="laptop-code"><b/><b/><i/><b/><i/><i/><b/></div><div className="laptop-terminal"><span/> checks complete</div></div><div className="laptop-base"/></div><div className="auth-visual-server"><i/><i/><i/><i/><i/><i/></div><div className="auth-visual-orbit orbit-a"/><div className="auth-visual-orbit orbit-b"/></div><p className="auth-story-foot">Designed for builders. Grounded in real workflows.</p></div>
    <form onSubmit={submit} className="auth-surface mx-auto rounded-3xl border p-6 sm:p-9">
      <div className="auth-form-top"><span className="auth-form-icon"><LockKeyhole size={17}/></span><span className="auth-form-caption">SECURE ACCOUNT ACCESS</span><ThemeToggle className="ml-auto" /></div>
      <h1 className="mt-5 text-3xl font-black tracking-tight">{title}</h1><p className="mt-3 text-sm leading-7 text-zinc-400">{description}</p>
      <div className="mt-7 grid gap-4">
        {mode === 'signup' && storeSignup && <fieldset className="grid gap-3"><legend className="mb-1 text-sm font-semibold text-zinc-200">How will you use LeoX Store?</legend><div className="grid gap-3 sm:grid-cols-2">{(['buyer', 'seller'] as const).map(accountType => <button key={accountType} type="button" aria-pressed={storeAccountType === accountType} onClick={() => setStoreAccountTypeChoice({ requested: requestedStoreAccountType, selected: accountType })} className={`rounded-xl border p-4 text-left transition ${storeAccountType === accountType ? 'border-amber-300 bg-amber-300/10' : 'border-white/10 bg-white/[.02] hover:border-white/25'}`}><span className="block font-semibold text-white">{accountType === 'buyer' ? 'Buyer' : 'Seller'}</span><span className="mt-1 block text-xs leading-5 text-zinc-400">{accountType === 'buyer' ? 'Discover products, contact sellers, and manage orders.' : 'Set up a storefront and submit it for seller verification.'}</span></button>)}</div></fieldset>}
        {mode === 'signup' && <label className="auth-field"><span>Full name</span><div><UserRound size={16}/><input value={fullName} onChange={event => setFullName(event.target.value)} type="text" autoComplete="name" placeholder="Your name" minLength={2} required/></div></label>}
        <label className="auth-field"><span>Email address</span><div><Mail size={16}/><input value={email} onChange={event => setEmail(event.target.value)} type="email" required autoComplete="email" placeholder="you@example.com"/></div></label>
        {mode !== 'forgot' && <label className="auth-field"><span>Password</span><div><LockKeyhole size={16}/><input value={password} onChange={event => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}/><button type="button" className="auth-password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>}
        {(mode === 'signup' || mode === 'reset') && <label className="auth-field"><span>Confirm password</span><div><LockKeyhole size={16}/><input value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} type={showPassword ? 'text' : 'password'} required minLength={8} autoComplete="new-password" placeholder="Enter your password again"/></div></label>}
        {mode === 'login' && <div className="auth-inline-links"><span>Use your registered account credentials.</span><button type="button" onClick={() => changeMode('forgot')}>Forgot password?</button></div>}
        <button disabled={busy} className="auth-submit" type="submit">{busy ? <><LoaderCircle size={16} className="auth-spinner"/> Please wait…</> : <>{mode === 'login' ? 'Sign in to Braverton' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Update password' : 'Request recovery email'} <ArrowRight size={16}/></>}</button>
        {(mode === 'login' || mode === 'signup') && <>
          <div className="relative my-1 text-center text-xs text-zinc-500"><span className="bg-[#09090b] px-3">or continue with</span><span className="absolute left-0 right-0 top-1/2 -z-10 border-t border-white/10" /></div>
          <button type="button" disabled={busy} onClick={() => void signInWithGoogle()} className="flex min-h-12 items-center justify-center gap-3 rounded-xl border border-white/15 bg-white/[.03] px-4 font-semibold text-white transition hover:border-white/30 disabled:opacity-50">
            {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Chrome size={17} />}
            Continue with Google
          </button>
        </>}
      </div>
      {status && <p role={statusError ? 'alert' : 'status'} className={`auth-status ${statusError ? 'error' : ''}`}>{status}</p>}
      {statusError && /profile|temporarily unavailable|incomplete response/i.test(status) && <a href="/auth" className="mt-3 inline-flex text-sm font-semibold text-cyan-300 underline underline-offset-4">Retry profile check without signing in again</a>}
      <div className="auth-switch">{mode === 'login' ? <>New to Braverton? <button type="button" onClick={() => changeMode('signup')}>Create an account</button></> : mode === 'signup' ? <>Already have an account? <button type="button" onClick={() => changeMode('login')}>Sign in</button></> : <>Remembered your password? <button type="button" onClick={() => changeMode('login')}>Return to sign in</button></>}</div>
      <p className="auth-legal">By continuing, you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>
    </form>
  </section>;
}
