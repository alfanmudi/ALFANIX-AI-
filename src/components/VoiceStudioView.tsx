import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Mic, MicOff, Square, Volume2 } from 'lucide-react';
import { streamChatCompletion, synthesizeSpeech, transcribeAudio } from '../lib/apiClient';
import { incrementUserUsage } from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { Language } from '../lib/types';

interface VoiceStudioViewProps {
  language: Language;
  userId: string | null;
}

type VoicePhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';
type VoiceChoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

interface VoiceTurn {
  id: string;
  userText: string;
  aiText: string;
  timestamp: string;
}

const VOICES: Array<{ id: VoiceChoice; label: string; note: string }> = [
  { id: 'Kore', label: 'Kore', note: 'Warm & balanced' },
  { id: 'Puck', label: 'Puck', note: 'Upbeat & bright' },
  { id: 'Charon', label: 'Charon', note: 'Deep & calm' },
  { id: 'Fenrir', label: 'Fenrir', note: 'Crisp & energetic' },
  { id: 'Zephyr', label: 'Zephyr', note: 'Soft & clear' },
];

export function VoiceStudioView({ language, userId }: VoiceStudioViewProps) {
  const t = getText(language);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [voice, setVoice] = useState<VoiceChoice>('Kore');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [level, setLevel] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(24).fill(0.12));
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [liveUserText, setLiveUserText] = useState('');
  const [liveAiText, setLiveAiText] = useState('');
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudioMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setLevel(0);
    setBars(Array(24).fill(0.12));
  };

  const cleanupMedia = () => {
    stopAudioMeter();
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    analyserRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupMedia();
      playbackAudioRef.current?.pause();
    };
  }, []);

  const pumpAnalyser = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const loop = () => {
      if (!analyserRef.current) return;
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      const sampled: number[] = [];
      const bucket = Math.max(1, Math.floor(freqData.length / 24));
      for (let i = 0; i < 24; i++) {
        let local = 0;
        for (let j = 0; j < bucket; j++) {
          local += freqData[i * bucket + j] || 0;
        }
        const norm = Math.min(1, local / (bucket * 200));
        sampled.push(Math.max(0.1, norm));
        sum += norm;
      }
      setBars(sampled);
      setLevel(Math.min(1, sum / 24));
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const playSynthesizedReply = async (text: string) => {
    setPhase('speaking');
    try {
      const tts = await synthesizeSpeech(text, language, voice);
      const audio = new Audio(`data:${tts.mimeType};base64,${tts.audioBase64}`);
      playbackAudioRef.current = audio;

      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        analyser.connect(ctx.destination);
        analyserRef.current = analyser;
        pumpAnalyser();
      } catch {
        // Fallback if Web Audio routing isn't permitted
      }

      audio.onended = () => {
        cleanupMedia();
        setPhase('idle');
      };
      audio.onerror = () => {
        cleanupMedia();
        setPhase('idle');
      };

      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to play AI voice.');
      cleanupMedia();
      setPhase('idle');
    }
  };

  const stopPlayback = () => {
    playbackAudioRef.current?.pause();
    playbackAudioRef.current = null;
    cleanupMedia();
    setPhase('idle');
  };

  const startRecording = async () => {
    setError('');
    stopPlayback();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyserRef.current = analyser;
      pumpAnalyser();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        cleanupMedia();
        void processAudioBlob(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setPhase('listening');
    } catch {
      setError(t.voice.micDenied);
      cleanupMedia();
      setPhase('idle');
    }
  };

  const stopRecordingAndSend = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const processAudioBlob = async (blob: Blob) => {
    if (blob.size < 800) {
      setError(
        language === 'sw'
          ? 'Sauti fupi mno. Tafadhali zungumza tena.'
          : 'Recording too short. Please speak again.'
      );
      setPhase('idle');
      return;
    }

    setPhase('transcribing');
    setLiveUserText('');
    setLiveAiText('');

    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(blob);
    });

    try {
      const transcript = await transcribeAudio(dataUrl, blob.type || 'audio/webm', language);
      if (!transcript.text) {
        setError(
          language === 'sw'
            ? 'Hakuna maneno yaliyotambuliwa.'
            : 'No speech detected in the recording.'
        );
        setPhase('idle');
        return;
      }

      setLiveUserText(transcript.text);
      setPhase('thinking');

      const history = turns.flatMap((turn) => [
        { role: 'user' as const, content: turn.userText },
        { role: 'assistant' as const, content: turn.aiText },
      ]);

      let aiReply = '';
      await streamChatCompletion({
        messages: [...history, { role: 'user', content: transcript.text }],
        language,
        toolMode: 'general',
        onDelta: (chunk) => {
          aiReply += chunk;
          setLiveAiText(aiReply);
        },
        onError: (err) => {
          setError(err.actionHint ? `${err.message} ${err.actionHint}` : err.message);
          setPhase('idle');
        },
        onDone: () => {
          const cleanReply = aiReply.trim();
          if (cleanReply) {
            setTurns((prev) => [
              {
                id: `turn-${Date.now()}`,
                userText: transcript.text,
                aiText: cleanReply,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              },
              ...prev,
            ]);
            if (userId) void incrementUserUsage(userId, 'voiceTurns');
            if (autoSpeak) {
              void playSynthesizedReply(cleanReply);
            } else {
              setPhase('idle');
            }
          } else {
            setPhase('idle');
          }
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice processing failed.');
      setPhase('idle');
    }
  };

  const phaseLabel =
    phase === 'listening'
      ? t.voice.listening
      : phase === 'transcribing'
        ? t.voice.transcribing
        : phase === 'thinking'
          ? t.voice.thinking
          : phase === 'speaking'
            ? t.voice.speaking
            : t.voice.idle;

  const orbScale = 1 + level * 0.28;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
              {t.voice.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
              {t.voice.subtitle}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="rounded accent-teal-600"
            />
            <span>{t.voice.autoSpeak}</span>
          </label>
        </div>

        {/* Synchronized Voice Orb Stage */}
        <div className="rounded-3xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 sm:p-10 flex flex-col items-center gap-7 shadow-xs">
          <div className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center">
            <div
              className="alfinix-orbit-ring absolute inset-0 rounded-full opacity-65"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(13,148,136,0.5), rgba(2,132,199,0.45), rgba(245,158,11,0.42), rgba(20,184,166,0.45), rgba(13,148,136,0.5))',
                maskImage: 'radial-gradient(closest-side, transparent 74%, black 76%, black 98%, transparent 100%)',
                WebkitMaskImage:
                  'radial-gradient(closest-side, transparent 74%, black 76%, black 98%, transparent 100%)',
              }}
            />
            <div
              className="w-36 h-36 sm:w-44 sm:h-44 rounded-full transition-transform duration-75 flex items-center justify-center border border-slate-300/60 dark:border-white/15 shadow-lg"
              style={{
                transform: `scale(${orbScale})`,
                background:
                  phase === 'listening'
                    ? 'radial-gradient(circle at 35% 30%, #2DD4BF, #0D9488 55%, #0B2530 100%)'
                    : phase === 'speaking'
                      ? 'radial-gradient(circle at 35% 30%, #38BDF8, #0284C7 55%, #D97706 100%)'
                      : 'radial-gradient(circle at 35% 30%, #1E293B, #0F172A 68%, #080C12 100%)',
              }}
            >
              {phase === 'speaking' ? (
                <Volume2 className="w-10 h-10 text-white" />
              ) : phase === 'listening' ? (
                <Mic className="w-10 h-10 text-white" />
              ) : (
                <MicOff className="w-9 h-9 text-slate-300" />
              )}
            </div>
          </div>

          <div className="h-12 flex items-center justify-center gap-1.5 w-full max-w-md" aria-hidden="true">
            {bars.map((val, idx) => (
              <span
                key={idx}
                className="w-1.5 rounded-full transition-transform duration-75 origin-center"
                style={{
                  height: '44px',
                  transform: `scaleY(${Math.max(0.12, val)})`,
                  background:
                    idx % 3 === 0 ? '#14B8A6' : idx % 3 === 1 ? '#0284C7' : '#F59E0B',
                }}
              />
            ))}
          </div>

          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{phaseLabel}</p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {phase === 'listening' ? (
              <button
                type="button"
                onClick={stopRecordingAndSend}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>{t.voice.stopListening}</span>
              </button>
            ) : phase === 'speaking' ? (
              <button
                type="button"
                onClick={stopPlayback}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 font-semibold text-sm hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>{t.voice.stopAudio}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={phase === 'transcribing' || phase === 'thinking'}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-teal-600 via-sky-600 to-teal-600 text-white font-semibold text-sm hover:opacity-92 transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0 shadow-sm"
              >
                <Mic className="w-4 h-4" />
                <span>{t.voice.startListening}</span>
              </button>
            )}
          </div>

          <div className="w-full max-w-xl pt-4 border-t border-slate-100 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.voice.voiceLabel}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVoice(v.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    voice === v.id
                      ? 'bg-teal-600 text-white border-teal-600 dark:bg-teal-500/20 dark:border-teal-400/45 dark:text-teal-200'
                      : 'bg-slate-50 dark:bg-[#080C12] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="w-full max-w-xl rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {(liveUserText || liveAiText) &&
          (phase === 'thinking' || phase === 'speaking' || phase === 'transcribing') && (
            <div className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 space-y-3 shadow-xs">
              {liveUserText && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    {language === 'sw' ? 'Wewe' : 'You'}
                  </p>
                  <p className="text-sm text-slate-900 dark:text-white">{liveUserText}</p>
                </div>
              )}
              {liveAiText && (
                <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08]">
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-300 mb-1">
                    ALFINIX AI
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {liveAiText}
                  </p>
                </div>
              )}
            </div>
          )}

        {turns.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {language === 'sw' ? 'Mazungumzo ya Sauti' : 'Session Transcript'}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-white/[0.07] rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] shadow-xs">
              {turns.map((turn) => (
                <div key={turn.id} className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{language === 'sw' ? 'Swali lako' : 'Prompt'}</span>
                    <span className="font-mono tabular-nums">{turn.timestamp}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {turn.userText}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                    {turn.aiText}
                  </p>
                  <button
                    type="button"
                    onClick={() => void playSynthesizedReply(turn.aiText)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline pt-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{language === 'sw' ? 'Cheza tena' : 'Replay voice'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
