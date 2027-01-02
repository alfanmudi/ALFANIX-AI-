import { auth } from './firebase';
import type { ChatAttachment, HealthStatus, Language, ToolMode } from './types';

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Proceed unauthenticated when guest
  }
  return headers;
}

export interface ApiErrorPayload {
  status: number;
  code: string;
  message: string;
  actionHint?: string;
}

export async function fetchHealth(): Promise<HealthStatus | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}

export async function streamChatCompletion(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: Language;
  toolMode: ToolMode;
  attachments?: ChatAttachment[];
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
  onError: (err: ApiErrorPayload) => void;
  onDone: (model: string) => void;
}): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      language: params.language,
      toolMode: params.toolMode,
      attachments: (params.attachments || []).map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        data: a.data,
      })),
    }),
  });

  if (!res.ok || !res.body) {
    let errJson: Partial<ApiErrorPayload> & { error?: string } = {};
    try {
      errJson = await res.json();
    } catch {
      // Fallback
    }
    params.onError({
      status: res.status,
      code: errJson.code || 'REQUEST_FAILED',
      message: errJson.message || errJson.error || `Request failed with HTTP ${res.status}`,
      actionHint: errJson.actionHint,
    });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const rawJson = line.slice(5).trim();
      if (!rawJson) continue;
      try {
        const evt = JSON.parse(rawJson) as {
          type: 'delta' | 'done' | 'error';
          text?: string;
          model?: string;
          status?: number;
          code?: string;
          message?: string;
          actionHint?: string;
        };
        if (evt.type === 'delta' && evt.text) {
          params.onDelta(evt.text);
        } else if (evt.type === 'error') {
          params.onError({
            status: evt.status || 500,
            code: evt.code || 'STREAM_ERROR',
            message: evt.message || 'Streaming error occurred.',
            actionHint: evt.actionHint,
          });
          return;
        } else if (evt.type === 'done') {
          params.onDone(evt.model || 'ALFINIX Core');
          return;
        }
      } catch {
        // Ignore malformed SSE chunk
      }
    }
  }

  params.onDone('ALFINIX Core');
}

export async function transcribeAudio(
  audioData: string,
  mimeType: string,
  language: Language
): Promise<{ text: string; model: string }> {
  const headers = await authHeaders();
  const res = await fetch('/api/voice/transcribe', {
    method: 'POST',
    headers,
    body: JSON.stringify({ audioData, mimeType, language }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || json.error || 'Transcription failed.');
  }
  return json as { text: string; model: string };
}

export async function synthesizeSpeech(
  text: string,
  language: Language,
  voice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'
): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const headers = await authHeaders();
  const res = await fetch('/api/voice/speak', {
    method: 'POST',
    headers,
    body: JSON.stringify({ text, language, voice }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || json.error || 'Speech synthesis failed.');
  }
  return json as { audioBase64: string; mimeType: string; model: string };
}

export async function analyzeImageApi(
  imageData: string,
  mimeType: string,
  prompt: string,
  language: Language
): Promise<{ analysis: string; model: string }> {
  const headers = await authHeaders();
  const res = await fetch('/api/images/analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify({ imageData, mimeType, prompt, language }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || json.error || 'Image analysis failed.');
  }
  return json as { analysis: string; model: string };
}

export async function generateImageApi(
  prompt: string,
  aspectRatio: '1:1' | '4:3' | '3:4' | '16:9' | '9:16'
): Promise<{ imageUrl: string; mimeType: string; model: string }> {
  const headers = await authHeaders();
  const res = await fetch('/api/images/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ prompt, aspectRatio }),
  });
  const json = await res.json();
  if (!res.ok) {
    const err = new Error(json.message || json.error || 'Image generation failed.') as Error & {
      code?: string;
      actionHint?: string;
      status?: number;
    };
    err.code = json.code;
    err.actionHint = json.actionHint;
    err.status = res.status;
    throw err;
  }
  return json as { imageUrl: string; mimeType: string; model: string };
}

export async function editImageApi(
  imageData: string,
  mimeType: string,
  prompt: string
): Promise<{ imageUrl: string; mimeType: string; model: string }> {
  const headers = await authHeaders();
  const res = await fetch('/api/images/edit', {
    method: 'POST',
    headers,
    body: JSON.stringify({ imageData, mimeType, prompt }),
  });
  const json = await res.json();
  if (!res.ok) {
    const err = new Error(json.message || json.error || 'Image editing failed.') as Error & {
      code?: string;
      actionHint?: string;
      status?: number;
    };
    err.code = json.code;
    err.actionHint = json.actionHint;
    err.status = res.status;
    throw err;
  }
  return json as { imageUrl: string; mimeType: string; model: string };
}

