import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { incrementUserUsage } from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { Language } from '../lib/types';
import { AlfanixLogo } from './AlfanixLogo';

export interface LiveVoiceTranscriptTurn {
  id: string;
  userText: string;
  aiText: string;
  timestamp: string;
}

type VoiceChoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
type LivePhase =
  | 'connecting'
  | 'permission'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

const VOICES: Array<{ id: VoiceChoice; label: string }> = [
  { id: 'Kore', label: 'Kore' },
  { id: 'Puck', label: 'Puck' },
  { id: 'Charon', label: 'Charon' },
  { id: 'Fenrir', label: 'Fenrir' },
  { id: 'Zephyr', label: 'Zephyr' },
];

const BAR_COUNT = 36;
const TARGET_INPUT_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

interface DetectedVoiceStyle {
  label: string;
  region: string;
}

function detectVoiceStyleCommand(text: string): DetectedVoiceStyle | null {
  const lower = text.toLowerCase();
  const hasIntent =
    /ongea|badilisha|lafudhi|rudi kawaida|speak|switch|accent|style|mtindo|lahaja/.test(lower);
  if (!hasIntent) return null;

  if (lower.includes('kariakoo')) {
    return { label: 'Kariakoo (TZ)', region: 'Dar es Salaam' };
  }
  if (lower.includes('mtaani') || lower.includes('kimtaani') || lower.includes('slang')) {
    return { label: 'Mtaani / Slang', region: 'Kiswahili (TZ)' };
  }
  if (lower.includes('mtanzania') || lower.includes('tanzania') || lower.includes('bongo')) {
    return { label: 'Kiswahili (TZ)', region: 'Tanzania' };
  }
  if (lower.includes('mkenya') || lower.includes('kenya') || lower.includes('sheng')) {
    return { label: 'Kiswahili (KE)', region: 'Kenya' };
  }
  if (lower.includes('kistaarabu') || lower.includes('rasmi') || lower.includes('formal')) {
    return { label: 'Rasmi / Formal', region: 'Standard' };
  }
  if (lower.includes('kiingereza') || lower.includes('english')) {
    return { label: 'English Mode', region: 'Bilingual' };
  }
  if (lower.includes('rudi kawaida') || lower.includes('kawaida') || lower.includes('default')) {
    return { label: 'Default Style', region: 'ALFINIX Core' };
  }
  return null;
}

