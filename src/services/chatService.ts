import { 
  collection, 
  doc, 
  setDoc, 
  getDocs,
  writeBatch,
  onSnapshot, 
  serverTimestamp, 
  query, 
  orderBy, 
  limit, 
  Unsubscribe 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { ChatMessage } from '@/src/types/room';

// Documented retention window for ephemeral room messages (15 minutes)
export const MESSAGE_RETENTION_WINDOW_MS = 15 * 60 * 1000;

// Maximum allowed message length
export const MAX_MESSAGE_LENGTH = 500;

// In-memory deduplication tracker
let lastSentText = '';
let lastSentTimestamp = 0;

export function generateMessageId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = 'msg_';
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  for (let i = 0; i < array.length; i++) {
    id += chars[array[i] % chars.length];
  }
  return id;
}

/**
 * Sends a chat message with validation, length limits, deduplication,
 * and zero logging of chat content to browser logs.
 */
export async function sendChatMessage(
  roomId: string,
  text: string,
  senderName: string,
  sessionId?: string
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be in the room to send a message.');
  }

  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }

  if (cleanText.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Message exceeds maximum limit of ${MAX_MESSAGE_LENGTH} characters.`);
  }

  // Prevent accidental double-tap duplicate sends within 800ms
  const now = Date.now();
  if (cleanText === lastSentText && now - lastSentTimestamp < 800) {
    return;
  }
  lastSentText = cleanText;
  lastSentTimestamp = now;

  const msgId = generateMessageId();
  const path = `rooms/${roomId}/messages/${msgId}`;

  try {
    const newMsg: ChatMessage = {
      id: msgId,
      roomId,
      senderId: currentUser.uid,
      senderName: senderName.trim(),
      text: cleanText,
      sessionId: sessionId || 'default',
      createdTimestamp: now,
      createdAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'rooms', roomId, 'messages', msgId), newMsg);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Subscribes to real-time messages for the CURRENT active session only.
 * Messages created before sessionJoinTimestamp are strictly excluded,
 * ensuring rejoin privacy (closing the tab and returning starts a fresh session).
 */
export function subscribeToSessionMessages(
  roomId: string,
  sessionJoinTimestamp: number,
  onMessages: (messages: ChatMessage[]) => void,
  onError: (err: any) => void
): Unsubscribe {
  const path = `rooms/${roomId}/messages`;
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    orderBy('createdTimestamp', 'asc'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      // Epistemic Privacy Filter:
      // Only include messages sent DURING this participant's current active session.
      // 1000ms buffer accounts for minor device clock divergence on initial join.
      const threshold = sessionJoinTimestamp - 1000;
      const sessionMessages: ChatMessage[] = [];

      snapshot.docs.forEach((d) => {
        const data = d.data() as ChatMessage;
        const msgTime = data.createdTimestamp || (data.createdAt?.toMillis ? data.createdAt.toMillis() : 0);
        if (msgTime >= threshold) {
          sessionMessages.push(data);
        }
      });

      onMessages(sessionMessages);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

/**
 * Immediately deletes all stored chat messages for an ended room.
 * This ensures data is truly erased from Firestore, not just hidden in the UI.
 */
export async function deleteAllRoomMessages(roomId: string): Promise<void> {
  const path = `rooms/${roomId}/messages`;
  try {
    const snap = await getDocs(collection(db, 'rooms', roomId, 'messages'));
    if (snap.empty) return;

    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
  } catch (err) {
    // Non-fatal if already cleared or room ended
    console.warn('Could not complete immediate message deletion:', err);
  }
}

/**
 * Managed cleanup mechanism: Prunes messages older than the retention window (15 mins).
 * Runs defensively when joining or exiting to clean up leftover ephemeral data.
 */
export async function purgeExpiredRoomMessages(
  roomId: string,
  retentionWindowMs = MESSAGE_RETENTION_WINDOW_MS
): Promise<void> {
  const cutoff = Date.now() - retentionWindowMs;
  try {
    const snap = await getDocs(collection(db, 'rooms', roomId, 'messages'));
    if (snap.empty) return;

    const batch = writeBatch(db);
    let toDeleteCount = 0;

    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() as ChatMessage;
      const time = data.createdTimestamp || (data.createdAt?.toMillis ? data.createdAt.toMillis() : 0);
      if (time && time < cutoff) {
        batch.delete(docSnap.ref);
        toDeleteCount++;
      }
    });

    if (toDeleteCount > 0) {
      await batch.commit();
    }
  } catch (err) {
    // Non-fatal background cleanup
  }
}
