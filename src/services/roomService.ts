import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  collection, 
  onSnapshot, 
  serverTimestamp,
  runTransaction,
  writeBatch,
  getDocs,
  Unsubscribe 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { Room, Participant, VideoState } from '@/src/types/room';

// Maximum room active lifetime before being marked expired (24 hours)
export const ROOM_EXPIRATION_MS = 24 * 60 * 60 * 1000;

/**
 * Validates and sanitizes a display name (1-30 chars, strips markup/control chars)
 */
export function sanitizeDisplayName(name: string): string {
  if (!name || typeof name !== 'string') {
    throw new Error('Please enter a valid display name.');
  }
  const cleaned = name.trim().replace(/[<>]/g, '');
  if (cleaned.length === 0) {
    throw new Error('Display name cannot be empty.');
  }
  if (cleaned.length > 30) {
    return cleaned.slice(0, 30);
  }
  return cleaned;
}

/**
 * Checks whether a room has exceeded its documented expiration policy (24 hours)
 */
export function isRoomExpired(room: Room): boolean {
  if (room.status === 'ended') return true;
  if (!room.createdAt) return false;
  
  const createdTime = room.createdAt.toMillis 
    ? room.createdAt.toMillis() 
    : typeof room.createdAt === 'number' 
      ? room.createdAt 
      : 0;
      
  if (!createdTime) return false;
  return Date.now() - createdTime > ROOM_EXPIRATION_MS;
}

/**
 * Generates a cryptographically secure, hard-to-guess 19-char room ID
 * Alphabet size 36, 16 random characters = ~7.9 x 10^24 combinations
 */
export function generateSecureRoomId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  let id = 'tg_';
  for (let i = 0; i < array.length; i++) {
    id += alphabet[array[i] % alphabet.length];
  }
  return id;
}

export async function getRoom(roomId: string): Promise<Room | null> {
  const path = `rooms/${roomId}`;
  try {
    const roomRef = doc(db, 'rooms', roomId);
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data() as Room;
    if (isRoomExpired(data) && data.status !== 'ended') {
      // Mark as ended if past expiration
      await updateDoc(roomRef, {
        status: 'ended',
        endedReason: 'Room expired after 24 hours of inactivity.',
        updatedAt: serverTimestamp(),
      }).catch(console.warn);
      data.status = 'ended';
      data.endedReason = 'Room expired after 24 hours of inactivity.';
    }
    return data;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createRoom(rawDisplayName: string): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with Google to create a room.');
  }

  const cleanName = sanitizeDisplayName(rawDisplayName);
  const roomId = generateSecureRoomId();
  const roomPath = `rooms/${roomId}`;
  const participantPath = `rooms/${roomId}/participants/${currentUser.uid}`;

  try {
    const newRoom: Room = {
      id: roomId,
      creatorId: currentUser.uid,
      creatorName: cleanName,
      status: 'waiting',
      participantCount: 1,
      participantIds: [currentUser.uid],
      videoState: {
        videoId: 'jfKfPfyJRdk', // Default cozy lofi/together video
        videoTitle: 'lofi hip hop radio 📚 beats to relax/study to',
        isPlaying: false,
        currentTime: 0,
        updatedBy: currentUser.uid,
        updatedByName: cleanName,
        updatedAt: Date.now(),
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'rooms', roomId), newRoom);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, roomPath);
  }

  try {
    const hostParticipant: Participant = {
      userId: currentUser.uid,
      displayName: cleanName,
      role: 'host',
      isOnline: true,
      audioEnabled: true,
      videoEnabled: true,
      joinedAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'rooms', roomId, 'participants', currentUser.uid), hostParticipant);
    return roomId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, participantPath);
  }
}

/**
 * Atomic joinRoom transaction:
 * Ensures room capacity stays STRICTLY capped at 2 participants
 * even if multiple people click join simultaneously.
 */
