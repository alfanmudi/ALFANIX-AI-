import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  BookOpen,
  Check,
  Code2,
  Copy,
  FileText,
  ImagePlus,
  Languages,
  Loader2,
  Mic,
  Paperclip,
  PenLine,
  Plus,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { streamChatCompletion, synthesizeSpeech, transcribeAudio } from '../lib/apiClient';
import { getText, TOOL_DEFINITIONS } from '../lib/i18n';
import {
  createChatThread,
  incrementUserUsage,
  saveChatMessage,
} from '../lib/firestoreService';
import type {
  ChatAttachment,
  ChatMessage,
  ChatThread,
  Language,
  ToolMode,
} from '../lib/types';
import { AlfanixLogo } from './AlfanixLogo';
import { MarkdownMessage } from './MarkdownMessage';

interface ChatViewProps {
  language: Language;
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
  userId: string | null;
  activeChat: ChatThread | null;
  messages: ChatMessage[];
  onMessagesChange: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onChatCreated: (thread: ChatThread) => void;
  onChatUpdated: (chatId: string, title: string, preview: string, count: number) => void;
  onOpenAuth: () => void;
  onOpenImageStudioWithPrompt: (prompt: string) => void;
  onOpenVoiceStudio: () => void;
  onOpenLiveVoice: () => void;
  initialPrompt?: string;
  onClearInitialPrompt?: () => void;
}