export async function generateVideoApi(payload: {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration: '5s' | '8s' | '10s';
  resolution: '360p' | '720p';
  imageData?: string;
  imageMimeType?: string;
}): Promise<{ videoUrl: string; mimeType: string; model: string }> {
  const headers = await authHeaders();
  const res = await fetch('/api/video/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) {
    const err = new Error(json.message || json.error || 'Video generation failed.') as Error & {
      code?: string;
      actionHint?: string;
      status?: number;
    };
    err.code = json.code;
    err.actionHint = json.actionHint;
    err.status = res.status;
    throw err;
  }
  return json as { videoUrl: string; mimeType: string; model: string };
}

export interface AdminAuthStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'none';
  unlocked: boolean;
  expiresAt?: number;
}

export async function fetchFounderAccessStatus(): Promise<{ isFounder: boolean }> {
  const headers = await authHeaders();
  const res = await fetch('/api/admin/access-status', { headers });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || 'Unable to verify founder access.');
  }
  return json as { isFounder: boolean };
}

export async function fetchAdminAuthStatus(founderSessionToken?: string): Promise<AdminAuthStatus> {
  const headers = await authHeaders();
  if (founderSessionToken) headers['x-founder-session'] = founderSessionToken;
  const res = await fetch('/api/admin/auth-status', { headers });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || 'Unable to verify founder authentication status.');
  }
  return json as AdminAuthStatus;
}

export async function bootstrapFounderSecret(secret: string): Promise<{
  unlocked: boolean;
  sessionToken: string;
  expiresAt: number;
  source: 'claimed';
}> {
  const headers = await authHeaders();
  const res = await fetch('/api/admin/bootstrap-secret', {
    method: 'POST',
    headers,
    body: JSON.stringify({ secret }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || 'Unable to configure founder authentication secret.');
  }
  return json;
}

export async function verifyFounderSecret(secret: string): Promise<{
  unlocked: boolean;
  sessionToken: string;
  expiresAt: number;
}> {
  const headers = await authHeaders();
  const res = await fetch('/api/admin/verify-secret', {
    method: 'POST',
    headers,
    body: JSON.stringify({ secret }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || 'Invalid founder authentication secret.');
  }
  return json;
}

export async function lockFounderSession(founderSessionToken?: string): Promise<void> {
  const headers = await authHeaders();
  if (founderSessionToken) headers['x-founder-session'] = founderSessionToken;
  await fetch('/api/admin/lock', { method: 'POST', headers });
}

export async function fetchAdminOverview(founderSessionToken: string): Promise<{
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
}> {
  const headers = await authHeaders();
  headers['x-founder-session'] = founderSessionToken;
  const res = await fetch('/api/admin/overview', { headers });
  const json = await res.json();
  if (!res.ok) {
    const err = new Error(json.error || 'Unable to load admin overview.') as Error & { code?: string };
    err.code = json.code;
    throw err;
  }
  return json;
}

export type SocialPlatformName = 'Instagram' | 'TikTok' | 'Facebook' | 'LinkedIn';

export interface SocialPlatformInput {
  platform: SocialPlatformName;
  hasData: boolean;
  likes?: number | null;
  commentsCount?: number | null;
}

export interface SocialSuggestedReply {
  excerpt: string;
  category: 'skeptic' | 'buyer' | 'student' | 'funny' | 'feedback';
  reply: string;
}

export interface SocialAnalyzeResult {
  summary: string;
  totalLikes: number | null;
  totalCommentsReported: number | null;
  commentsAnalyzedCount: number;
  missingPlatforms: string[];
  sentiment: {
    positive: number;
    neutral: number;
    skeptical: number;
    funny: number;
  };
  topPraise: string[];
  topImprovement: {
    title: string;
    explanation: string;
  };
  keyLesson: string;
  audienceFollowUp: string;
  suggestedReplies: SocialSuggestedReply[];
  model: string;
}

export async function analyzeSocialFeedbackApi(payload: {
  postTitle?: string;
  platforms: SocialPlatformInput[];
  rawComments: string;
  screenshotData?: string;
  screenshotMimeType?: string;
  language: Language;
}): Promise<SocialAnalyzeResult> {
  const headers = await authHeaders();
  const res = await fetch('/api/social/analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || json.error || 'Social feedback analysis failed.');
  }
  return json as SocialAnalyzeResult;
}