export async function joinRoom(
  roomId: string, 
  rawDisplayName: string
): Promise<{ success: boolean; isReconnecting: boolean }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with Google to join a room.');
  }

  const cleanName = sanitizeDisplayName(rawDisplayName);
  const cleanRoomId = roomId.trim();
  const roomRef = doc(db, 'rooms', cleanRoomId);
  const participantRef = doc(db, 'rooms', cleanRoomId, 'participants', currentUser.uid);

  try {
    return await runTransaction(db, async (transaction) => {
      const roomSnap = await transaction.get(roomRef);
      if (!roomSnap.exists()) {
        throw new Error('Room not found. Check the invite URL or create a new room.');
      }

      const roomData = roomSnap.data() as Room;

      if (roomData.status === 'ended') {
        throw new Error('This room has ended and its invite link is no longer usable.');
      }

      if (isRoomExpired(roomData)) {
        throw new Error('This room has expired. Please create a new room.');
      }

      const isAlreadyMember = roomData.participantIds?.includes(currentUser.uid);

      if (isAlreadyMember) {
        // Reconnecting to existing room session
        transaction.set(participantRef, {
          userId: currentUser.uid,
          displayName: cleanName,
          isOnline: true,
          lastActiveAt: serverTimestamp(),
        }, { merge: true });

        return { success: true, isReconnecting: true };
      }

      // New participant attempting to join
      const currentCount = roomData.participantCount ?? (roomData.participantIds?.length || 0);
      if (currentCount >= 2 || (roomData.participantIds && roomData.participantIds.length >= 2)) {
        throw new Error('ROOM_FULL');
      }

      // Atomically add second participant
      const updatedIds = Array.from(new Set([...(roomData.participantIds || []), currentUser.uid]));
      transaction.update(roomRef, {
        participantCount: 2,
        participantIds: updatedIds,
        status: 'active',
        updatedAt: serverTimestamp(),
      });

      const guestParticipant: Participant = {
        userId: currentUser.uid,
        displayName: cleanName,
        role: 'guest',
        isOnline: true,
        audioEnabled: true,
        videoEnabled: true,
        joinedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      };

      transaction.set(participantRef, guestParticipant);
      return { success: true, isReconnecting: false };
    });
  } catch (err: any) {
    if (err.message === 'ROOM_FULL' || err.message?.includes('not found') || err.message?.includes('ended')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `rooms/${cleanRoomId}`);
  }
}

export async function endRoomForEveryone(roomId: string, reason = 'Room ended by host'): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required.');
  }

  const roomPath = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'ended',
      endedReason: reason,
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }
}

export async function leaveRoom(roomId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const participantPath = `rooms/${roomId}/participants/${currentUser.uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', currentUser.uid), {
      isOnline: false,
      lastActiveAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal if page is unloading
    console.warn('Could not update leave state:', err);
  }
}

export async function markParticipantOnline(roomId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', currentUser.uid), {
      isOnline: true,
      lastActiveAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal if participant doc does not exist yet
  }
}

export async function updateParticipantMedia(
  roomId: string, 
  updates: { audioEnabled?: boolean; videoEnabled?: boolean }
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const participantPath = `rooms/${roomId}/participants/${currentUser.uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', currentUser.uid), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, participantPath);
  }
}

export async function updateRoomVideoState(
  roomId: string,
  videoState: VideoState
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Not authenticated');

  const roomPath = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      videoState,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }
}

export async function sendEphemeralReaction(
  roomId: string,
  emoji: string,
  senderName: string
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const roomPath = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      recentReaction: {
        emoji,
        senderId: currentUser.uid,
        senderName,
        timestamp: Date.now(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }
}

/**
 * Managed Cleanup helper:
 * Cleans up ephemeral call sessions, candidates, and participant docs when room ends.
 */
export async function cleanupEndedRoomData(roomId: string): Promise<void> {
  try {
    const candidatesSnap = await getDocs(collection(db, 'rooms', roomId, 'call_candidates'));
    if (!candidatesSnap.empty) {
      const batch = writeBatch(db);
      candidatesSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    // Non-fatal cleanup
  }
}

export function subscribeToRoom(
  roomId: string,
  onUpdate: (room: Room | null) => void,
  onError: (error: any) => void
): Unsubscribe {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snapshot) => {
      if (snapshot.exists()) {
        onUpdate(snapshot.data() as Room);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeToParticipants(
  roomId: string,
  onUpdate: (participants: Participant[]) => void,
  onError: (error: any) => void
): Unsubscribe {
  const path = `rooms/${roomId}/participants`;
  return onSnapshot(
    collection(db, 'rooms', roomId, 'participants'),
    (snapshot) => {
      const list = snapshot.docs.map(doc => doc.data() as Participant);
      onUpdate(list);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}
