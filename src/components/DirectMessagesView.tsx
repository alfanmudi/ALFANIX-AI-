import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  markDirectThreadRead,
  sendDirectMessage,
  subscribeDirectMessages,
  subscribeDirectThread,
} from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { DirectMessage, DirectThread, Language, UserProfile } from '../lib/types';

interface DirectMessagesViewProps {
  language: Language;
  userId: string | null;
  profile: UserProfile | null;
  onOpenAuth: () => void;
}

function formatMessageTime(ts: unknown): string {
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

export function DirectMessagesView({
  language,
  userId,
  profile,
  onOpenAuth,
}: DirectMessagesViewProps) {
  const t = getText(language);
  const [thread, setThread] = useState<DirectThread | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!userId) {
      setThread(null);
      setMessages([]);
      return;
    }

    const unsubThread = subscribeDirectThread(
      userId,
      (nextThread) => {
        setThread(nextThread);
        if (nextThread && nextThread.unreadForUser > 0) {
          void markDirectThreadRead(userId, 'user');
        }
      },
      () => {
        setError(t.messages.sendError);
      }
    );

    const unsubMessages = subscribeDirectMessages(
      userId,
      (nextMsgs) => {
        setMessages(nextMsgs);
      },
      () => {
        setError(t.messages.sendError);
      }
    );

    return () => {
      unsubThread();
      unsubMessages();
    };
  }, [userId, t.messages.sendError]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !userId || sending) return;
    setSending(true);
    setError('');
    try {
      await sendDirectMessage({
        threadUserId: userId,
        threadDisplayName: profile?.displayName || 'ALFINIX Member',
        threadPhotoURL: profile?.photoURL || '',
        senderUid: userId,
        senderRole: 'user',
        senderName: profile?.displayName || 'ALFINIX Member',
        text,
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.messages.sendError);
    } finally {
      setSending(false);
    }
  };

  if (!userId) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.14] p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#20D6C2]/15 border border-[#20D6C2]/30 flex items-center justify-center mx-auto">
            <MessageCircle className="w-6 h-6 text-[#20D6C2]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
              {t.messages.signInTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
              {t.messages.signInBody}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="alfinix-send-btn w-full py-2.5 px-4 rounded-xl text-white text-sm font-semibold"
          >
            {t.auth.signIn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
      {/* Header Banner */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-[#8BA8E0]/[0.12] bg-white/80 dark:bg-[#151B2B]/70 backdrop-blur-md shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#3987FF]/20 via-[#925CFF]/20 to-[#20D6C2]/20 border border-[#3987FF]/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#20D6C2]" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                {t.messages.title}
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#A6AEC0] truncate">
                {t.messages.directNotice}
              </p>
            </div>
          </div>

          {thread && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 border ${
                thread.status === 'resolved'
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-[#20D6C2] border-[#20D6C2]/25'
                  : 'bg-[#3987FF]/12 text-[#2563EB] dark:text-[#7BB1FF] border-[#3987FF]/25'
              }`}
            >
              {thread.status === 'resolved' && <CheckCircle2 className="w-3 h-3" />}
              {thread.status === 'resolved' ? t.messages.statusResolved : t.messages.statusOpen}
            </span>
          )}
        </div>
      </div>

      {/* Live Messages Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#3987FF]/12 border border-[#3987FF]/25 flex items-center justify-center mx-auto">
                <MessageCircle className="w-6 h-6 text-[#3987FF]" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {t.messages.emptyTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-[#A6AEC0] max-w-md mx-auto leading-relaxed">
                {t.messages.emptyBody}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isFromAdmin = msg.senderRole === 'admin';
              const timeStr = formatMessageTime(msg.createdAt);
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isFromAdmin ? 'items-start' : 'items-end'} alfinix-msg-enter`}
                >
                  <div className="flex items-center gap-2 mb-1 px-1">
                    {isFromAdmin && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#20D6C2]">
                        <ShieldCheck className="w-3 h-3" />
                        {msg.senderName || t.messages.founderBadge}
                      </span>
                    )}
                    {!isFromAdmin && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-[#A6AEC0]">
                        {t.messages.youLabel}
                      </span>
                    )}
                    {timeStr && (
                      <span className="text-[10px] text-slate-400 dark:text-[#A6AEC0]/65 tabular-nums">
                        {timeStr}
                      </span>
                    )}
                  </div>
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isFromAdmin
                        ? 'bg-white dark:bg-[#151B2B] border border-[#20D6C2]/30 text-slate-900 dark:text-[#F5F7FF] rounded-tl-sm'
                        : 'bg-gradient-to-br from-[#3987FF]/18 to-[#925CFF]/18 dark:from-[#3987FF]/24 dark:to-[#925CFF]/24 border border-[#3987FF]/30 text-slate-900 dark:text-[#F5F7FF] rounded-tr-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="px-4 sm:px-6 pb-4 pt-2 shrink-0 bg-[#F4F6FB]/90 dark:bg-[#101522]/90 backdrop-blur-md">
        <form onSubmit={(e) => void handleSend(e)} className="max-w-3xl mx-auto space-y-2">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 px-3 py-2 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.16] p-2 shadow-sm focus-within:border-[#3987FF]/60 transition-colors">
            <textarea
              rows={1}
              maxLength={4000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={t.messages.placeholder}
              className="flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/65 focus:outline-none max-h-36"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label={t.messages.send}
              className="alfinix-send-btn h-10 w-10 rounded-xl flex items-center justify-center text-white shrink-0 disabled:opacity-45 transition-all"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-center text-slate-500 dark:text-[#A6AEC0]/70">
            {t.messages.subtitle}
          </p>
        </form>
      </div>
    </div>
  );
}
