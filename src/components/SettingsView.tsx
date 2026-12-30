import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { updateUserPreferences } from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { AppView, Language, ThemeMode, UserProfile } from '../lib/types';

interface SettingsViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  profile: UserProfile | null;
  email: string | null;
  onProfileUpdated: (name: string) => void;
  onOpenAuth: () => void;
  onNavigate: (view: AppView) => void;
}

export function SettingsView({
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  profile,
  email,
  onProfileUpdated,
  onOpenAuth,
  onNavigate,
}: SettingsViewProps) {
  const t = getText(language);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const nextName = displayName.trim() || profile.displayName;
      await updateUserPreferences(profile.uid, {
        displayName: nextName,
        preferredLanguage: language,
      });
      onProfileUpdated(nextName);
      setMessage(language === 'sw' ? 'Mipangilio imehifadhiwa.' : 'Settings saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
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
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
            {t.nav.settings}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {language === 'sw'
              ? 'Dhibiti muonekano, lugha, na akaunti yako ya ALFINIX AI.'
              : 'Manage appearance, language preferences, and your ALFINIX AI account.'}
          </p>
        </div>

        {/* Appearance & Language */}
        <div className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.theme.appearance}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'sw'
                  ? 'Chagua kati ya mandhari ya giza na ya mwanga.'
                  : 'Switch between dark and light interface themes.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080C12] border border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => onThemeChange('light')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>{t.theme.light}</span>
              </button>
              <button
                type="button"
                onClick={() => onThemeChange('dark')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  theme === 'dark'
                    ? 'bg-teal-500/20 text-teal-200'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>{t.theme.dark}</span>
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-white/[0.06] pt-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.theme.language}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'sw'
                  ? 'Kiingereza na Kiswahili vinasaidiwa kikamilifu.'
                  : 'Full English and Kiswahili support across every tool.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080C12] border border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  language === 'en'
                    ? 'bg-white dark:bg-teal-500/20 text-teal-700 dark:text-teal-200 shadow-xs dark:shadow-none'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('sw')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  language === 'sw'
                    ? 'bg-white dark:bg-teal-500/20 text-teal-700 dark:text-teal-200 shadow-xs dark:shadow-none'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Kiswahili
              </button>
            </div>
          </div>
        </div>

        {/* Account & Profile */}
        {profile ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Plan', value: profile.plan.toUpperCase() },
                { label: 'Chats', value: String(profile.chatCount) },
                { label: 'Image Credits', value: String(profile.imageCredits) },
                { label: 'Video Credits', value: String(profile.videoCredits) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-4 shadow-xs"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 space-y-5 shadow-xs"
            >
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {t.nav.profile}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {email || profile.uid}
                </p>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t.auth.displayName}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
                />
              </label>

              {message && (
                <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{message}</span>
                </div>
              )}
              {error && (
                <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm transition-colors disabled:opacity-50"
                >
                  {busy ? '...' : t.chat.saveTitle}
                </button>
                {email && (
                  <button
                    type="button"
                    onClick={() => void handleResetPassword()}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/12 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    {t.auth.forgotPassword}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="ml-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.auth.signOut}</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.auth.signIn}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.signInPrompt}</p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="py-2.5 px-5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-sm font-semibold hover:opacity-92 transition-opacity"
            >
              {t.auth.signIn}
            </button>
          </div>
        )}

        {/* About ALFINIX AI shortcut */}
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="w-full text-left rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] hover:border-teal-400/60 dark:hover:border-teal-400/40 p-5 flex items-center justify-between gap-3 transition-colors shadow-xs"
        >
          <div className="flex items-center gap-3">
            <Info className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <div>
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.about.title}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.foundedBy} · {t.about.createdLabel}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-teal-700 dark:text-teal-300">
            {language === 'sw' ? 'Fungua' : 'View'}
          </span>
        </button>
      </div>
    </div>
  );
}
