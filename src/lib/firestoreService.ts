import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { fetchFounderAccessStatus } from './apiClient';
import { ADMIN_EMAIL } from './i18n';
import type {
  ChatMessage,
  ChatThread,
  DirectMessage,
  DirectThread,
  Language,
  MediaGenerationLog,
  PlanTier,
  PlatformSettings,
  SubscriptionOrder,
  ToolMode,
  UserProfile,
} from './types';

function clamp(str: string, max: number): string {
  return str.trim().slice(0, max);
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
  photoURL: string,
  preferredLanguage: Language
): Promise<UserProfile> {
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const safeName = clamp(displayName || email.split('@')[0] || 'ALFINIX Member', 80);
    const safePhoto = clamp(photoURL || '', 500);
    const newProfile: Record<string, unknown> = {
      uid,
      displayName: safeName,
      photoURL: safePhoto,
      preferredLanguage,
      plan: 'free',
      role: 'user',
      chatCount: 0,
      imageCredits: 10,
      videoCredits: 2,
      voiceTurns: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(ref, newProfile);

    if (email && email.length >= 3) {
      const contactRef = doc(db, 'users', uid, 'private', 'contact');
      batch.set(contactRef, {
        uid,
        email: clamp(email, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      uid,
      displayName: safeName,
      photoURL: safePhoto,
      preferredLanguage,
      plan: 'free',
      role: 'user',
      chatCount: 0,
      imageCredits: 10,
      videoCredits: 2,
      voiceTurns: 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function checkIsAdminUser(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (emailVerified && (email || '').trim().toLowerCase() === ADMIN_EMAIL.trim().toLowerCase()) {
    return true;
  }
  try {
    if ((await fetchFounderAccessStatus()).isFounder) return true;
  } catch {
    // Continue checking the existing Firestore admin allowlist if the API is unavailable.
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { displayName?: string; photoURL?: string; preferredLanguage?: Language }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = clamp(updates.displayName, 80) || 'Member';
    if (updates.photoURL !== undefined) payload.photoURL = clamp(updates.photoURL, 500);
    if (updates.preferredLanguage !== undefined) payload.preferredLanguage = updates.preferredLanguage;
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function incrementUserUsage(
  uid: string,
  field: 'chatCount' | 'voiceTurns'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      [field]: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal counter update; never disrupt user's active response
  }
}

export async function consumeMediaCredit(
  uid: string,
  field: 'imageCredits' | 'videoCredits'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      [field]: increment(-1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Handled gracefully if user is at 0 credits or guest
  }
}

// Chats
export async function listUserChats(uid: string): Promise<ChatThread[]> {
  const path = `users/${uid}/chats`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createChatThread(
  uid: string,
  title: string,
  language: Language,
  toolMode: ToolMode
): Promise<ChatThread> {
  const chatRef = doc(collection(db, 'users', uid, 'chats'));
  const path = `users/${uid}/chats/${chatRef.id}`;
  const safeTitle = clamp(title || 'New Conversation', 120);
  try {
    await setDoc(chatRef, {
      ownerId: uid,
      title: safeTitle,
      language,
      toolMode: clamp(toolMode, 40),
      messageCount: 0,
      lastMessagePreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: chatRef.id,
      ownerId: uid,
      title: safeTitle,
      language,
      toolMode,
      messageCount: 0,
      lastMessagePreview: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function renameChatThread(uid: string, chatId: string, newTitle: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      title: clamp(newTitle, 120) || 'Untitled Chat',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteChatThread(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'chats', chatId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats', chatId, 'messages'),
      where('ownerId', '==', uid),
      where('chatId', '==', chatId),
      orderBy('createdAt', 'asc'),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveChatMessage(
  uid: string,
  chatId: string,
  role: 'user' | 'assistant',
  content: string,
  model: string,
  attachmentNames: string[],
  updateThreadMeta?: { title?: string; messageCount: number }
): Promise<string> {
  const msgRef = doc(collection(db, 'users', uid, 'chats', chatId, 'messages'));
  const path = `users/${uid}/chats/${chatId}/messages/${msgRef.id}`;
  const safeContent = content.slice(0, 32000);
  const safeAttachments = attachmentNames.slice(0, 5).map((n) => clamp(n, 120));
  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      ownerId: uid,
      chatId,
      role,
      content: safeContent,
      model: clamp(model, 64),
      attachmentNames: safeAttachments,
      createdAt: serverTimestamp(),
    });
    if (updateThreadMeta) {
      const threadUpdate: Record<string, unknown> = {
        messageCount: Math.min(updateThreadMeta.messageCount, 50000),
        lastMessagePreview: clamp(safeContent.replace(/\s+/g, ' '), 240),
        updatedAt: serverTimestamp(),
      };
      if (updateThreadMeta.title) {
        threadUpdate.title = clamp(updateThreadMeta.title, 120);
      }
      batch.update(doc(db, 'users', uid, 'chats', chatId), threadUpdate);
    }
    await batch.commit();
    return msgRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// Media generation logs (metadata only, no base64 blobs)
export async function listMediaLogs(uid: string): Promise<MediaGenerationLog[]> {
  const path = `users/${uid}/generations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'generations'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaGenerationLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function logMediaGeneration(
  uid: string,
  payload: {
    mediaType: 'image' | 'video' | 'edit' | 'analysis';
    prompt: string;
    model: string;
    aspectRatio: string;
    resolution: string;
    status: 'completed' | 'failed' | 'unavailable';
    note: string;
  }
): Promise<string> {
  const genRef = doc(collection(db, 'users', uid, 'generations'));
  const path = `users/${uid}/generations/${genRef.id}`;
  try {
    await setDoc(genRef, {
      ownerId: uid,
      mediaType: payload.mediaType,
      prompt: clamp(payload.prompt, 2000) || 'Untitled prompt',
      model: clamp(payload.model, 64),
      aspectRatio: clamp(payload.aspectRatio, 16),
      resolution: clamp(payload.resolution, 16),
      status: payload.status,
      note: clamp(payload.note, 600),
      createdAt: serverTimestamp(),
    });
    return genRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMediaLog(uid: string, genId: string): Promise<void> {
  const path = `users/${uid}/generations/${genId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'generations', genId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Subscription orders (honest pending request flow)
export async function createSubscriptionOrder(
  uid: string,
  plan: 'pro' | 'premium',
  amountUsd: number,
  billingCycle: 'monthly' | 'annual'
): Promise<string> {
  const orderRef = doc(collection(db, 'subscriptionOrders'));
  const path = `subscriptionOrders/${orderRef.id}`;
  try {
    await setDoc(orderRef, {
      ownerId: uid,
      plan,
      amountUsd,
      billingCycle,
      status: 'pending_provider_setup',
      provider: 'unconfigured',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listUserOrders(uid: string): Promise<SubscriptionOrder[]> {
  const path = 'subscriptionOrders';
  try {
    const q = query(
      collection(db, 'subscriptionOrders'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionOrder, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// Platform settings
export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  freeImageCredits: 10,
  freeVideoCredits: 2,
  proPriceUsd: 19,
  premiumPriceUsd: 49,
  announcementEn: '',
  announcementSw: '',
  updatedBy: 'system',
};

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'config'));
    if (snap.exists()) {
      return snap.data() as PlatformSettings;
    }
    return DEFAULT_PLATFORM_SETTINGS;
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

// Admin operations
export async function adminListUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateUser(
  targetUid: string,
  updates: { plan?: PlanTier; imageCredits?: number; videoCredits?: number; role?: 'user' | 'admin' }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminListOrders(): Promise<SubscriptionOrder[]> {
  const path = 'subscriptionOrders';
  try {
    const q = query(collection(db, 'subscriptionOrders'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionOrder, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateOrderStatus(
  orderId: string,
  status: 'pending_provider_setup' | 'approved_manual' | 'cancelled'
): Promise<void> {
  const path = `subscriptionOrders/${orderId}`;
  try {
    await updateDoc(doc(db, 'subscriptionOrders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminSavePlatformSettings(
  adminUid: string,
  settings: Omit<PlatformSettings, 'updatedAt' | 'updatedBy'>
): Promise<void> {
  const path = 'platformSettings/config';
  try {
    await setDoc(doc(db, 'platformSettings', 'config'), {
      maintenanceMode: Boolean(settings.maintenanceMode),
      freeImageCredits: Math.max(0, Math.min(10000, Math.round(settings.freeImageCredits))),
      freeVideoCredits: Math.max(0, Math.min(1000, Math.round(settings.freeVideoCredits))),
      proPriceUsd: Math.max(0, Math.min(1000, Number(settings.proPriceUsd))),
      premiumPriceUsd: Math.max(0, Math.min(5000, Number(settings.premiumPriceUsd))),
      announcementEn: clamp(settings.announcementEn, 300),
      announcementSw: clamp(settings.announcementSw, 300),
      updatedBy: clamp(adminUid, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Real-time direct messaging (User <-> Founder/Admin)
export function subscribeDirectThread(
  userId: string,
  onData: (thread: DirectThread | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'directThreads', userId);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as DirectThread) : null);
    },
    (err) => {
      console.error('Direct thread listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeDirectMessages(
  userId: string,
  onData: (messages: DirectMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'directThreads', userId, 'messages'),
    where('userId', '==', userId),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DirectMessage, 'id'>),
        }))
      );
    },
    (err) => {
      console.error('Direct messages listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllDirectThreads(
  onData: (threads: DirectThread[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'directThreads'),
    orderBy('updatedAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as DirectThread));
    },
    (err) => {
      console.error('Admin direct threads listener error:', err);
      onError?.(err);
    }
  );
}

export async function sendDirectMessage(params: {
  threadUserId: string;
  threadDisplayName: string;
  threadPhotoURL: string;
  senderUid: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
}): Promise<string> {
  const cleanText = clamp(params.text, 4000);
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }

  const threadRef = doc(db, 'directThreads', params.threadUserId);
  const msgRef = doc(collection(db, 'directThreads', params.threadUserId, 'messages'));
  const path = `directThreads/${params.threadUserId}/messages/${msgRef.id}`;
  const preview = clamp(cleanText.replace(/\s+/g, ' '), 240);
  const safeDisplayName = clamp(params.threadDisplayName || 'ALFINIX Member', 80);
  const safePhoto = clamp(params.threadPhotoURL || '', 500);
  const safeSenderName = clamp(params.senderName || (params.senderRole === 'admin' ? 'ALFINIX Team' : safeDisplayName), 80);

  try {
    const existingSnap = await getDoc(threadRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      batch.set(threadRef, {
        userId: params.threadUserId,
        displayName: safeDisplayName,
        photoURL: safePhoto,
        lastMessagePreview: preview,
        lastSenderRole: params.senderRole,
        status: 'open',
        unreadForAdmin: params.senderRole === 'user' ? 1 : 0,
        unreadForUser: params.senderRole === 'admin' ? 1 : 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.senderRole === 'user') {
      batch.update(threadRef, {
        displayName: safeDisplayName,
        photoURL: safePhoto,
        lastMessagePreview: preview,
        lastSenderRole: 'user',
        status: 'open',
        unreadForAdmin: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        lastMessagePreview: preview,
        lastSenderRole: 'admin',
        status: 'open',
        unreadForUser: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      userId: params.threadUserId,
      senderUid: params.senderUid,
      senderRole: params.senderRole,
      senderName: safeSenderName,
      text: cleanText,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return msgRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function markDirectThreadRead(
  threadUserId: string,
  readerRole: 'user' | 'admin'
): Promise<void> {
  const field = readerRole === 'user' ? 'unreadForUser' : 'unreadForAdmin';
  try {
    await updateDoc(doc(db, 'directThreads', threadUserId), {
      [field]: 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal read receipt update
  }
}

export async function setDirectThreadStatus(
  threadUserId: string,
  status: 'open' | 'resolved'
): Promise<void> {
  const path = `directThreads/${threadUserId}`;
  try {
    await updateDoc(doc(db, 'directThreads', threadUserId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
