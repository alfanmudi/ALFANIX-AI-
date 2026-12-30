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

  // Auto-grow textarea like ChatGPT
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
      iconColor: 'text-teal-600 dark:text-teal-400',
      label: language === 'sw' ? 'Nisaidie kuandika' : 'Help me write',
    },
    {
      mode: 'coding',
      icon: Code2,
      iconColor: 'text-sky-600 dark:text-sky-400',
      label: language === 'sw' ? 'Andika msimbo' : 'Code',
    },
    {
      mode: 'translation',
      icon: Languages,
      iconColor: 'text-amber-600 dark:text-amber-400',
      label: language === 'sw' ? 'Tafsiri' : 'Translate',
    },
    {
      mode: 'education',
      icon: BookOpen,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      label: language === 'sw' ? 'Nifundishe' : 'Learn',
    },
  ];

  // Shared ChatGPT-style pill composer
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
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-100 dark:bg-[#192230] border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
            >
              <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate max-w-[160px]">{att.name}</span>
              <span className="text-slate-400 dark:text-slate-500 font-mono">
                {att.sizeLabel}
              </span>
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

      {/* Active focused tool pill inside composer */}
      {toolMode !== 'general' && (
        <div className="px-2 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-500/15 border border-teal-200/80 dark:border-teal-400/25 text-[11px] font-medium text-teal-700 dark:text-teal-300">
            <span>{currentTool.label[language]}</span>
            <button
              type="button"
              onClick={() => onToolModeChange('general')}
              aria-label="Reset tool mode"
              className="hover:text-teal-950 dark:hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        </div>
      )}

      <div className="rounded-[28px] bg-white dark:bg-[#18212E] border border-slate-200 dark:border-white/[0.1] shadow-[0_2px_16px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.35)] px-3 pt-2.5 pb-2 transition-shadow focus-within:border-teal-500/60 dark:focus-within:border-teal-400/45 focus-within:shadow-[0_4px_22px_rgba(13,148,136,0.12)]">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          onChange={handleFileSelect}
          className="hidden"
        />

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
          className="w-full bg-transparent text-[0.96rem] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none max-h-[200px] px-2.5 py-1 focus:outline-none leading-relaxed"
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          {/* Left ChatGPT-style utility icons: + Attach, Create image */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={t.chat.attach}
              aria-label={t.chat.attach}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
            >
              <Plus className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onOpenImageStudioWithPrompt(input.trim())}
              title={t.chat.imageGen}
              aria-label={t.chat.imageGen}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
            >
              <ImagePlus className="w-[18px] h-[18px]" />
            </button>
          </div>

          {/* Right controls: Mic Dictate + Voice Mode / Send */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleDictation()}
              disabled={transcribingMic || streaming}
              title={dictating ? t.chat.stopDictate : t.chat.dictate}
              aria-label={dictating ? t.chat.stopDictate : t.chat.dictate}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
                dictating
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 animate-pulse'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              {transcribingMic ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
              ) : dictating ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-[18px] h-[18px]" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenVoiceStudio}
              title={t.chat.voiceMode}
              aria-label={t.chat.voiceMode}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
            >
              <AudioLines className="w-[18px] h-[18px]" />
            </button>

            {streaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                aria-label={t.chat.stop}
                className="w-9 h-9 rounded-full bg-teal-600 dark:bg-teal-500 text-white flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!input.trim() && attachments.length === 0}
                aria-label={t.chat.send}
                className="w-9 h-9 rounded-full bg-gradient-to-br from-teal-600 to-sky-600 dark:from-teal-500 dark:to-sky-500 text-white flex items-center justify-center hover:opacity-92 transition-opacity disabled:bg-slate-200 disabled:bg-none dark:disabled:bg-white/10 disabled:text-slate-400 dark:disabled:text-slate-500 disabled:cursor-not-allowed shrink-0"
              >
                <ArrowUp className="w-[18px] h-[18px] stroke-[2.25]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const hasMessages = messages.length > 0;

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#0B0F17] transition-colors">
      {/* Subtle guest reminder line */}
      {!userId && (
        <div className="px-4 sm:px-6 py-1.5 text-center text-xs text-slate-500 dark:text-slate-400">
          <span>{t.chat.guestBanner} </span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-teal-700 dark:text-teal-300 hover:underline font-medium"
          >
            {t.auth.signIn}
          </button>
        </div>
      )}

      {!hasMessages ? (
        /* Centered ChatGPT Empty State */
        <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pb-14">
          <div className="w-full max-w-[48rem] flex flex-col items-center gap-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <AlfanixLogo size={40} />
              <h1 className="font-display text-2xl sm:text-[2rem] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {t.chat.welcomeHeading}
              </h1>
            </div>

            {composerBlock}

            {/* Lightweight quick suggestion pills */}
            <div className="flex flex-wrap items-center justify-center gap-2">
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
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-transparent border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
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
        /* Active ChatGPT Conversation Stream */
        <>
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-4 pb-6">
            <div className="max-w-[48rem] mx-auto space-y-7">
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
                      <div className="mt-0.5 shrink-0">
                        <AlfanixLogo size={26} />
                      </div>
                    )}

                    <div className={`min-w-0 ${isUser ? 'max-w-[82%] sm:max-w-[72%]' : 'flex-1'}`}>
                      {isUser ? (
                        <div className="rounded-[24px] bg-teal-50 dark:bg-[#162632] text-slate-900 dark:text-slate-100 border border-teal-200/60 dark:border-teal-500/15 px-4 sm:px-5 py-2.5 text-[0.95rem] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                          {msg.attachmentNames.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-teal-200/60 dark:border-white/10 flex flex-wrap gap-x-3 gap-y-1 text-xs text-teal-700 dark:text-teal-300">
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
                        /* Unboxed borderless ChatGPT-style assistant message */
                        <div className="space-y-2 pt-0.5">
                          {msg.error ? (
                            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3.5 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-200">
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                              <p className="leading-relaxed break-words">{msg.error}</p>
                            </div>
                          ) : msg.content ? (
                            <MarkdownMessage content={msg.content} />
                          ) : (
                            <div className="flex items-center gap-1.5 py-2" aria-live="polite" aria-label={t.chat.typing}>
                              <span
                                className="alfinix-typing-dot w-2 h-2 rounded-full bg-teal-500"
                                style={{ animationDelay: '0ms' }}
                              />
                              <span
                                className="alfinix-typing-dot w-2 h-2 rounded-full bg-sky-500"
                                style={{ animationDelay: '150ms' }}
                              />
                              <span
                                className="alfinix-typing-dot w-2 h-2 rounded-full bg-amber-500"
                                style={{ animationDelay: '300ms' }}
                              />
                            </div>
                          )}

                          {!msg.pending && (msg.content || msg.error) && (
                            <div
                              className={`flex items-center gap-1 pt-0.5 text-slate-400 dark:text-slate-500 transition-opacity ${
                                isLastAssistant ? 'opacity-100' : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                              }`}
                            >
                              {msg.content && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(msg.id, msg.content)}
                                    title={copiedId === msg.id ? t.chat.copied : t.chat.copy}
                                    aria-label={copiedId === msg.id ? t.chat.copied : t.chat.copy}
                                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                                  >
                                    {copiedId === msg.id ? (
                                      <Check className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                                    ) : (
                                      <Copy className="w-4 h-4" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSpeak(msg.id, msg.content)}
                                    title={speakingId === msg.id ? t.voice.stopAudio : t.chat.readAloud}
                                    aria-label={speakingId === msg.id ? t.voice.stopAudio : t.chat.readAloud}
                                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                                  >
                                    {speakingId === msg.id ? (
                                      <VolumeX className="w-4 h-4 text-sky-500" />
                                    ) : (
                                      <Volume2 className="w-4 h-4" />
                                    )}
                                  </button>
                                </>
                              )}
                              {isLastAssistant && !streaming && (
                                <button
                                  type="button"
                                  onClick={handleRegenerate}
                                  title={t.chat.regenerate}
                                  aria-label={t.chat.regenerate}
                                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                                >
                                  <RotateCcw className="w-4 h-4" />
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

          {/* Bottom-docked borderless ChatGPT composer */}
          <div className="px-4 sm:px-6 pb-3 pt-1 bg-white dark:bg-[#0B0F17]">
            {composerBlock}
            <p className="text-center text-[11px] text-slate-400 dark:text-slate-500 mt-2">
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
