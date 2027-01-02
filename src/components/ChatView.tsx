import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  Paperclip,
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
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPlusMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [plusMenuOpen]);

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

    const conversationForApi = (
      isRegenerate
        ? baseHistory.map((m) => ({ role: m.role, content: m.content }))
        : [
            ...baseHistory.map((m) => ({ role: m.role, content: m.content })),
            { role: 'user' as const, content: userMsg.content },
          ]
    ).slice(-12);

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

  // Fixed bottom dark pill chat bar: (+) menu left | Message ALFINIX AI | Big Mic | Live Voice | Send
  const composerBlock = (
    <div className="w-full max-w-[48rem] mx-auto space-y-2">
      {attachError && (
        <div className="text-xs text-rose-300 flex items-center gap-1.5 px-3">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{attachError}</span>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-1">
          {attachments.map((att, idx) => (
            <div
              key={`${att.name}-${idx}`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl text-xs text-white"
              style={{ backgroundColor: '#16161e', border: '1px solid #2e2e3d' }}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: '#3987FF' }} />
              <span className="truncate max-w-[150px]">{att.name}</span>
              <span className="font-mono" style={{ color: '#a1a1b5' }}>{att.sizeLabel}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove attachment"
                className="alfinix-icon-btn"
                style={{ padding: '2px', border: 0, backgroundColor: 'transparent' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {toolMode !== 'general' && (
        <div className="px-2 flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
            style={{
              backgroundColor: 'rgba(57,135,255,0.16)',
              border: '1px solid rgba(57,135,255,0.35)',
              color: '#93c5fd',
            }}
          >
            <span>{currentTool.label[language]}</span>
            <button
              type="button"
              onClick={() => onToolModeChange('general')}
              aria-label="Reset tool mode"
              style={{ background: 'transparent', border: 0, color: 'inherit', padding: 0 }}
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        </div>
      )}

      <div className="alfinix-composer-shell" ref={plusMenuRef}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          onChange={handleFileSelect}
          className="hidden"
        />

        {/* (+) Left button housing Attach, Photo/Image Studio, and Voice Studio */}
        <button
          type="button"
          onClick={() => setPlusMenuOpen((prev) => !prev)}
          aria-expanded={plusMenuOpen}
          aria-haspopup="menu"
          aria-label={language === 'sw' ? 'Viongezeo' : 'More actions'}
          title={language === 'sw' ? 'Viongezeo' : 'Attach, Photo & Voice tools'}
          className="alfinix-plus-btn"
          style={{ transform: plusMenuOpen ? 'rotate(45deg)' : 'rotate(0deg)' }}
        >
          <Plus className="w-5 h-5" />
        </button>

        {plusMenuOpen && (
          <div role="menu" className="alfinix-plus-menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                fileInputRef.current?.click();
              }}
              className="alfinix-plus-menu-item"
            >
              <Paperclip className="w-4 h-4 shrink-0" style={{ color: '#3987FF' }} />
              <span>{t.chat.attach}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                onOpenImageStudioWithPrompt(input.trim());
              }}
              className="alfinix-plus-menu-item"
            >
              <ImagePlus className="w-4 h-4 shrink-0" style={{ color: '#925CFF' }} />
              <span>{language === 'sw' ? 'Picha / Tengeneza Picha' : 'Photo & Image Studio'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                onOpenVoiceStudio();
              }}
              className="alfinix-plus-menu-item"
            >
              <Volume2 className="w-4 h-4 shrink-0" style={{ color: '#20D6C2' }} />
              <span>{language === 'sw' ? 'Studio ya Sauti' : 'Voice Studio'}</span>
            </button>
          </div>
        )}

        {/* Message ALFINIX AI input */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            dictating
              ? language === 'sw'
                ? 'Inasikiliza...'
                : 'Listening...'
              : transcribingMic
                ? t.chat.transcribingMic
                : language === 'sw'
                  ? 'Andika ujumbe kwa ALFINIX AI'
                  : 'Message ALFINIX AI'
          }
          className="alfinix-composer-input"
        />

        {/* Big Mic button (Voice Dictation) */}
        <button
          type="button"
          onClick={() => void toggleDictation()}
          disabled={transcribingMic || streaming}
          title={dictating ? t.chat.stopDictate : t.chat.dictate}
          aria-label={dictating ? t.chat.stopDictate : t.chat.dictate}
          className={`alfinix-mic-btn ${dictating ? 'recording animate-pulse' : ''}`}
        >
          {transcribingMic ? (
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: '#3987FF' }} />
          ) : dictating ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Mic className="w-5 h-5" />
          )}
        </button>

        {/* Live Voice call button INSIDE the typing bar */}
        <button
          type="button"
          onClick={onOpenLiveVoice}
          title={t.liveVoice.buttonLabel}
          aria-label={t.liveVoice.buttonLabel}
          className="alfinix-live-btn"
        >
          <AudioLines className="w-5 h-5" />
        </button>

        {/* Send / Stop button */}
        {streaming ? (
          <button
            type="button"
            onClick={stopStreaming}
            aria-label={t.chat.stop}
            className="alfinix-send-btn w-10 h-10 rounded-full flex items-center justify-center"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void sendMessage()}
            disabled={!input.trim() && attachments.length === 0}
            aria-label={t.chat.send}
            className="alfinix-send-btn w-10 h-10 rounded-full flex items-center justify-center"
          >
            <ArrowUp className="w-5 h-5 stroke-[2.3]" />
          </button>
        )}
      </div>
    </div>
  );

  const hasMessages = messages.length > 0;

  return (
    <div
      className="relative flex flex-col h-full min-h-0 overflow-hidden"
      style={{ backgroundColor: '#0b0b0f', color: '#ffffff' }}
    >
      {/* Subtle ambient glow strictly behind logo on empty screen */}
      {!hasMessages && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[20%] h-[360px] opacity-35"
          style={{
            background:
              'radial-gradient(ellipse 46% 42% at 50% 45%, rgba(57,135,255,0.22), rgba(146,92,255,0.14) 48%, transparent 78%)',
          }}
        />
      )}

      {!hasMessages ? (
        /* Clean Center Welcome Screen: A logo + "Hello, I'm ALFINIX AI", NO suggestion cards */
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6">
          <div className="flex flex-col items-center gap-5 text-center">
            <div
              className="p-2.5 rounded-[24px]"
              style={{
                backgroundColor: '#14141d',
                border: '1px solid rgba(57,135,255,0.32)',
                boxShadow: '0 0 40px rgba(57,135,255,0.18)',
              }}
            >
              <AlfanixLogo size={56} />
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white">
              {language === 'sw' ? "Habari, mimi ni ALFINIX AI" : "Hello, I'm ALFINIX AI"}
            </h1>
          </div>
        </div>
      ) : (
        /* Active Spacious Conversation Area */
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
      )}

      {/* Always-fixed bottom chat bar */}
      <div className="alfinix-chat-dock">
        {composerBlock}
      </div>
    </div>
  );
}