const ACCEPTED_TYPES =
  'image/png,image/jpeg,image/webp,application/pdf,text/plain,text/markdown,text/csv,application/json,application/xml,.ts,.tsx,.js,.jsx,.py,.sql,.html,.css';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ChatView({
  language,
  toolMode,
  onToolModeChange,
  userId,
  activeChat,
  messages,
  onMessagesChange,
  onChatCreated,
  onChatUpdated,
  onOpenAuth,
  onOpenImageStudioWithPrompt,
  onOpenVoiceStudio,
  onOpenLiveVoice,
  initialPrompt,
  onClearInitialPrompt,
}: ChatViewProps) {
  const t = getText(language);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [attachError, setAttachError] = useState('');
  const [dictating, setDictating] = useState(false);
  const [transcribingMic, setTranscribingMic] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
      textareaRef.current?.focus();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' });
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      audioRef.current?.pause();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const currentTool = TOOL_DEFINITIONS.find((x) => x.id === toolMode) || TOOL_DEFINITIONS[0];

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setAttachError('');
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (attachments.length + files.length > 4) {
      setAttachError(language === 'sw' ? 'Kiwango cha juu ni faili 4.' : 'Maximum 4 files per message.');
      return;
    }

    for (const file of files) {
      if (file.size > 6 * 1024 * 1024) {
        setAttachError(
          language === 'sw'
            ? `${file.name} ni kubwa kuliko 6MB.`
            : `${file.name} exceeds the 6MB limit.`
        );
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const mimeType =
          file.type ||
          (file.name.endsWith('.md') || file.name.endsWith('.ts') || file.name.endsWith('.py')
            ? 'text/plain'
            : 'application/octet-stream');
        setAttachments((prev) => [
          ...prev.slice(0, 3),
          {
            name: file.name,
            mimeType,
            data: result,
            sizeLabel: formatBytes(file.size),
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const stopDictation = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setDictating(false);
  };

  const toggleDictation = async () => {
    if (transcribingMic) return;
    if (dictating) {
      stopDictation();
      return;
    }
    setAttachError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAttachError(
        language === 'sw'
          ? 'Kivinjari hiki hakiruhusu kurekodi sauti.'
          : 'Microphone recording is not supported in this browser.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(mediaChunksRef.current, { type: mimeType.split(';')[0] || 'audio/webm' });
        if (blob.size < 400) return;

        setTranscribingMic(true);
        const reader = new FileReader();
        reader.onloadend = async () => {
          try {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl) return;
            const res = await transcribeAudio(dataUrl, blob.type || 'audio/webm', language);
            if (res.text.trim()) {
              setInput((prev) => (prev.trim() ? `${prev.trim()} ${res.text.trim()}` : res.text.trim()));
              textareaRef.current?.focus();
            }
          } catch (err) {
            setAttachError(
              err instanceof Error
                ? err.message
                : language === 'sw'
                  ? 'Imeshindwa kunukuu sauti.'
                  : 'Unable to transcribe audio.'
            );
          } finally {
            setTranscribingMic(false);
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setDictating(true);
    } catch {
      setAttachError(t.voice.micDenied);
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = async (id: string, text: string) => {
    if (speakingId === id) {
      audioRef.current?.pause();
      audioRef.current = null;
      setSpeakingId(null);
      return;
    }
    audioRef.current?.pause();
    setSpeakingId(id);
    try {
      const res = await synthesizeSpeech(text, language, 'Kore');
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      await audio.play();
    } catch {
      setSpeakingId(null);
    }
  };

  const sendMessage = async (overrideText?: string, isRegenerate = false) => {
    const trimmed = (overrideText !== undefined ? overrideText : input).trim();
    if (!trimmed && attachments.length === 0) return;
    if (streaming) return;

    const currentAttachments = isRegenerate ? [] : [...attachments];
    if (!isRegenerate) {
      setInput('');
      setAttachments([]);
      setAttachError('');
    }

    const baseHistory = isRegenerate
      ? messages.filter((m) => !m.error).slice(0, -1)
      : messages.filter((m) => !m.error);

    let chatThread = activeChat;
    let threadId = activeChat?.id || `local-${Date.now()}`;
    let isNewThread = false;

    const titleCandidate = trimmed.replace(/\s+/g, ' ').slice(0, 64) || 'New Conversation';

    if (userId && !chatThread) {
      try {
        chatThread = await createChatThread(userId, titleCandidate, language, toolMode);
        threadId = chatThread.id;
        isNewThread = true;
        onChatCreated(chatThread);
      } catch (err) {
        console.error('Could not create Firestore chat thread:', err);
      }
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      ownerId: userId || 'guest',
      chatId: threadId,
      role: 'user',
      content:
        trimmed ||
        (language === 'sw' ? 'Tafadhali chambua faili hizi.' : 'Please analyze these attached files.'),
      model: 'user',
      attachmentNames: currentAttachments.map((a) => a.name),
    };

    const assistantMsgId = `asst-${Date.now()}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantMsgId,
      ownerId: userId || 'guest',
      chatId: threadId,
      role: 'assistant',
      content: '',
      model: 'ALFINIX Core',
      attachmentNames: [],
      pending: true,
    };

    const conversationForApi = isRegenerate
      ? baseHistory.map((m) => ({ role: m.role, content: m.content }))
      : [
          ...baseHistory.map((m) => ({ role: m.role, content: m.content })),
          { role: 'user' as const, content: userMsg.content },
        ];

    if (isRegenerate) {
      onMessagesChange(() => [...baseHistory, placeholderAssistant]);
    } else {
      onMessagesChange((prev) => [...prev, userMsg, placeholderAssistant]);
    }

    if (userId && chatThread && !isRegenerate) {
      void saveChatMessage(
        userId,
        threadId,
        'user',
        userMsg.content,
        'user',
        userMsg.attachmentNames,
        {
          title: isNewThread || messages.length === 0 ? titleCandidate : undefined,
          messageCount: baseHistory.length + 1,
        }
      ).catch(() => {});
      void incrementUserUsage(userId, 'chatCount');
    }

    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';
    try {
      await streamChatCompletion({
        messages: conversationForApi,
        language,
        toolMode,
        attachments: currentAttachments,
        signal: controller.signal,
        onDelta: (chunk) => {
          accumulated += chunk;
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: accumulated, pending: true } : m
            )
          );
        },
        onError: (err) => {
          const msg = err.actionHint ? `${err.message} ${err.actionHint}` : err.message;
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: '', pending: false, error: msg } : m
            )
          );
          setStreaming(false);
        },
        onDone: (model) => {
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: accumulated, model: model || 'ALFINIX Core', pending: false }
                : m
            )
          );
          setStreaming(false);

          if (userId && chatThread && accumulated.trim().length > 0) {
            const totalCount = baseHistory.length + (isRegenerate ? 1 : 2);
            void saveChatMessage(
              userId,
              threadId,
              'assistant',
              accumulated,
              model || 'ALFINIX Core',
              [],
              {
                title: isNewThread || messages.length === 0 ? titleCandidate : undefined,
                messageCount: totalCount,
              }
            ).catch(() => {});
            onChatUpdated(
              threadId,
              isNewThread || messages.length === 0 ? titleCandidate : chatThread.title,
              accumulated.replace(/\s+/g, ' ').slice(0, 140),
              totalCount
            );
          }
        },
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        onMessagesChange((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, pending: false } : m))
        );
      } else {
        onMessagesChange((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  pending: false,
                  error: err instanceof Error ? err.message : 'Unable to reach ALFINIX AI server.',
                }
              : m
          )
        );
      }
      setStreaming(false);
    } finally {
      abortRef.current = null;
    }
  };

  const handleRegenerate = () => {
    if (streaming || messages.length === 0) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    void sendMessage(lastUser.content, true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const suggestions: Array<{
    mode: ToolMode;
    icon: typeof PenLine;
    iconColor: string;
    label: string;
  }> = [
    {
      mode: 'writing',
      icon: PenLine,
      iconColor: 'text-[#3987FF]',
      label: language === 'sw' ? 'Nisaidie kuandika' : 'Write anything',
    },
    {
      mode: 'coding',
      icon: Code2,
      iconColor: 'text-[#20D6C2]',
      label: language === 'sw' ? 'Andika msimbo' : 'Code & debug',
    },
    {
      mode: 'translation',
      icon: Languages,
      iconColor: 'text-[#925CFF]',
      label: language === 'sw' ? 'Tafsiri SW/EN' : 'Translate SW / EN',
    },
    {
      mode: 'education',
      icon: BookOpen,
      iconColor: 'text-[#60A5FA]',
      label: language === 'sw' ? 'Nifundishe' : 'Learn a topic',
    },
  ];

  // Glassmorphic rounded message composer with Electric Blue -> Purple gradient Send button
  const composerBlock = (
    <div className="w-full max-w-[48rem] mx-auto space-y-2">
      {attachError && (
        <div className="text-xs text-rose-600 dark:text-rose-300 flex items-center gap-1.5 px-3">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{attachError}</span>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-1">
          {attachments.map((att, idx) => (
            <div
              key={`${att.name}-${idx}`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.16] text-xs text-slate-800 dark:text-[#F5F7FF]"
            >
              <FileText className="w-3.5 h-3.5 text-[#3987FF] shrink-0" />
              <span className="truncate max-w-[160px]">{att.name}</span>
              <span className="text-slate-400 dark:text-[#A6AEC0] font-mono">{att.sizeLabel}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove attachment"
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {toolMode !== 'general' && (
        <div className="px-2 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#3987FF]/10 border border-[#3987FF]/28 text-[11px] font-medium text-[#2563EB] dark:text-[#93C5FD]">
            <span>{currentTool.label[language]}</span>
            <button
              type="button"
              onClick={() => onToolModeChange('general')}
              aria-label="Reset tool mode"
              className="hover:opacity-75"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        </div>
      )}

      <div className="relative rounded-[26px] bg-white/95 dark:bg-[#151B2B]/88 backdrop-blur-xl border border-slate-200 dark:border-[#8BA8E0]/[0.16] shadow-[0_8px_32px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_36px_rgba(0,0,0,0.42)] px-3 py-2 transition-all focus-within:border-[#3987FF]/60 dark:focus-within:border-[#3987FF]/55 focus-within:shadow-[0_0_0_3px_rgba(57,135,255,0.14)]">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          onChange={handleFileSelect}
          className="hidden"
        />

        <div className="flex items-end gap-1.5">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setActionsMenuOpen((open) => !open)}
              aria-label={language === 'sw' ? 'Vitendo zaidi' : 'More actions'}
              aria-haspopup="menu"
              aria-expanded={actionsMenuOpen}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-[#A6AEC0] hover:text-[#3987FF] hover:bg-[#3987FF]/10 transition-colors"
            >
              <Plus className="w-5 h-5" />
            </button>
            {actionsMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 bottom-[calc(100%+0.6rem)] z-30 w-48 rounded-xl border border-slate-200 dark:border-[#8BA8E0]/20 bg-white dark:bg-[#151B2B] p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Paperclip className="w-4 h-4" />
                  {t.chat.attach}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onOpenImageStudioWithPrompt(input.trim());
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <ImagePlus className="w-4 h-4" />
                  {t.chat.imageGen}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onOpenVoiceStudio();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Volume2 className="w-4 h-4" />
                  {t.chat.voiceMode}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onOpenLiveVoice();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <AudioLines className="w-4 h-4" />
                  {t.liveVoice.buttonLabel}
                </button>
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              dictating
                ? language === 'sw'
                  ? 'Inasikiliza... bonyeza kusimamisha'
                  : 'Listening... tap stop when finished'
                : transcribingMic
                  ? t.chat.transcribingMic
                  : t.chat.placeholder
            }
            className="w-full min-w-0 bg-transparent text-[0.95rem] text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/70 resize-none max-h-[200px] px-1.5 py-2 focus:outline-none leading-relaxed"
          />

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void toggleDictation()}
              disabled={transcribingMic || streaming}
              title={dictating ? t.chat.stopDictate : t.chat.dictate}
              aria-label={dictating ? t.chat.stopDictate : t.chat.dictate}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
                dictating
                  ? 'bg-rose-500/18 text-rose-500 dark:text-rose-300 animate-pulse'
                  : 'text-slate-500 dark:text-[#A6AEC0] hover:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              {transcribingMic ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin text-[#3987FF]" />
              ) : dictating ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-[18px] h-[18px]" />
              )}
            </button>

            {streaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                aria-label={t.chat.stop}
                className="alfinix-send-btn w-9 h-9 rounded-full text-white flex items-center justify-center transition-all shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!input.trim() && attachments.length === 0}
                aria-label={t.chat.send}
                className="alfinix-send-btn w-9 h-9 rounded-full text-white flex items-center justify-center transition-all disabled:opacity-35 disabled:shadow-none disabled:cursor-not-allowed shrink-0"
              >
                <ArrowUp className="w-[18px] h-[18px] stroke-[2.3]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const hasMessages = messages.length > 0;

  return (
    <div className="relative flex flex-col h-full min-h-0 bg-[#F4F6FB] dark:bg-[#101522] overflow-hidden transition-colors duration-200">
      {/* Subtle ambient glow strictly on dark empty state (zero layout clutter) */}
      {!hasMessages && (
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute inset-x-0 top-[14%] h-[420px] opacity-40"
          style={{
            background:
              'radial-gradient(ellipse 46% 42% at 50% 45%, rgba(57,135,255,0.22), rgba(146,92,255,0.12) 48%, transparent 78%)',
          }}
        />
      )}

      {/* Subtle Guest Reminder Line */}
      {!userId && (
        <div className="relative z-10 px-4 sm:px-6 py-1.5 text-center text-xs text-slate-500 dark:text-[#A6AEC0]">
          <span>{t.chat.guestBanner} </span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-[#3987FF] hover:underline font-medium"
          >
            {t.auth.signIn}
          </button>
        </div>
      )}

      {!hasMessages ? (
        /* Stunning Welcome Screen */
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pb-12">
          <div className="w-full max-w-[48rem] flex flex-col items-center gap-7">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="p-2 rounded-[22px] bg-white/80 dark:bg-[#151B2B]/90 border border-slate-200 dark:border-[#3987FF]/25 shadow-[0_0_32px_rgba(57,135,255,0.18)]">
                <AlfanixLogo size={46} />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-3xl sm:text-[2.35rem] font-semibold tracking-tight text-slate-900 dark:text-[#F5F7FF] leading-tight">
                  {t.chat.welcomeHeading}
                </h1>
                <p className="text-sm sm:text-[0.95rem] text-slate-500 dark:text-[#A6AEC0] max-w-lg mx-auto">
                  {language === 'sw'
                    ? 'Akili Yako. Mustakabali Wako. Zungumza, andika, buni na utatue changamoto kwa Kiswahili na Kiingereza.'
                    : 'Your Intelligence. Your Future. Ask, create, code, or speak naturally in English and Kiswahili.'}
                </p>
              </div>
            </div>

            {composerBlock}

            {/* Prominent Real-Time Live Voice CTA */}
            <button
              type="button"
              onClick={onOpenLiveVoice}
              className="group relative inline-flex items-center gap-3 px-6 py-3 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-[#20D6C2] via-[#3987FF] to-[#925CFF] shadow-[0_10px_34px_rgba(57,135,255,0.34)] hover:shadow-[0_14px_42px_rgba(32,214,194,0.42)] hover:-translate-y-0.5 transition-all"
            >
              <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-white/20">
                <AudioLines className="w-4 h-4 text-white" />
              </span>
              <span className="tracking-wider">{t.liveVoice.buttonLabel}</span>
            </button>

            {/* Lightweight Quick Suggestion Chips */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {suggestions.map((item) => {
                const Icon = item.icon;
                const def = TOOL_DEFINITIONS.find((d) => d.id === item.mode);
                return (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => {
                      onToolModeChange(item.mode);
                      if (def) setInput(def.starterPrompt[language]);
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#151B2B]/80 backdrop-blur-md border border-slate-200 dark:border-[#8BA8E0]/[0.14] hover:border-[#3987FF]/45 hover:bg-slate-50 dark:hover:bg-[#1B2338] text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition-all"
                  >
                    <Icon className={`w-3.5 h-3.5 ${item.iconColor}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Active Spacious Conversation Area */
        <>
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-6">
            <div className="max-w-[48rem] mx-auto space-y-6">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLastAssistant = !isUser && idx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={`alfinix-msg-enter group flex gap-3.5 sm:gap-4 ${
                      isUser ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {!isUser && (
                      <div className="mt-1 shrink-0">
                        <AlfanixLogo size={28} />
                      </div>
                    )}

                    <div className={`min-w-0 ${isUser ? 'max-w-[82%] sm:max-w-[74%]' : 'flex-1'}`}>
                      {isUser ? (
                        <div className="rounded-[24px] rounded-br-lg bg-gradient-to-br from-[#3987FF]/14 to-[#925CFF]/14 dark:from-[#213054] dark:to-[#242048] border border-[#3987FF]/22 dark:border-[#3987FF]/28 px-4 sm:px-5 py-3 text-[0.95rem] text-slate-900 dark:text-[#F5F7FF] leading-relaxed whitespace-pre-wrap break-words shadow-xs">
                          {msg.content}
                          {msg.attachmentNames.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-[#3987FF]/20 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#2563EB] dark:text-[#20D6C2]">
                              {msg.attachmentNames.map((name, i) => (
                                <span key={`${name}-${i}`} className="inline-flex items-center gap-1">
                                  <FileText className="w-3 h-3" />
                                  <span className="truncate max-w-[180px]">{name}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Clean Glassmorphic AI Response Bubble */
                        <div className="rounded-[22px] bg-white dark:bg-[#151B2B]/82 backdrop-blur-sm border border-slate-200/80 dark:border-[#8BA8E0]/[0.12] px-4 sm:px-5 py-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.2)] space-y-2.5">
                          {msg.error ? (
                            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3.5 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-200">
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                              <p className="leading-relaxed break-words">{msg.error}</p>
                            </div>
                          ) : msg.content ? (
                            <MarkdownMessage content={msg.content} />
                          ) : (
                            <div
                              className="flex items-center gap-2 py-1.5"
                              aria-live="polite"
                              aria-label={t.chat.typing}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="alfinix-typing-dot w-2 h-2 rounded-full bg-[#3987FF]"
                                  style={{ animationDelay: '0ms' }}
                                />
                                <span
                                  className="alfinix-typing-dot w-2 h-2 rounded-full bg-[#925CFF]"
                                  style={{ animationDelay: '160ms' }}
                                />
                                <span
                                  className="alfinix-typing-dot w-2 h-2 rounded-full bg-[#20D6C2]"
                                  style={{ animationDelay: '320ms' }}
                                />
                              </div>
                              <span className="text-xs text-slate-500 dark:text-[#A6AEC0]">
                                {t.chat.typing}...
                              </span>
                            </div>
                          )}

                          {!msg.pending && (msg.content || msg.error) && (
                            <div
                              className={`flex items-center gap-1 pt-1.5 border-t border-slate-100 dark:border-[#8BA8E0]/[0.08] text-slate-400 dark:text-[#A6AEC0] transition-opacity ${
                                isLastAssistant ? 'opacity-100' : 'opacity-75 sm:opacity-60 sm:group-hover:opacity-100'
                              }`}
                            >
                              {msg.content && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(msg.id, msg.content)}
                                    title={copiedId === msg.id ? t.chat.copied : t.chat.copy}
                                    aria-label={copiedId === msg.id ? t.chat.copied : t.chat.copy}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-[#F5F7FF] text-xs transition-colors"
                                  >
                                    {copiedId === msg.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#20D6C2]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span className="hidden sm:inline">
                                      {copiedId === msg.id ? t.chat.copied : t.chat.copy}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSpeak(msg.id, msg.content)}
                                    title={speakingId === msg.id ? t.voice.stopAudio : t.chat.readAloud}
                                    aria-label={speakingId === msg.id ? t.voice.stopAudio : t.chat.readAloud}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-[#F5F7FF] text-xs transition-colors"
                                  >
                                    {speakingId === msg.id ? (
                                      <VolumeX className="w-3.5 h-3.5 text-[#20D6C2]" />
                                    ) : (
                                      <Volume2 className="w-3.5 h-3.5" />
                                    )}
                                    <span className="hidden sm:inline">
                                      {speakingId === msg.id ? t.voice.stopAudio : t.chat.readAloud}
                                    </span>
                                  </button>
                                </>
                              )}
                              {isLastAssistant && !streaming && (
                                <button
                                  type="button"
                                  onClick={handleRegenerate}
                                  title={t.chat.regenerate}
                                  aria-label={t.chat.regenerate}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-[#F5F7FF] text-xs transition-colors"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">{t.chat.regenerate}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          </div>

          {/* Bottom-docked rounded composer */}
          <div className="px-4 sm:px-6 pb-3 pt-1 bg-[#F4F6FB]/95 dark:bg-[#101522]/95 backdrop-blur-md">
            {composerBlock}
            <p className="text-center text-[11px] text-slate-400 dark:text-[#A6AEC0]/70 mt-2">
              {language === 'sw'
                ? 'ALFINIX AI inaweza kufanya makosa. Hakiki taarifa muhimu.'
                : 'ALFINIX AI can make mistakes. Check important info.'}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
