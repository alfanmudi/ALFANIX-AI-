import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Lock, Mail, User, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { getText } from '../lib/i18n';
import type { Language } from '../lib/types';
import { AlfanixLogo } from './AlfanixLogo';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  initialMode?: 'signin' | 'signup' | 'reset';
  founderHint?: boolean;
  onSuccess?: () => void;
}

type Mode = 'signin' | 'signup' | 'reset';

export function AuthModal({
  open,
  onClose,
  language,
  initialMode = 'signin',
  founderHint = false,
  onSuccess,
}: AuthModalProps) {
  const t = getText(language);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setInfo('');
    }
  }, [open, initialMode]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (!open) return null;

  const formatAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/operation-not-allowed') {
      return t.auth.emailSetupTip;
    }
    if (code === 'auth/popup-closed-by-user') {
      return language === 'sw' ? 'Dirisha la kuingia lilifungwa.' : 'Sign-in window was closed.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return language === 'sw' ? 'Barua pepe au nenosiri si sahihi.' : 'Invalid email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return language === 'sw'
        ? 'Barua pepe hii tayari inatumika.'
        : 'This email is already registered.';
    }
    if (code === 'auth/weak-password') {
      return language === 'sw'
        ? 'Nenosiri linapaswa kuwa na herufi angalau 6.'
        : 'Password must be at least 6 characters.';
    }
    return msg;
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
      onSuccess?.();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onClose();
        onSuccess?.();
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
        }
        onClose();
        onSuccess?.();
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo(t.auth.resetSent);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0E18]/65 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'signup' ? t.auth.createAccount : t.auth.signIn}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 sm:p-7 relative shadow-2xl"
        style={{
          backgroundColor: '#16161e',
          border: '1px solid #2e2e3d',
          color: '#ffffff',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="alfinix-icon-btn absolute top-4 right-4"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mb-6">
          <AlfanixLogo size={36} showWordmark forceLightText />
          <h2 className="mt-4 font-display text-2xl font-semibold text-white">
            {founderHint && mode === 'signin'
              ? language === 'sw'
                ? 'Kuingia kwa Mwanzilishi'
                : 'Founder Login'
              : mode === 'signin'
                ? t.auth.signIn
                : mode === 'signup'
                  ? t.auth.createAccount
                  : t.auth.forgotPassword}
          </h2>
          <p className="mt-1 text-sm" style={{ color: '#a1a1b5' }}>
            {founderHint && mode === 'signin'
              ? language === 'sw'
                ? 'Ingia na akaunti rasmi ya msimamizi ili kufungua Dashibodi ya Mwanzilishi.'
                : 'Sign in with the verified administrator account to access Founder Console.'
              : t.tagline}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white text-slate-900 border border-slate-300 dark:border-transparent font-medium text-sm hover:bg-slate-50 dark:hover:bg-slate-200 transition-colors disabled:opacity-60 shadow-xs"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span>{t.auth.continueGoogle}</span>
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400 dark:text-[#A6AEC0]/70">
          <div className="h-px flex-1 bg-slate-200 dark:bg-[#8BA8E0]/[0.14]" />
          <span>{t.auth.orDivider}</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-[#8BA8E0]/[0.14]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-[#D5DCF0] mb-1.5 block">
                {t.auth.displayName}
              </span>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 dark:text-[#A6AEC0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/60 focus:border-[#3987FF] focus:outline-none"
                />
              </div>
            </label>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-[#D5DCF0] mb-1.5 block">
              {t.auth.email}
            </span>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 dark:text-[#A6AEC0] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/60 focus:border-[#3987FF] focus:outline-none"
              />
            </div>
          </label>

          {mode !== 'reset' && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-[#D5DCF0] mb-1.5 block">
                {t.auth.password}
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 dark:text-[#A6AEC0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/60 focus:border-[#3987FF] focus:outline-none"
                />
              </div>
            </label>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/25 p-3 text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/25 p-3 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>{info}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl alfinix-send-btn text-white font-semibold text-sm disabled:opacity-60"
          >
            {busy
              ? '...'
              : mode === 'signin'
                ? t.auth.signIn
                : mode === 'signup'
                  ? t.auth.createAccount
                  : 'Send Reset Link'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#A6AEC0]">
          {mode === 'signin' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setInfo('');
                }}
                className="hover:text-[#3987FF] dark:hover:text-[#20D6C2] transition-colors"
              >
                {t.auth.switchToSignUp}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                  setInfo('');
                }}
                className="hover:text-[#3987FF] dark:hover:text-[#20D6C2] transition-colors"
              >
                {t.auth.forgotPassword}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
                setInfo('');
              }}
              className="hover:text-[#3987FF] dark:hover:text-[#20D6C2] transition-colors"
            >
              {t.auth.switchToSignIn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
