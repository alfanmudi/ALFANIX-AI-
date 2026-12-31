import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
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
  markDirectThreadRead,
  sendDirectMessage,
  setDirectThreadStatus,
  subscribeAllDirectThreads,
  subscribeDirectMessages,
} from '../lib/firestoreService';
import type {
  DirectMessage,
  DirectThread,
  PlanTier,
  PlatformSettings,
  SubscriptionOrder,
  UserProfile,
} from '../lib/types';

interface AdminConsoleViewProps {
  isAdmin: boolean;
  adminUid: string | null;
  adminName?: string;
  settings: PlatformSettings;
  onSettingsUpdated: (next: PlatformSettings) => void;
}

type AdminTab = 'overview' | 'users' | 'messages' | 'orders' | 'settings';

function formatShortTime(ts: unknown): string {
  if (!ts) return '';
  const maybeTimestamp = ts as { toDate?: () => Date; seconds?: number };
  const date =
    typeof maybeTimestamp.toDate === 'function'
      ? maybeTimestamp.toDate()
      : typeof maybeTimestamp.seconds === 'number'
        ? new Date(maybeTimestamp.seconds * 1000)
        : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AdminConsoleView({
  isAdmin,
  adminUid,
  adminName,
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

  // Direct messaging inbox state (only active after Founder Secret Gate unlocks)
  const [threads, setThreads] = useState<DirectThread[]>([]);
  const [activeThreadTarget, setActiveThreadTarget] = useState<{
    userId: string;
    displayName: string;
    photoURL: string;
  } | null>(null);
  const [threadMessages, setThreadMessages] = useState<DirectMessage[]>([]);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const inboxBottomRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!isAdmin || !sessionToken || !authStatus?.unlocked) {
      setThreads([]);
      setActiveThreadTarget(null);
      setThreadMessages([]);
      return;
    }
    const unsub = subscribeAllDirectThreads(
      (next) => setThreads(next),
      (err) => setError(err.message)
    );
    return () => unsub();
  }, [isAdmin, sessionToken, authStatus?.unlocked]);

  useEffect(() => {
    if (!isAdmin || !sessionToken || !authStatus?.unlocked || !activeThreadTarget) {
      setThreadMessages([]);
      return;
    }
    const targetId = activeThreadTarget.userId;
    const matched = threads.find((th) => th.userId === targetId);
    if (matched && matched.unreadForAdmin > 0) {
      void markDirectThreadRead(targetId, 'admin');
    }
    const unsub = subscribeDirectMessages(
      targetId,
      (msgs) => setThreadMessages(msgs),
      (err) => setError(err.message)
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, sessionToken, authStatus?.unlocked, activeThreadTarget?.userId]);

  useEffect(() => {
    inboxBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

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
    setThreads([]);
    setActiveThreadTarget(null);
    setThreadMessages([]);
    setAuthStatus((prev) => (prev ? { ...prev, unlocked: false } : null));
    setNotice('Founder console locked.');
  };

  if (!isAdmin) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-[#F4F6FB] dark:bg-[#101522]">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#151B2B] border border-rose-300 dark:border-rose-500/25 p-6 text-center space-y-3 shadow-xs">
          <Shield className="w-8 h-8 text-rose-500 dark:text-rose-400 mx-auto" />
          <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
            Restricted Access
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A6AEC0]">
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
      <div className="h-full flex items-center justify-center p-6 bg-[#F4F6FB] dark:bg-[#101522]">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.16] p-7 space-y-5 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#3987FF]/12 border border-[#3987FF]/28 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-[#3987FF]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {needsSetup ? 'Set Private Founder Secret' : 'Founder Verification Required'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#A6AEC0]">
                ALFINIX AI Owner Administration
              </p>
            </div>
          </div>

          {checkingGate ? (
            <p className="text-sm text-slate-500 dark:text-[#A6AEC0] py-4 text-center">
              Verifying security status...
            </p>
          ) : needsSetup ? (
            <form onSubmit={handleBootstrapSecret} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
                No server-side founder authentication secret is configured yet. Create a private
                secret (8+ characters) now to protect this console, or set{' '}
                <code className="font-mono text-[#3987FF] dark:text-[#20D6C2]">
                  FOUNDER_ADMIN_SECRET
                </code>{' '}
                in Settings &gt; Secrets. The secret is hashed on the server and never displayed.
              </p>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-[#D5DCF0]">
                  New Private Founder Secret
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="Enter strong private secret"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-[#D5DCF0]">
                  Confirm Secret
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmSecretInput}
                  onChange={(e) => setConfirmSecretInput(e.target.value)}
                  placeholder="Re-enter private secret"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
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
                className="w-full py-2.5 px-4 rounded-xl alfinix-send-btn text-white font-semibold text-sm disabled:opacity-50"
              >
                {verifying ? 'Saving...' : 'Save Secret & Unlock Console'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleUnlock} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
                Enter your private founder authentication secret to unlock administrative controls
                for this session. The session token stays only in memory and clears when you lock or
                refresh.
              </p>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-[#D5DCF0]">
                  Private Founder Secret
                </span>
                <input
                  type="password"
                  required
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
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
                className="w-full py-2.5 px-4 rounded-xl alfinix-send-btn text-white font-semibold text-sm disabled:opacity-50"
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
  const totalUnreadMessages = threads.reduce((sum, th) => sum + (th.unreadForAdmin || 0), 0);
  const pendingOrders = orders.filter((o) => o.status === 'pending_provider_setup');
  const approvedValue = orders
    .filter((o) => o.status === 'approved_manual')
    .reduce((sum, o) => sum + (o.amountUsd || 0), 0);

  const activeThreadMeta = activeThreadTarget
    ? threads.find((th) => th.userId === activeThreadTarget.userId) || null
    : null;

  const handleOpenUserChat = (target: { userId: string; displayName: string; photoURL: string }) => {
    setActiveThreadTarget(target);
    setTab('messages');
    const matched = threads.find((th) => th.userId === target.userId);
    if (matched && matched.unreadForAdmin > 0) {
      void markDirectThreadRead(target.userId, 'admin');
    }
  };

  const handleSendAdminReply = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!adminUid || !activeThreadTarget || !replyDraft.trim() || sendingReply) return;
    setSendingReply(true);
    setError('');
    try {
      await sendDirectMessage({
        threadUserId: activeThreadTarget.userId,
        threadDisplayName: activeThreadTarget.displayName,
        threadPhotoURL: activeThreadTarget.photoURL,
        senderUid: adminUid,
        senderRole: 'admin',
        senderName: adminName || 'Alfan Mudi · ALFINIX Team',
        text: replyDraft.trim(),
      });
      setReplyDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleThreadStatus = async (thread: DirectThread) => {
    const nextStatus = thread.status === 'resolved' ? 'open' : 'resolved';
    try {
      await setDirectThreadStatus(thread.userId, nextStatus);
      setNotice(`Conversation marked ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update conversation status.');
    }
  };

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
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-[#8BA8E0]/[0.12] pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Admin Console
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#A6AEC0] mt-1">
              Authorized founder administration for ALFINIX AI users, credits, orders, and settings.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll(sessionToken)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#8BA8E0]/[0.16] text-xs font-medium text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-[#8BA8E0]/[0.08] transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLock()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] overflow-x-auto max-w-full">
          {(['overview', 'users', 'messages', 'orders', 'settings'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                tab === t
                  ? 'bg-white dark:bg-[#3987FF]/20 text-[#2563EB] dark:text-[#F5F7FF] shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
              }`}
            >
              <span>{t}</span>
              {t === 'messages' && totalUnreadMessages > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#20D6C2] text-[#0A0E18] text-[10px] font-bold tabular-nums">
                  {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
                </span>
              )}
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
                  className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-5 shadow-xs"
                >
                  <p className="text-xs text-slate-500 dark:text-[#A6AEC0]">{kpi.label}</p>
                  <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-5 space-y-4 shadow-xs">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Plan Distribution
                </h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={planCounts}>
                      <CartesianGrid stroke="rgba(139,168,224,0.14)" vertical={false} />
                      <XAxis dataKey="name" stroke="#A6AEC0" fontSize={12} />
                      <YAxis allowDecimals={false} stroke="#A6AEC0" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          background: '#151B2B',
                          border: '1px solid rgba(139,168,224,0.22)',
                          borderRadius: '10px',
                          color: '#F5F7FF',
                        }}
                      />
                      <Bar dataKey="count" fill="#3987FF" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-5 space-y-3 shadow-xs">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Service & Runtime Summary
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-[#8BA8E0]/[0.08] text-xs">
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">AI Service Configured</dt>
                    <dd
                      className={
                        overview?.envStatus.aiConfigured
                          ? 'text-emerald-700 dark:text-[#20D6C2] font-medium'
                          : 'text-amber-700 dark:text-amber-300 font-medium'
                      }
                    >
                      {overview?.envStatus.aiConfigured ? 'Yes' : 'Not detected'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">Founder Secret Active</dt>
                    <dd
                      className={
                        overview?.envStatus.secretConfigured
                          ? 'text-emerald-700 dark:text-[#20D6C2] font-medium'
                          : 'text-amber-700 dark:text-amber-300 font-medium'
                      }
                    >
                      {overview?.envStatus.secretConfigured ? 'Protected' : 'Unset'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">
                      Payment Provider Configured
                    </dt>
                    <dd
                      className={
                        overview?.envStatus.paymentsConfigured
                          ? 'text-emerald-700 dark:text-[#20D6C2] font-medium'
                          : 'text-amber-700 dark:text-amber-300 font-medium'
                      }
                    >
                      {overview?.envStatus.paymentsConfigured ? 'Yes' : 'Pending setup'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">Pending Upgrade Orders</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-[#F5F7FF]">
                      {pendingOrders.length}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">Session Chat Requests</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-[#F5F7FF]">
                      {overview?.metrics.chatRequests ?? 0}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">Session Voice Requests</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-[#F5F7FF]">
                      {(overview?.metrics.voiceTranscribeRequests ?? 0) +
                        (overview?.metrics.voiceSpeakRequests ?? 0)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-[#A6AEC0]">Session Media Errors</dt>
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
          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] shadow-xs">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-[#A6AEC0] border-b border-slate-200 dark:border-[#8BA8E0]/[0.12]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">User</th>
                  <th className="text-left px-4 py-3 font-medium">Plan</th>
                  <th className="text-right px-4 py-3 font-medium">Chats</th>
                  <th className="text-right px-4 py-3 font-medium">Image Cr.</th>
                  <th className="text-right px-4 py-3 font-medium">Video Cr.</th>
                  <th className="text-right px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#8BA8E0]/[0.08]">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-[#8BA8E0]/[0.04]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-[#F5F7FF]">
                        {u.displayName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#A6AEC0] font-mono truncate max-w-[180px]">
                        {u.uid}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.plan}
                        onChange={(e) => void handleUpdateUserPlan(u.uid, e.target.value as PlanTier)}
                        className="rounded-lg bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F5F7FF]"
                      >
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                        <option value="premium">Premium</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-[#D5DCF0]">
                      {u.chatCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#2563EB] dark:text-[#20D6C2]">
                      {u.imageCredits}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6D28D9] dark:text-[#925CFF]">
                      {u.videoCredits}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenUserChat({
                            userId: u.uid,
                            displayName: u.displayName,
                            photoURL: u.photoURL || '',
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#3987FF] hover:underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGrantCredits(u, 10, 0)}
                        className="text-xs font-medium text-[#2563EB] dark:text-[#20D6C2] hover:underline"
                      >
                        +10 Img
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGrantCredits(u, 0, 5)}
                        className="text-xs font-medium text-[#6D28D9] dark:text-[#925CFF] hover:underline"
                      >
                        +5 Vid
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-[#A6AEC0]">
                      No registered users found yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'messages' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] overflow-hidden min-h-[520px] max-h-[68vh] shadow-xs">
            {/* Thread List */}
            <div
              className={`lg:col-span-4 border-r border-slate-200 dark:border-[#8BA8E0]/[0.12] flex flex-col min-h-0 ${
                activeThreadTarget ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#8BA8E0]/[0.1] flex items-center justify-between gap-2 shrink-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Direct Inbox ({threads.length})
                </h2>
                {totalUnreadMessages > 0 && (
                  <span className="text-[11px] font-medium text-[#20D6C2]">
                    {totalUnreadMessages} unread
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#8BA8E0]/[0.08]">
                {threads.map((th) => {
                  const selected = activeThreadTarget?.userId === th.userId;
                  return (
                    <button
                      key={th.userId}
                      type="button"
                      onClick={() =>
                        handleOpenUserChat({
                          userId: th.userId,
                          displayName: th.displayName,
                          photoURL: th.photoURL || '',
                        })
                      }
                      className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                        selected
                          ? 'bg-[#3987FF]/12 dark:bg-[#3987FF]/16'
                          : 'hover:bg-slate-50 dark:hover:bg-[#8BA8E0]/[0.05]'
                      }`}
                    >
                      {th.photoURL ? (
                        <img
                          src={th.photoURL}
                          alt={th.displayName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0 border border-[#8BA8E0]/20"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#3987FF] to-[#925CFF] flex items-center justify-center text-xs font-semibold text-white shrink-0">
                          {(th.displayName || 'U').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                            {th.displayName}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-[#A6AEC0]/70 tabular-nums shrink-0">
                            {formatShortTime(th.updatedAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#A6AEC0] truncate">
                          {th.lastSenderRole === 'admin' ? 'You: ' : ''}
                          {th.lastMessagePreview || 'No messages yet'}
                        </p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <span
                            className={`text-[10px] font-medium capitalize ${
                              th.status === 'resolved'
                                ? 'text-[#20D6C2]'
                                : 'text-[#3987FF]'
                            }`}
                          >
                            {th.status}
                          </span>
                          {th.unreadForAdmin > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-[#20D6C2] text-[#0A0E18] text-[10px] font-bold tabular-nums">
                              {th.unreadForAdmin}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {threads.length === 0 && (
                  <div className="p-6 text-center space-y-2">
                    <MessageCircle className="w-7 h-7 text-[#3987FF]/60 mx-auto" />
                    <p className="text-xs text-slate-500 dark:text-[#A6AEC0]">
                      No direct conversations yet. You can start a chat from the Users tab.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Active Conversation */}
            <div
              className={`lg:col-span-8 flex flex-col min-h-0 bg-[#F4F6FB]/60 dark:bg-[#101522]/60 ${
                activeThreadTarget ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {activeThreadTarget ? (
                <>
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-[#8BA8E0]/[0.12] bg-white dark:bg-[#151B2B] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setActiveThreadTarget(null)}
                        aria-label="Back to inbox"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-[#A6AEC0] hover:bg-slate-100 dark:hover:bg-white/[0.06] lg:hidden"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                          {activeThreadTarget.displayName}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-[#A6AEC0] truncate">
                          {activeThreadTarget.userId}
                        </p>
                      </div>
                    </div>
                    {activeThreadMeta && (
                      <button
                        type="button"
                        onClick={() => void handleToggleThreadStatus(activeThreadMeta)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#8BA8E0]/[0.16] text-xs font-medium text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-[#8BA8E0]/[0.08] shrink-0"
                      >
                        {activeThreadMeta.status === 'resolved' ? 'Reopen' : 'Mark Resolved'}
                      </button>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {threadMessages.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-[#A6AEC0] text-center py-10">
                        Send the first direct message to {activeThreadTarget.displayName}.
                      </p>
                    ) : (
                      threadMessages.map((msg) => {
                        const isMine = msg.senderRole === 'admin';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div className="flex items-center gap-2 mb-1 px-1">
                              <span className="text-[10px] font-medium text-slate-500 dark:text-[#A6AEC0]">
                                {isMine ? 'You (Founder)' : msg.senderName}
                              </span>
                              <span className="text-[10px] text-slate-400 dark:text-[#A6AEC0]/65 tabular-nums">
                                {formatShortTime(msg.createdAt)}
                              </span>
                            </div>
                            <div
                              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                                isMine
                                  ? 'bg-gradient-to-br from-[#3987FF]/22 to-[#925CFF]/22 border border-[#3987FF]/35 text-slate-900 dark:text-[#F5F7FF] rounded-tr-sm'
                                  : 'bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.14] text-slate-900 dark:text-[#F5F7FF] rounded-tl-sm'
                              }`}
                            >
                              {msg.text}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={inboxBottomRef} />
                  </div>

                  <form
                    onSubmit={(e) => void handleSendAdminReply(e)}
                    className="p-3 border-t border-slate-200 dark:border-[#8BA8E0]/[0.12] bg-white dark:bg-[#151B2B] flex items-end gap-2 shrink-0"
                  >
                    <textarea
                      rows={1}
                      maxLength={4000}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendAdminReply();
                        }
                      }}
                      placeholder={`Reply directly to ${activeThreadTarget.displayName}...`}
                      className="flex-1 resize-none rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-200 dark:border-[#8BA8E0]/[0.16] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/65 focus:border-[#3987FF] focus:outline-none max-h-28"
                    />
                    <button
                      type="submit"
                      disabled={!replyDraft.trim() || sendingReply}
                      aria-label="Send reply"
                      className="alfinix-send-btn h-10 w-10 rounded-xl flex items-center justify-center text-white shrink-0 disabled:opacity-45"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <MessageCircle className="w-8 h-8 text-[#3987FF]/60" />
                  <p className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF]">
                    Select a conversation
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#A6AEC0] max-w-xs">
                    Pick a thread on the left or click Message next to any user in the Users tab.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] shadow-xs">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-[#A6AEC0] border-b border-slate-200 dark:border-[#8BA8E0]/[0.12]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Order</th>
                  <th className="text-left px-4 py-3 font-medium">Owner</th>
                  <th className="text-left px-4 py-3 font-medium">Plan</th>
                  <th className="text-right px-4 py-3 font-medium">Amount</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#8BA8E0]/[0.08]">
                {orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-[#A6AEC0]">
                      {ord.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-[#D5DCF0] truncate max-w-[140px]">
                      {ord.ownerId}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-900 dark:text-[#F5F7FF]">
                      {ord.plan}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-[#F5F7FF]">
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
                          className="text-xs font-medium text-emerald-700 dark:text-[#20D6C2] hover:underline"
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
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-[#A6AEC0]">
                      No subscription requests logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'settings' && (
          <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-6 space-y-5 max-w-2xl shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-[#D5DCF0]">
                  Free starter image credits
                </span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={draft.freeImageCredits}
                  onChange={(e) => setDraft({ ...draft, freeImageCredits: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-[#D5DCF0]">
                  Free starter video credits
                </span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={draft.freeVideoCredits}
                  onChange={(e) => setDraft({ ...draft, freeVideoCredits: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-[#D5DCF0]">
                  Pro monthly price (USD)
                </span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={draft.proPriceUsd}
                  onChange={(e) => setDraft({ ...draft, proPriceUsd: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-slate-700 dark:text-[#D5DCF0]">
                  Premium monthly price (USD)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={draft.premiumPriceUsd}
                  onChange={(e) => setDraft({ ...draft, premiumPriceUsd: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-[#D5DCF0]">
                Announcement banner (English)
              </span>
              <input
                type="text"
                maxLength={300}
                value={draft.announcementEn}
                onChange={(e) => setDraft({ ...draft, announcementEn: e.target.value })}
                placeholder="Optional site-wide notice"
                className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-[#D5DCF0]">
                Tangazo la tovuti (Kiswahili)
              </span>
              <input
                type="text"
                maxLength={300}
                value={draft.announcementSw}
                onChange={(e) => setDraft({ ...draft, announcementSw: e.target.value })}
                placeholder="Tangazo la hiari"
                className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-300 dark:border-[#8BA8E0]/[0.16] px-3 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:border-[#3987FF] focus:outline-none"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#D5DCF0] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.maintenanceMode}
                onChange={(e) => setDraft({ ...draft, maintenanceMode: e.target.checked })}
                className="rounded accent-[#3987FF]"
              />
              <span>Maintenance mode</span>
            </label>

            <div>
              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                className="px-5 py-2.5 rounded-xl alfinix-send-btn text-white font-semibold text-sm"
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