function downsampleToPcm16Base64(input: Float32Array, inputRate: number): string {
  const ratio = inputRate / TARGET_INPUT_RATE;
  const outputLen = Math.max(1, Math.floor(input.length / ratio));
  const buffer = new ArrayBuffer(outputLen * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < outputLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeBase64Pcm24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(byteLen / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, byteLen);
  const out = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

interface LiveVoiceOverlayProps {
  open: boolean;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  userId: string | null;
  onClose: () => void;
  onSyncTranscript?: (turns: LiveVoiceTranscriptTurn[]) => void;
}

export function LiveVoiceOverlay({
  open,
  language,
  onLanguageChange,
  userId,
  onClose,
  onSyncTranscript,
}: LiveVoiceOverlayProps) {
  const t = getText(language);

  const [phase, setPhase] = useState<LivePhase>('connecting');
  const [voice, setVoice] = useState<VoiceChoice>('Kore');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [turns, setTurns] = useState<LiveVoiceTranscriptTurn[]>([]);
  const [liveUserLine, setLiveUserLine] = useState('');
  const [liveAiLine, setLiveAiLine] = useState('');
  const [reconnectTick, setReconnectTick] = useState(0);
  const [profileUpdate, setProfileUpdate] = useState<{
    label: string;
    region: string;
    progress: number;
    activated: boolean;
  } | null>(null);
  const profileTimerRef = useRef<number | null>(null);
  const profileFadeRef = useRef<number | null>(null);
  const lastDetectedStyleRef = useRef<string>('');

  const triggerPassiveProfileBanner = useCallback((style: DetectedVoiceStyle) => {
    if (profileTimerRef.current !== null) window.clearInterval(profileTimerRef.current);
    if (profileFadeRef.current !== null) window.clearTimeout(profileFadeRef.current);
    setProfileUpdate({ label: style.label, region: style.region, progress: 12, activated: false });
    let pct = 12;
    profileTimerRef.current = window.setInterval(() => {
      pct = Math.min(100, pct + 22);
      if (pct >= 100) {
        if (profileTimerRef.current !== null) window.clearInterval(profileTimerRef.current);
        profileTimerRef.current = null;
        setProfileUpdate({ label: style.label, region: style.region, progress: 100, activated: true });
        profileFadeRef.current = window.setTimeout(() => {
          setProfileUpdate(null);
        }, 3200);
      } else {
        setProfileUpdate({ label: style.label, region: style.region, progress: pct, activated: false });
      }
    }, 160);
  }, []);

  useEffect(() => {
    return () => {
      if (profileTimerRef.current !== null) window.clearInterval(profileTimerRef.current);
      if (profileFadeRef.current !== null) window.clearTimeout(profileFadeRef.current);
    };
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionReadyRef = useRef(false);
  const closingRef = useRef(false);
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const phaseRef = useRef<LivePhase>('connecting');
  const languageRef = useRef<Language>(language);
  const userIdRef = useRef<string | null>(userId);

  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);

  const outputCtxRef = useRef<AudioContext | null>(null);
  const speakerGainRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);

  const userDraftRef = useRef('');
  const aiDraftRef = useRef('');
  const turnsRef = useRef<LiveVoiceTranscriptTurn[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const rafRef = useRef<number | null>(null);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const glowRingRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const smoothEnergyRef = useRef(0);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerGainRef.current && outputCtxRef.current) {
      speakerGainRef.current.gain.setTargetAtTime(
        speakerMuted ? 0 : 1,
        outputCtxRef.current.currentTime,
        0.02
      );
    }
  }, [speakerMuted]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, liveUserLine, liveAiLine]);

  const stopQueuedOutput = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const commitTurnIfReady = useCallback(() => {
    const userText = userDraftRef.current.trim();
    const aiText = aiDraftRef.current.trim();
    if (userText || aiText) {
      const turn: LiveVoiceTranscriptTurn = {
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userText: userText || (languageRef.current === 'sw' ? '(Ujumbe wa sauti)' : '(Voice message)'),
        aiText: aiText || '',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      turnsRef.current = [...turnsRef.current, turn];
      setTurns(turnsRef.current);
      if (userIdRef.current && aiText) {
        void incrementUserUsage(userIdRef.current, 'voiceTurns');
      }
    }
    userDraftRef.current = '';
    aiDraftRef.current = '';
    setLiveUserLine('');
    setLiveAiLine('');
  }, []);

  const teardownSession = useCallback(() => {
    closingRef.current = true;
    sessionReadyRef.current = false;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    stopQueuedOutput();

    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }

    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      silentGainRef.current = null;
    }

    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;

    inputAnalyserRef.current = null;
    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      void inputCtxRef.current.close().catch(() => {});
    }
    inputCtxRef.current = null;

    outputAnalyserRef.current = null;
    speakerGainRef.current = null;
    if (outputCtxRef.current && outputCtxRef.current.state !== 'closed') {
      void outputCtxRef.current.close().catch(() => {});
    }
    outputCtxRef.current = null;

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'end' }));
        } catch {
          // Ignore
        }
      }
      try {
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.close();
      } catch {
        // Ignore
      }
    }
  }, [stopQueuedOutput]);

  const scheduleAiPcmChunk = useCallback((base64Pcm: string) => {
    const ctx = outputCtxRef.current;
    const gain = speakerGainRef.current;
    if (!ctx || !gain || ctx.state === 'closed') return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const floatData = decodeBase64Pcm24kToFloat32(base64Pcm);
    if (floatData.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, floatData.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.copyToChannel(floatData, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gain);

    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    if (phaseRef.current !== 'speaking') {
      setPhase('speaking');
    }

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && !closingRef.current && sessionReadyRef.current) {
        setPhase((prev) => (prev === 'speaking' ? 'listening' : prev));
      }
    };

    try {
      source.start(startAt);
    } catch {
      activeSourcesRef.current.delete(source);
    }
  }, []);

  const handleInterrupt = useCallback(() => {
    stopQueuedOutput();
    if (aiDraftRef.current.trim() || userDraftRef.current.trim()) {
      commitTurnIfReady();
    }
    if (sessionReadyRef.current && !closingRef.current) {
      setPhase('listening');
    }
  }, [commitTurnIfReady, stopQueuedOutput]);

  const handleEndConversation = useCallback(() => {
    if (userDraftRef.current.trim() || aiDraftRef.current.trim()) {
      commitTurnIfReady();
    }
    const collected = [...turnsRef.current];
    teardownSession();
    if (collected.length > 0 && onSyncTranscript) {
      onSyncTranscript(collected);
    }
    turnsRef.current = [];
    setTurns([]);
    onClose();
  }, [commitTurnIfReady, onClose, onSyncTranscript, teardownSession]);

  // Real-time 60fps audio-reactive orb & waveform animation loop (direct DOM updates, zero re-render lag)
  const startVisualizerLoop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const freqBuf = new Uint8Array(64);
    let tick = 0;

    const frame = () => {
      if (closingRef.current) return;
      tick += 0.045;

      const currentPhase = phaseRef.current;
      const isSpeaking = currentPhase === 'speaking' && activeSourcesRef.current.size > 0;
      const activeAnalyser = isSpeaking
        ? outputAnalyserRef.current
        : currentPhase === 'listening' && !micMutedRef.current
          ? inputAnalyserRef.current
          : null;

      let energy = 0;
      if (activeAnalyser) {
        const len = Math.min(freqBuf.length, activeAnalyser.frequencyBinCount);
        const sub = len === freqBuf.length ? freqBuf : freqBuf.subarray(0, len);
        activeAnalyser.getByteFrequencyData(sub);
        let sum = 0;
        for (let i = 0; i < len; i++) sum += sub[i];
        energy = Math.min(1, sum / (len * 135));
      } else if (currentPhase === 'thinking') {
        energy = 0.24 + Math.sin(tick * 2.1) * 0.1;
      } else if (currentPhase === 'connecting') {
        energy = 0.14 + Math.sin(tick * 1.4) * 0.06;
      } else {
        energy = 0.06 + Math.sin(tick * 0.9) * 0.03;
      }

      smoothEnergyRef.current += (energy - smoothEnergyRef.current) * 0.22;
      const e = smoothEnergyRef.current;

      if (orbRef.current) {
        const scale = 1 + e * 0.26;
        orbRef.current.style.transform = `scale(${scale.toFixed(3)})`;
      }
      if (glowRingRef.current) {
        const ringScale = 1 + e * 0.34;
        glowRingRef.current.style.transform = `scale(${ringScale.toFixed(3)})`;
        glowRingRef.current.style.opacity = `${Math.min(0.95, 0.32 + e * 0.68).toFixed(2)}`;
      }

      const mid = (BAR_COUNT - 1) / 2;
      for (let i = 0; i < BAR_COUNT; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const dist = Math.abs(i - mid) / mid;
        const centerWeight = Math.max(0.18, 1 - dist * 0.78);

        let barVal = 0.12;
        if (activeAnalyser) {
          const binIdx = Math.min(
            Math.floor(dist * (Math.min(48, activeAnalyser.frequencyBinCount) - 1)),
            activeAnalyser.frequencyBinCount - 1
          );
          const raw = (freqBuf[binIdx] || 0) / 210;
          barVal = Math.max(0.12, Math.min(1, raw * centerWeight + e * 0.24));
        } else if (currentPhase === 'thinking') {
          barVal = 0.2 + Math.abs(Math.sin(tick * 2.4 + i * 0.35)) * 0.38 * centerWeight;
        } else if (currentPhase === 'connecting') {
          barVal = 0.14 + Math.abs(Math.sin(tick * 1.5 + i * 0.25)) * 0.2 * centerWeight;
        } else {
          barVal = 0.1 + Math.abs(Math.sin(tick * 0.8 + i * 0.22)) * 0.08 * centerWeight;
        }

        el.style.transform = `scaleY(${barVal.toFixed(3)})`;
        el.style.opacity = `${(0.45 + barVal * 0.55).toFixed(2)}`;
      }

      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
  }, []);

  // Main session lifecycle: auto-connect on open, voice switch, language switch, or retry
  useEffect(() => {
    if (!open) {
      teardownSession();
      return;
    }

    closingRef.current = false;
    sessionReadyRef.current = false;
    setErrorMessage('');
    setPhase('connecting');
    userDraftRef.current = '';
    aiDraftRef.current = '';
    setLiveUserLine('');
    setLiveAiLine('');

    let cancelled = false;

    const startLiveSession = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage(
          languageRef.current === 'sw'
            ? 'Kivinjari hiki hakiruhusu kipaza sauti cha moja kwa moja.'
            : 'Real-time microphone access is not supported in this browser.'
        );
        setPhase('permission');
        return;
      }

      // 1. Request microphone permission cleanly
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch {
        if (!cancelled) {
          setErrorMessage(t.voice.micDenied);
          setPhase('permission');
        }
        return;
      }

      if (cancelled || closingRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      streamRef.current = stream;

      // 2. Build dedicated output AudioContext (24kHz PCM) with speaker mute gain + analyser
      const outCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      outputCtxRef.current = outCtx;
      if (outCtx.state === 'suspended') {
        void outCtx.resume().catch(() => {});
      }
      const speakerGain = outCtx.createGain();
      speakerGain.gain.value = speakerMutedRef.current ? 0 : 1;
      const outAnalyser = outCtx.createAnalyser();
      outAnalyser.fftSize = 128;
      outAnalyser.smoothingTimeConstant = 0.72;
      speakerGain.connect(outAnalyser);
      outAnalyser.connect(outCtx.destination);
      speakerGainRef.current = speakerGain;
      outputAnalyserRef.current = outAnalyser;

      // 3. Build dedicated input AudioContext capturing mic -> 16kHz PCM frames
      const inCtx = new AudioContext();
      inputCtxRef.current = inCtx;
      if (inCtx.state === 'suspended') {
        void inCtx.resume().catch(() => {});
      }
      const micSource = inCtx.createMediaStreamSource(stream);
      const inAnalyser = inCtx.createAnalyser();
      inAnalyser.fftSize = 128;
      inAnalyser.smoothingTimeConstant = 0.75;
      micSource.connect(inAnalyser);
      inputAnalyserRef.current = inAnalyser;

      const processor = inCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = inCtx.createGain();
      silentGain.gain.value = 0; // Prevents local mic self-echo
      micSource.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inCtx.destination);
      processorRef.current = processor;
      silentGainRef.current = silentGain;

      startVisualizerLoop();

      // 4. Fetch current auth token (if signed in) and open same-origin WebSocket bridge
      let idToken = '';
      try {
        idToken = (await auth.currentUser?.getIdToken()) || '';
      } catch {
        idToken = '';
      }
      if (cancelled || closingRef.current) return;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/api/live-voice?lang=${encodeURIComponent(language)}&voice=${encodeURIComponent(voice)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled || closingRef.current) return;
        try {
          ws.send(JSON.stringify({ type: 'auth', token: idToken }));
        } catch {
          // Ignore send errors on closing socket
        }
      };

      processor.onaudioprocess = (ev) => {
        if (
          closingRef.current ||
          !sessionReadyRef.current ||
          micMutedRef.current ||
          ws.readyState !== WebSocket.OPEN
        ) {
          return;
        }
        const channelData = ev.inputBuffer.getChannelData(0);
        const pcmBase64 = downsampleToPcm16Base64(channelData, inCtx.sampleRate);
        try {
          ws.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
        } catch {
          // Ignore send errors on closing socket
        }
      };

      ws.onmessage = (ev) => {
        if (cancelled || closingRef.current) return;
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            sessionReadyRef.current = true;
            setPhase('listening');
            setErrorMessage('');
          } else if (msg.type === 'audio' && msg.data) {
            scheduleAiPcmChunk(msg.data);
          } else if (msg.type === 'interimInputTranscript' && msg.text) {
            setLiveUserLine(msg.text);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            userDraftRef.current = userDraftRef.current
              ? `${userDraftRef.current} ${msg.text}`.trim()
              : msg.text.trim();
            setLiveUserLine(userDraftRef.current);
            const detected = detectVoiceStyleCommand(userDraftRef.current);
            if (detected && detected.label !== lastDetectedStyleRef.current) {
              lastDetectedStyleRef.current = detected.label;
              triggerPassiveProfileBanner(detected);
            }
            if (activeSourcesRef.current.size === 0) {
              setPhase('thinking');
            }
          } else if (msg.type === 'outputTranscript' && msg.text) {
            aiDraftRef.current = aiDraftRef.current
              ? `${aiDraftRef.current} ${msg.text}`.trim()
              : msg.text.trim();
            setLiveAiLine(aiDraftRef.current);
          } else if (msg.type === 'interrupted') {
            stopQueuedOutput();
            if (userDraftRef.current.trim() || aiDraftRef.current.trim()) {
              commitTurnIfReady();
            }
            setPhase('listening');
          } else if (msg.type === 'turnComplete') {
            lastDetectedStyleRef.current = '';
            if (userDraftRef.current.trim() || aiDraftRef.current.trim()) {
              commitTurnIfReady();
            }
            if (activeSourcesRef.current.size === 0 && sessionReadyRef.current) {
              setPhase('listening');
            }
          } else if (msg.type === 'error') {
            sessionReadyRef.current = false;
            stopQueuedOutput();
            setErrorMessage(
              msg.message ||
                (languageRef.current === 'sw'
                  ? 'Hitilafu ya muunganisho wa sauti. Tafadhali jaribu tena.'
                  : 'Unable to keep the live voice connection open. Please reconnect.')
            );
            setPhase('error');
          } else if (msg.type === 'closed') {
            if (sessionReadyRef.current && !closingRef.current) {
              sessionReadyRef.current = false;
              setPhase('error');
              setErrorMessage(
                languageRef.current === 'sw'
                  ? 'Mazungumzo yamekatika. Bonyeza kuunganisha tena.'
                  : 'Live voice session ended. Tap reconnect to continue.'
              );
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (cancelled || closingRef.current) return;
        sessionReadyRef.current = false;
        stopQueuedOutput();
        setErrorMessage(
          languageRef.current === 'sw'
            ? 'Imeshindikana kuunganisha huduma ya sauti ya moja kwa moja.'
            : 'Could not connect to the live voice server. Please check your connection and retry.'
        );
        setPhase('error');
      };

      ws.onclose = () => {
        if (cancelled || closingRef.current) return;
        if (phaseRef.current !== 'error' && phaseRef.current !== 'permission') {
          sessionReadyRef.current = false;
          setPhase('error');
          setErrorMessage(
            languageRef.current === 'sw'
              ? 'Muunganisho wa sauti umefungwa.'
              : 'Live voice connection closed.'
          );
        }
      };
    };

    void startLiveSession();

    return () => {
      cancelled = true;
      teardownSession();
    };
  }, [
    commitTurnIfReady,
    language,
    open,
    reconnectTick,
    scheduleAiPcmChunk,
    startVisualizerLoop,
    stopQueuedOutput,
    t.voice.micDenied,
    teardownSession,
    voice,
  ]);

  if (!open) return null;

  const isListening = phase === 'listening' && !micMuted;
  const isThinking = phase === 'thinking';
  const isSpeaking = phase === 'speaking';

  const statusLabel =
    phase === 'connecting'
      ? t.liveVoice.connecting
      : phase === 'permission'
        ? t.liveVoice.micPermissionTitle
        : phase === 'error'
          ? t.liveVoice.error
          : micMuted && phase === 'listening'
            ? t.liveVoice.micMuted
            : isSpeaking
              ? t.liveVoice.speaking
              : isThinking
                ? t.liveVoice.thinking
                : t.liveVoice.listening;

  const statusColorClass =
    phase === 'error' || phase === 'permission'
      ? 'text-rose-300'
      : micMuted && phase === 'listening'
        ? 'text-amber-300'
        : isSpeaking
          ? 'text-[#3987FF]'
          : isThinking
            ? 'text-[#925CFF]'
            : 'text-[#20D6C2]';

  const orbGradient =
    phase === 'error' || phase === 'permission'
      ? 'radial-gradient(circle at 32% 28%, #FDA4AF 0%, #FB7185 38%, #4C1D95 85%)'
      : isSpeaking
        ? 'radial-gradient(circle at 32% 28%, #A5F3FC 0%, #3987FF 36%, #925CFF 76%, #1E1B4B 100%)'
        : isThinking
          ? 'radial-gradient(circle at 34% 28%, #DDD6FE 0%, #925CFF 42%, #3987FF 84%, #151B2B 100%)'
          : 'radial-gradient(circle at 34% 28%, #99F6E4 0%, #20D6C2 34%, #3987FF 72%, #1D1B4B 100%)';

  const orbShadow =
    isSpeaking
      ? '0 0 85px rgba(57,135,255,0.62), 0 0 140px rgba(146,92,255,0.42), inset 0 0 36px rgba(255,255,255,0.28)'
      : isThinking
        ? '0 0 75px rgba(146,92,255,0.58), 0 0 120px rgba(57,135,255,0.34), inset 0 0 28px rgba(255,255,255,0.24)'
        : isListening
          ? '0 0 70px rgba(32,214,194,0.46), 0 0 120px rgba(57,135,255,0.32), inset 0 0 28px rgba(255,255,255,0.22)'
          : '0 0 42px rgba(57,135,255,0.25), inset 0 0 18px rgba(255,255,255,0.14)';

  const ambientBackdrop =
    isSpeaking
      ? 'radial-gradient(circle at 50% 38%, rgba(57,135,255,0.28), rgba(146,92,255,0.22) 38%, transparent 72%)'
      : isThinking
        ? 'radial-gradient(circle at 50% 38%, rgba(146,92,255,0.28), rgba(57,135,255,0.16) 42%, transparent 72%)'
        : 'radial-gradient(circle at 50% 38%, rgba(32,214,194,0.2), rgba(57,135,255,0.16) 40%, transparent 72%)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.liveVoice.title}
      className="fixed inset-0 z-50 flex flex-col bg-[#101522] text-[#F5F7FF] overflow-hidden select-none"
    >
      {/* Ambient Midnight Navy Gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{ background: ambientBackdrop }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full blur-[120px] opacity-35"
        style={{
          background: 'linear-gradient(120deg, #3987FF, #925CFF, #20D6C2)',
        }}
      />

      {/* Top Minimal Header */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-8 h-16 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <AlfanixLogo size={30} />
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base font-semibold tracking-tight leading-none text-[#F5F7FF] truncate">
              {t.liveVoice.title}
            </p>
            <p className="text-[11px] text-[#A6AEC0] mt-0.5 hidden sm:block truncate">
              {t.liveVoice.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-full bg-[#151B2B]/90 border border-[#8BA8E0]/[0.16] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-2.5 py-1 rounded-full transition-colors ${
                language === 'en'
                  ? 'bg-[#3987FF] text-white'
                  : 'text-[#A6AEC0] hover:text-[#F5F7FF]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('sw')}
              className={`px-2.5 py-1 rounded-full transition-colors ${
                language === 'sw'
                  ? 'bg-[#3987FF] text-white'
                  : 'text-[#A6AEC0] hover:text-[#F5F7FF]'
              }`}
            >
              SW
            </button>
          </div>

          <button
            type="button"
            onClick={handleEndConversation}
            aria-label={t.liveVoice.endConversation}
            className="w-9 h-9 rounded-full bg-[#151B2B]/90 border border-[#8BA8E0]/[0.16] flex items-center justify-center text-[#A6AEC0] hover:text-[#F5F7FF] hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Stage: Glowing Orb + Rings + Live Waveform + Phase */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 min-h-0 gap-4 sm:gap-5">
        {/* Orb Assembly */}
        <div className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center shrink-0">
          {/* Expanding pulse rings */}
          {(isListening || isSpeaking || isThinking) && (
            <>
              <div
                className="alfinix-wave-ring absolute inset-0 rounded-full border"
                style={{
                  borderColor: isSpeaking
                    ? 'rgba(57,135,255,0.45)'
                    : isThinking
                      ? 'rgba(146,92,255,0.45)'
                      : 'rgba(32,214,194,0.42)',
                }}
              />
              <div
                className="alfinix-wave-ring absolute inset-5 rounded-full border"
                style={{
                  animationDelay: '0.85s',
                  borderColor: isSpeaking
                    ? 'rgba(146,92,255,0.42)'
                    : isThinking
                      ? 'rgba(57,135,255,0.38)'
                      : 'rgba(57,135,255,0.34)',
                }}
              />
            </>
          )}

          {/* Orbiting glowing ring */}
          <div
            ref={glowRingRef}
            className="alfinix-orbit-ring absolute inset-2 rounded-full transition-opacity duration-300"
            style={{
              background:
                'conic-gradient(from 0deg, rgba(57,135,255,0.75), rgba(146,92,255,0.75), rgba(32,214,194,0.75), rgba(57,135,255,0.75))',
              WebkitMask:
                'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px))',
              mask:
                'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px))',
            }}
          />

          {/* Main Reactive ALFINIX AI Orb */}
          <div
            ref={orbRef}
            className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-full flex items-center justify-center transition-[background,box-shadow] duration-500 will-change-transform"
            style={{
              background: orbGradient,
              boxShadow: orbShadow,
            }}
          >
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#101522]/35 backdrop-blur-sm border border-white/25 flex items-center justify-center">
              <AlfanixLogo size={38} />
            </div>
          </div>
        </div>

        {/* Status Indicator Text */}
        <div className="flex flex-col items-center gap-1.5 text-center shrink-0">
          <div className={`inline-flex items-center gap-2 text-xs sm:text-sm font-semibold tracking-[0.18em] uppercase ${statusColorClass}`}>
            <span
              className={`w-2 h-2 rounded-full ${
                phase === 'error' || phase === 'permission'
                  ? 'bg-rose-400'
                  : micMuted && phase === 'listening'
                    ? 'bg-amber-400'
                    : isSpeaking
                      ? 'bg-[#3987FF] animate-pulse'
                      : isThinking
                        ? 'bg-[#925CFF] animate-pulse'
                        : 'bg-[#20D6C2] animate-pulse'
              }`}
            />
            <span>{statusLabel}</span>
          </div>

          {isSpeaking && (
            <button
              type="button"
              onClick={handleInterrupt}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-[#8BA8E0]/20 text-xs font-medium text-[#F5F7FF] transition-colors"
            >
              <Square className="w-3 h-3 fill-current text-[#20D6C2]" />
              <span>{t.liveVoice.interrupt}</span>
            </button>
          )}
        </div>

        {/* Real-Time Audio-Reactive Waveform */}
        <div
          aria-hidden="true"
          className="h-12 sm:h-14 w-full max-w-md flex items-center justify-center gap-[3px] sm:gap-1 px-4 shrink-0"
        >
          {Array.from({ length: BAR_COUNT }).map((_, i) => (
            <div
              key={i}
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              className="w-[3px] sm:w-[4px] h-10 sm:h-12 rounded-full origin-center will-change-transform"
              style={{
                transform: 'scaleY(0.14)',
                background:
                  'linear-gradient(180deg, #20D6C2 0%, #3987FF 52%, #925CFF 100%)',
              }}
            />
          ))}
        </div>

        {/* Passive Voice Profile Update Feedback Banner (voice-command triggered only — NO buttons) */}
        {profileUpdate && (
          <div
            aria-live="polite"
            className="w-full max-w-sm rounded-2xl bg-[#151B2B]/92 backdrop-blur-xl border border-[#20D6C2]/40 px-4 py-3 shadow-[0_10px_32px_rgba(32,214,194,0.18)] space-y-2 shrink-0"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#A6AEC0]">
                  {language === 'sw' ? 'Mfumo wa Sauti Unasasishwa' : 'Voice Profile Update'}
                </p>
                <p className="font-semibold text-[#F5F7FF] truncate">
                  {profileUpdate.label} · {profileUpdate.region}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#20D6C2] tabular-nums shrink-0">
                {profileUpdate.activated
                  ? language === 'sw'
                    ? 'IMEWASHWA'
                    : 'ACTIVATED'
                  : `${profileUpdate.progress}%`}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${profileUpdate.progress}%`,
                  background: 'linear-gradient(90deg, #3987FF, #925CFF, #20D6C2)',
                }}
              />
            </div>
          </div>
        )}

        {/* Permission / Error Action Card OR Synchronized Live Transcript */}
        {phase === 'permission' || phase === 'error' ? (
          <div className="w-full max-w-md rounded-2xl bg-[#151B2B]/90 backdrop-blur-xl border border-rose-400/30 p-5 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-full bg-rose-500/15 flex items-center justify-center">
              <AlertCircle className="w-5 h-5 text-rose-300" />
            </div>
            <p className="text-sm font-semibold text-[#F5F7FF]">
              {phase === 'permission' ? t.liveVoice.micPermissionTitle : t.liveVoice.error}
            </p>
            <p className="text-xs text-[#A6AEC0] leading-relaxed">
              {errorMessage || t.liveVoice.micPermissionBody}
            </p>
            <button
              type="button"
              onClick={() => setReconnectTick((n) => n + 1)}
              className="alfinix-send-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {phase === 'permission' ? t.liveVoice.allowMicRetry : t.liveVoice.tryAgain}
              </span>
            </button>
          </div>
        ) : (
          <div className="w-full max-w-2xl flex-1 max-h-[210px] min-h-[96px] overflow-y-auto rounded-2xl bg-[#151B2B]/70 backdrop-blur-md border border-[#8BA8E0]/[0.14] px-4 py-3 sm:px-5 sm:py-4 space-y-3 select-text">
            {turns.length === 0 && !liveUserLine && !liveAiLine ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-1.5 py-4">
                <p className="text-sm text-[#E2E8F0]">{t.liveVoice.transcriptEmpty}</p>
                <p className="text-[11px] text-[#A6AEC0]">{t.liveVoice.bargeInHint}</p>
              </div>
            ) : (
              <>
                {turns.map((turn) => (
                  <div key={turn.id} className="space-y-1.5 text-sm leading-relaxed">
                    <p className="text-[#20D6C2]">
                      <span className="font-semibold text-[11px] uppercase tracking-wider opacity-85 mr-2">
                        {t.liveVoice.you}
                      </span>
                      <span className="text-[#E2E8F0]">{turn.userText}</span>
                    </p>
                    {turn.aiText && (
                      <p className="text-[#3987FF]">
                        <span className="font-semibold text-[11px] uppercase tracking-wider opacity-85 mr-2">
                          {t.liveVoice.ai}
                        </span>
                        <span className="text-[#F5F7FF]">{turn.aiText}</span>
                      </p>
                    )}
                  </div>
                ))}

                {(liveUserLine || liveAiLine) && (
                  <div className="space-y-1.5 text-sm leading-relaxed pt-1 border-t border-[#8BA8E0]/[0.1]">
                    {liveUserLine && (
                      <p>
                        <span className="font-semibold text-[11px] uppercase tracking-wider text-[#20D6C2] mr-2">
                          {t.liveVoice.you}
                        </span>
                        <span className="text-[#E2E8F0]/95">{liveUserLine}</span>
                      </p>
                    )}
                    {liveAiLine && (
                      <p>
                        <span className="font-semibold text-[11px] uppercase tracking-wider text-[#925CFF] mr-2">
                          {t.liveVoice.ai}
                        </span>
                        <span className="text-[#F5F7FF]">{liveAiLine}</span>
                      </p>
                    )}
                  </div>
                )}
                <div ref={transcriptEndRef} />
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Dock Controls */}
      <footer className="relative z-10 shrink-0 px-4 sm:px-8 pt-3 pb-6 sm:pb-7 flex flex-col items-center gap-4">
        {/* Compact Voice Selector */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {VOICES.map((v) => {
            const selected = voice === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setVoice(v.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                  selected
                    ? 'bg-gradient-to-r from-[#3987FF]/25 to-[#925CFF]/25 border-[#3987FF]/55 text-[#F5F7FF]'
                    : 'bg-[#151B2B]/75 border-[#8BA8E0]/[0.14] text-[#A6AEC0] hover:text-[#F5F7FF] hover:border-[#8BA8E0]/30'
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>

        {/* Main Action Row: Mic Mute | End Conversation | Speaker Mute */}
        <div className="flex items-center justify-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => setMicMuted((prev) => !prev)}
            title={micMuted ? t.liveVoice.unmuteMic : t.liveVoice.muteMic}
            aria-label={micMuted ? t.liveVoice.unmuteMic : t.liveVoice.muteMic}
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all ${
              micMuted
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-[#151B2B]/90 border-[#8BA8E0]/[0.2] text-[#F5F7FF] hover:bg-white/[0.1]'
            }`}
          >
            {micMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>

          <button
            type="button"
            onClick={handleEndConversation}
            className="h-14 px-6 sm:px-7 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center gap-2.5 shadow-[0_8px_30px_rgba(225,29,72,0.4)] transition-all"
          >
            <PhoneOff className="w-5 h-5" />
            <span>{t.liveVoice.endConversation}</span>
          </button>

          <button
            type="button"
            onClick={() => setSpeakerMuted((prev) => !prev)}
            title={speakerMuted ? t.liveVoice.unmuteSpeaker : t.liveVoice.muteSpeaker}
            aria-label={speakerMuted ? t.liveVoice.unmuteSpeaker : t.liveVoice.muteSpeaker}
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all ${
              speakerMuted
                ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                : 'bg-[#151B2B]/90 border-[#8BA8E0]/[0.2] text-[#F5F7FF] hover:bg-white/[0.1]'
            }`}
          >
            {speakerMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
          </button>
        </div>
      </footer>
    </div>
  );
}
