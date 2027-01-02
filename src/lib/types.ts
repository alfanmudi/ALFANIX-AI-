export type Language = 'en' | 'sw';

export type ThemeMode = 'dark' | 'light';

export type AppView =
  | 'chat'
  | 'voice'
  | 'images'
  | 'video'
  | 'social'
  | 'tools'
  | 'plans'
  | 'settings'
  | 'profile'
  | 'messages'
  | 'about'
  | 'admin';

export type ToolMode =
  | 'general'
  | 'writing'
  | 'coding'
  | 'translation'
  | 'mathematics'
  | 'education'
  | 'business'
  | 'research'
  | 'document'
  | 'summarization'
  | 'social';

export type PlanTier = 'free' | 'pro' | 'premium';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  preferredLanguage: Language;
  plan: PlanTier;
  role: 'user' | 'admin';
  chatCount: number;
  imageCredits: number;
  videoCredits: number;
  voiceTurns: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatThread {
  id: string;
  ownerId: string;
  title: string;
  language: Language;
  toolMode: ToolMode;
  messageCount: number;
  lastMessagePreview: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  data: string; // base64 data URL kept strictly in-memory for API call, never saved to Firestore
  sizeLabel: string;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  chatId: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  attachmentNames: string[];
  createdAt?: unknown;
  pending?: boolean;
  error?: string;
}

export interface MediaGenerationLog {
  id: string;
  ownerId: string;
  mediaType: 'image' | 'video' | 'edit' | 'analysis';
  prompt: string;
  model: string;
  aspectRatio: string;
  resolution: string;
  status: 'completed' | 'failed' | 'unavailable';
  note: string;
  localPreviewUrl?: string; // transient browser-only media preview
  createdAt?: unknown;
}

export interface SubscriptionOrder {
  id: string;
  ownerId: string;
  plan: 'pro' | 'premium';
  amountUsd: number;
  billingCycle: 'monthly' | 'annual';
  status: 'pending_provider_setup' | 'approved_manual' | 'cancelled';
  provider: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformSettings {
  maintenanceMode: boolean;
  freeImageCredits: number;
  freeVideoCredits: number;
  proPriceUsd: number;
  premiumPriceUsd: number;
  announcementEn: string;
  announcementSw: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface HealthStatus {
  ok: boolean;
  platform: string;
  founder: string;
  keyConfigured: boolean;
  paymentsConfigured: boolean;
  models: {
    chat: string;
    voiceTranscribe: string;
    voiceSpeak: string;
    imageAnalysis: string;
    imageGenerate: string;
    videoGenerate: string;
  };
  notes: {
    imageGenerateRequiresPaidKey: boolean;
    videoGenerateRequiresPaidKey: boolean;
    paymentsNotice: string;
  };
}

export interface DirectThread {
  userId: string;
  displayName: string;
  photoURL: string;
  lastMessagePreview: string;
  lastSenderRole: 'user' | 'admin';
  status: 'open' | 'resolved';
  unreadForAdmin: number;
  unreadForUser: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  userId: string;
  senderUid: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  createdAt?: unknown;
}
