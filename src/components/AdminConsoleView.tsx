import { useEffect, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
} from 'lucide-react';
import {
  bootstrapFounderSecret,
  fetchAdminAuthStatus,
  fetchAdminOverview,
  lockFounderSession,
  verifyFounderSecret,
  type AdminAuthStatus,
} from '../lib/apiClient';
import {
  adminListOrders,
  adminListUsers,
  adminSavePlatformSettings,
  adminUpdateOrderStatus,
  adminUpdateUser,
} from '../lib/firestoreService';
import type {
  PlanTier,
  PlatformSettings,
  SubscriptionOrder,
  UserProfile,
} from '../lib/types';

interface AdminConsoleViewProps {
  isAdmin: boolean;
  adminUid: string | null;
  settings: PlatformSettings;
  onSettingsUpdated: (next: PlatformSettings) => void;
}

type AdminTab = 'overview' | 'users' | 'orders' | 'settings';

export function AdminConsoleView({
  isAdmin,
  adminUid,
  settings,
  onSettingsUpdated,
}: AdminConsoleViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  // Session token is held strictly in React state memory (never localStorage/sessionStorage).
  const [sessionToken, setSessionToken] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [confirmSecretInput, setConfirmSecretInput] = useState('');
  const [checkingGate, setCheckingGate] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [overview, setOverview] = useState<{
    metrics: {
      startedAt: string;
      chatRequests: number;
      voiceTranscribeRequests: number;
      voiceSpeakRequests: number;
      imageGenerateRequests: number;
      imageEditRequests: number;
      imageAnalyzeRequests: number;
      videoGenerateRequests: number;
      errors: number;
    };
    envStatus: {
      aiConfigured: boolean;
      paymentsConfigured: boolean;
      webhookConfigured: boolean;
      secretConfigured: boolean;
    };
  } | null>(null);
  const [draft, setDraft] = useState<PlatformSettings>(settings);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!isAdmin) {
      setSessionToken('');
      setAuthStatus(null);
      return;
    }
    setCheckingGate(true);
    setError('');
    void fetchAdminAuthStatus(sessionToken || undefined)
      .then((status) => setAuthStatus(status))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to check founder security status.');
      })
      .finally(() => setCheckingGate(false));
  }, [isAdmin]);

  const loadAll = async (token: string) => {
    if (!isAdmin || !token) return;
    setLoading(true);
    setError('');
    try {
      const [u, o, api] = await Promise.all([
        adminListUsers(),
        adminListOrders(),
        fetchAdminOverview(token),
      ]);
      setUsers(u);
      setOrders(o);
      setOverview(api);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'FOUNDER_SECRET_REQUIRED') {
        setSessionToken('');
        setAuthStatus((prev) => (prev ? { ...prev, unlocked: false } : null));
      }
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && sessionToken && authStatus?.unlocked) {
      void loadAll(sessionToken);
    }
  }, [isAdmin, sessionToken, authStatus?.unlocked]);

  const handleBootstrapSecret = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (secretInput.length < 8) {
      setError('Founder authentication secret must be at least 8 characters.');
      return;
    }
    if (secretInput !== confirmSecretInput) {
      setError('Secret confirmation does not match.');
      return;
    }
    setVerifying(true);
    try {
      const res = await bootstrapFounderSecret(secretInput);
      setSecretInput('');
      setConfirmSecretInput('');
      setSessionToken(res.sessionToken);
      setAuthStatus({
        configured: true,
        source: res.source,
        unlocked: true,
        expiresAt: res.expiresAt,
      });
      setNotice('Founder authentication secret configured and session unlocked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to set founder secret.');
    } finally {
      setVerifying(false);
    }
  };

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!secretInput.trim()) return;
    setVerifying(true);
    try {
      const res = await verifyFounderSecret(secretInput);
      setSecretInput('');
      setSessionToken(res.sessionToken);
      setAuthStatus((prev) => ({
        configured: true,
        source: prev?.source || 'env',
        unlocked: true,
        expiresAt: res.expiresAt,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid founder authentication secret.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLock = async () => {
    try {
      await lockFounderSession(sessionToken || undefined);
    } catch {
      // Clear local state regardless
    }
    setSessionToken('');
    setOverview(null);
    setUsers([]);
    setOrders([]);
    setAuthStatus((prev) => (prev ? { ...prev, unlocked: false } : null));
    setNotice('Founder console locked.');
  };

  if (!isAdmin) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-slate-50 dark:bg-[#080C12]">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0E141E] border border-rose-300 dark:border-rose-500/25 p-6 text-center space-y-3 shadow-xs">
          <Shield className="w-8 h-8 text-rose-500 dark:text-rose-400 mx-auto" />
          <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Restricted Access
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            This dashboard is strictly restricted to verified ALFINIX AI founder administration.
            Mentioning the founder name never grants access.
          </p>
        </div>
      </div>
    );
  }

  // Private Founder Secret Gate
  if (checkingGate || !authStatus?.unlocked || !sessionToken) {
    const needsSetup = authStatus && !authStatus.configured;
    return (
      <div className="h-full flex items-center justify-center p-6 bg-slate-50 dark:bg-[#080C12]">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/10 p-7 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-400/25 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-teal-600 dark:text-teal-300" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                {needsSetup ? 'Set Private Founder Secret' : 'Founder Verification Required'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ALFINIX AI Owner Administration
              </p>
            </div>
          </div>

          {checkingGate ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              Verifying security status...
            </p>
          ) : needsSetup ? (
            <form onSubmit={handleBootstrapSecret} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                No server-side founder authentication secret is configured yet. Create a private
                secret (8+ characters) now to protect this console, or set{' '}
                <code className="font-mono text-teal-700 dark:text-teal-300">
                  FOUNDER_ADMIN_SECRET
                </code>{' '}
                in Settings &gt; Secrets. The secret is hashed on the server and never displayed.
              </p>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Private Founder Secret
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="Enter strong private secret"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Confirm Secret
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmSecretInput}
                  onChange={(e) => setConfirmSecretInput(e.target.value)}
                  placeholder="Re-enter private secret"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
                />
              </label>
              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={verifying}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-semibold text-sm hover:opacity-92 disabled:opacity-50"
              >
                {verifying ? 'Saving...' : 'Save Secret & Unlock Console'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleUnlock} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Enter your private founder authentication secret to unlock administrative controls
                for this session. The session token stays only in memory and clears when you lock or
                refresh.
              </p>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Private Founder Secret
                </span>
                <input
                  type="password"
                  required
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
                />
              </label>
              {notice && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/25 p-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}
              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={verifying}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-semibold text-sm hover:opacity-92 disabled:opacity-50"
              >
                {verifying ? 'Verifying...' : 'Unlock Admin Console'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const totalChats = users.reduce((sum, u) => sum + (u.chatCount || 0), 0);
  const totalVoice = users.reduce((sum, u) => sum + (u.voiceTurns || 0), 0);
  const pendingOrders = orders.filter((o) => o.status === 'pending_provider_setup');
  const approvedValue = orders
    .filter((o) => o.status === 'approved_manual')
    .reduce((sum, o) => sum + (o.amountUsd || 0), 0);

  const planCounts = [
    { name: 'Free', count: users.filter((u) => u.plan === 'free').length },
    { name: 'Pro', count: users.filter((u) => u.plan === 'pro').length },
    { name: 'Premium', count: users.filter((u) => u.plan === 'premium').length },
  ];

  const handleUpdateUserPlan = async (uid: string, plan: PlanTier) => {
    setNotice('');
    try {
      await adminUpdateUser(uid, { plan });
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, plan } : u)));
      setNotice('User plan updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleGrantCredits = async (u: UserProfile, imgDelta: number, vidDelta: number) => {
    setNotice('');
    const nextImg = Math.max(0, u.imageCredits + imgDelta);
    const nextVid = Math.max(0, u.videoCredits + vidDelta);
    try {
      await adminUpdateUser(u.uid, { imageCredits: nextImg, videoCredits: nextVid });
      setUsers((prev) =>
        prev.map((row) =>
          row.uid === u.uid ? { ...row, imageCredits: nextImg, videoCredits: nextVid } : row
        )
      );
      setNotice('Credits updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credit update failed.');
    }
  };

  const handleOrderStatus = async (
    orderId: string,
    status: 'pending_provider_setup' | 'approved_manual' | 'cancelled'
  ) => {
    try {
      await adminUpdateOrderStatus(orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      setNotice(`Order marked ${status.replace(/_/g, ' ')}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order update failed.');
    }
  };

  const handleSaveSettings = async () => {
    if (!adminUid) return;
    setNotice('');
    setError('');
    try {
      await adminSavePlatformSettings(adminUid, draft);
      onSettingsUpdated({ ...draft, updatedBy: adminUid });
      setNotice('Platform settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
              Admin Console
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Authorized founder administration for ALFINIX AI users, credits, orders, and settings.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll(sessionToken)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/12 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLock()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] overflow-x-auto max-w-full">
          {(['overview', 'users', 'orders', 'settings'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                tab === t
                  ? 'bg-white dark:bg-teal-500/20 text-teal-700 dark:text-teal-200 shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/25 p-3 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Registered Users', value: users.length },
                { label: 'Total Chats Logged', value: totalChats },
                { label: 'Voice Turns', value: totalVoice },
                { label: 'Manual Approved Revenue', value: `$${approvedValue}` },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 shadow-xs"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                  <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-xs">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Plan Distribution
                </h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={planCounts}>
                      <CartesianGrid stroke="rgba(148,163,184,0.2)" vertical={false} />
                      <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
                      <YAxis allowDecimals={false} stroke="#64748B" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          background: '#0E141E',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderRadius: '10px',
                          color: '#F1F5F9',
                        }}
                      />
                      <Bar dataKey="count" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3 shadow-xs">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Service & Runtime Summary
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-white/[0.07] text-xs">
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">AI Service Configured</dt>
                    <dd
                      className={
                        overview?.envStatus.aiConfigured
                          ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                          : 'text-amber-700 dark:text-amber-300 font-medium'
                      }
                    >
                      {overview?.envStatus.aiConfigured ? 'Yes' : 'Not detected'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Founder Secret Active</dt>
                    <dd
                      className={
                        overview?.envStatus.secretConfigured
                          ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                          : 'text-amber-700 dark:text-amber-300 font-medium'
                      }
                    >
                      {overview?.envStatus.secretConfigured ? 'Protected' : 'Unset'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">
                      Payment Provider Configured
                    </dt>
                    <dd
                      className={
                        overview?.envStatus.paymentsConfigured
                          ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                          : 'text-amber-700 dark:text-amber-300 font-medium'
                      }
                    >
                      {overview?.envStatus.paymentsConfigured ? 'Yes' : 'Pending setup'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Pending Upgrade Orders</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {pendingOrders.length}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Session Chat Requests</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {overview?.metrics.chatRequests ?? 0}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Session Voice Requests</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {(overview?.metrics.voiceTranscribeRequests ?? 0) +
                        (overview?.metrics.voiceSpeakRequests ?? 0)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Session Media Errors</dt>
                    <dd className="font-mono tabular-nums text-rose-600 dark:text-rose-300">
                      {overview?.metrics.errors ?? 0}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] shadow-xs">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">User</th>
                  <th className="text-left px-4 py-3 font-medium">Plan</th>
                  <th className="text-right px-4 py-3 font-medium">Chats</th>
                  <th className="text-right px-4 py-3 font-medium">Image Cr.</th>
                  <th className="text-right px-4 py-3 font-medium">Video Cr.</th>
                  <th className="text-right px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {u.displayName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono truncate max-w-[180px]">
                        {u.uid}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.plan}
                        onChange={(e) => void handleUpdateUserPlan(u.uid, e.target.value as PlanTier)}
                        className="rounded-lg bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                        <option value="premium">Premium</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {u.chatCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-300">
                      {u.imageCredits}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                      {u.videoCredits}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleGrantCredits(u, 10, 0)}
                        className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        +10 Img
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGrantCredits(u, 0, 5)}
                        className="text-xs font-medium text-amber-700 dark:text-amber-300 hover:underline"
                      >
                        +5 Vid
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No registered users found yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'orders' && (
          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] shadow-xs">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Order</th>
                  <th className="text-left px-4 py-3 font-medium">Owner</th>
                  <th className="text-left px-4 py-3 font-medium">Plan</th>
                  <th className="text-right px-4 py-3 font-medium">Amount</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {ord.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                      {ord.ownerId}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-900 dark:text-white">
                      {ord.plan}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      ${ord.amountUsd}
                    </td>
                    <td className="px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
                      {ord.status.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      {ord.status !== 'approved_manual' && ord.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleOrderStatus(ord.id, 'approved_manual')}
                          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Approve
                        </button>
                      )}
                      {ord.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleOrderStatus(ord.id, 'cancelled')}
                          className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No subscription requests logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'settings' && (
          <div className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 space-y-5 max-w-2xl shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Free starter image credits
                </span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={draft.freeImageCredits}
                  onChange={(e) => setDraft({ ...draft, freeImageCredits: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Free starter video credits
                </span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={draft.freeVideoCredits}
                  onChange={(e) => setDraft({ ...draft, freeVideoCredits: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Pro monthly price (USD)
                </span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={draft.proPriceUsd}
                  onChange={(e) => setDraft({ ...draft, proPriceUsd: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Premium monthly price (USD)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={draft.premiumPriceUsd}
                  onChange={(e) => setDraft({ ...draft, premiumPriceUsd: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Announcement banner (English)
              </span>
              <input
                type="text"
                maxLength={300}
                value={draft.announcementEn}
                onChange={(e) => setDraft({ ...draft, announcementEn: e.target.value })}
                placeholder="Optional site-wide notice"
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Tangazo la tovuti (Kiswahili)
              </span>
              <input
                type="text"
                maxLength={300}
                value={draft.announcementSw}
                onChange={(e) => setDraft({ ...draft, announcementSw: e.target.value })}
                placeholder="Tangazo la hiari"
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.maintenanceMode}
                onChange={(e) => setDraft({ ...draft, maintenanceMode: e.target.checked })}
                className="rounded accent-teal-600"
              />
              <span>Maintenance mode</span>
            </label>

            <div>
              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm transition-colors"
              >
                Save Platform Settings
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
