import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { auth } from '../lib/firebase';
import { updateUserPreferences } from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { Language, UserProfile } from '../lib/types';

interface ProfileViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  profile: UserProfile | null;
  email: string | null;
  onProfileUpdated: (name: string) => void;
  onOpenAuth: () => void;
}

export function ProfileView({
  language,
  onLanguageChange,
  profile,
  email,
  onProfileUpdated,
  onOpenAuth,
}: ProfileViewProps) {
  const t = getText(language);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!profile) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl bg-[#0E131F] border border-white/[0.08] p-6 text-center space-y-4">
          <h1 className="font-display text-xl font-semibold text-white">{t.nav.profile}</h1>
          <p className="text-sm text-slate-400">{t.signInPrompt}</p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-sm font-semibold"
          >
            {t.auth.signIn}
          </button>
        </div>
      </div>
    );
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await updateUserPreferences(profile.uid, {
        displayName: displayName.trim() || profile.displayName,
        preferredLanguage: language,
      });
      onProfileUpdated(displayName.trim() || profile.displayName);
      setMessage(language === 'sw' ? 'Wasifu umehifadhiwa.' : 'Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email) return;
    setError('');
    setMessage('');
    try {
      await sendPasswordResetEmail(auth, email);
      setMessage(t.auth.resetSent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="border-b border-white/[0.08] pb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">{t.nav.profile}</h1>
          <p className="text-sm text-slate-400 mt-1">{email || profile.uid}</p>
        </div>

        {/* Account stats strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Plan', value: profile.plan.toUpperCase() },
            { label: 'Chats', value: String(profile.chatCount) },
            { label: 'Image Credits', value: String(profile.imageCredits) },
            { label: 'Video Credits', value: String(profile.videoCredits) },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-[#0E131F] border border-white/[0.08] p-4">
              <p className="text-xs text-slate-400">{stat.label}</p>
              <p className="mt-1 font-display text-xl font-semibold text-white tabular-nums">{stat.value}</p>
            </div>
          ))}
        </div>

        <form onSubmit={handleSave} className="rounded-2xl bg-[#0E131F] border border-white/[0.08] p-6 space-y-5">
          <label className="block space-y-1.5">
            <span className="text-xs text-slate-300">{t.auth.displayName}</span>
            <input
              type="text"
              maxLength={80}
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl bg-[#07090F] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs text-slate-300 block">
              {language === 'sw' ? 'Lugha unayopendelea' : 'Preferred language'}
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#07090F] border border-white/10">
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
                  language === 'en' ? 'bg-sky-500/20 text-sky-100' : 'text-slate-400 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('sw')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
                  language === 'sw' ? 'bg-sky-500/20 text-sky-100' : 'text-slate-400 hover:text-white'
                }`}
              >
                Kiswahili
              </button>
            </div>
          </div>

          {message && (
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="flex items-center gap-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-sky-500 text-slate-950 font-semibold text-sm hover:bg-sky-400 transition-colors disabled:opacity-50"
            >
              {busy ? '...' : t.chat.saveTitle}
            </button>
            {email && (
              <button
                type="button"
                onClick={() => void handleResetPassword()}
                className="px-4 py-2.5 rounded-xl border border-white/10 text-xs text-slate-300 hover:text-white hover:bg-white/5"
              >
                {t.auth.forgotPassword}
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="ml-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/25 text-xs text-rose-300 hover:bg-rose-950/30"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.auth.signOut}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
