import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
  addDoc,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';

/**
 * WebRTC ICE Servers Configuration:
 * Public STUN servers from Google & Cloudflare provide NAT traversal for reflexive IP candidates.
 * Note: Symmetric NAT (e.g., certain mobile carrier networks or corporate firewalls) requires
 * a TURN relay server (RFC 5766). Users can provide custom TURN servers via
 * window.__TOGETHER_TURN_CONFIG__ or VITE_TURN_SERVERS.
 */
export function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  // Optional custom TURN credentials if provided in window or environment
  const customTurn = (window as any).__TOGETHER_TURN_CONFIG__;
  if (customTurn && Array.isArray(customTurn)) {
    servers.push(...customTurn);
  }

  return servers;
}

export interface CallSessionDoc {
  sessionId?: string;
  generation?: number;
  callerId?: string;
  calleeId?: string;
  offer?: { type: string; sdp: string } | null;
  answer?: { type: string; sdp: string } | null;
  status: 'idle' | 'calling' | 'connected' | 'ended';
  updatedAt?: any;
}

export interface IceCandidateDoc {
  id?: string;
  sessionId?: string;
  generation?: number;
  senderId: string;
  candidate: RTCIceCandidateInit;
  type: 'caller' | 'callee';
  createdAt?: any;
}

/**
 * Creates or updates the active call session in Firestore
 */
export async function updateCallSession(roomId: string, data: Partial<CallSessionDoc>): Promise<void> {
  const path = `rooms/${roomId}/call_session/active`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'call_session', 'active'), {
      status: 'calling', // Default status fallback to ensure Firestore security rule validity
      ...data,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Resets/clears the active call session in Firestore
 */
export async function endCallSession(roomId: string): Promise<void> {
  const path = `rooms/${roomId}/call_session/active`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'call_session', 'active'), {
      status: 'ended',
      offer: null,
      answer: null,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Sends an ICE candidate to Firestore
 */
export async function sendIceCandidate(
  roomId: string,
  candidateData: Omit<IceCandidateDoc, 'id' | 'createdAt'>
): Promise<void> {
  const path = `rooms/${roomId}/call_candidates`;
  try {
    await addDoc(collection(db, 'rooms', roomId, 'call_candidates'), {
      ...candidateData,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Clears old ICE candidates for clean call session restart
 */
export async function clearRoomIceCandidates(roomId: string): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'rooms', roomId, 'call_candidates'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    // Non-fatal
  }
}

/**
 * Subscribes to the active call session document
 */
export function subscribeToCallSession(
  roomId: string,
  onUpdate: (session: CallSessionDoc | null) => void,
  onError: (err: any) => void
): Unsubscribe {
  const path = `rooms/${roomId}/call_session/active`;
  return onSnapshot(
    doc(db, 'rooms', roomId, 'call_session', 'active'),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as CallSessionDoc);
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

/**
 * Subscribes to ICE candidates for the current active call session
 */
export function subscribeToIceCandidates(
  roomId: string,
  onCandidate: (candidate: IceCandidateDoc) => void,
  onError: (err: any) => void,
  minGeneration?: number
): Unsubscribe {
  const path = `rooms/${roomId}/call_candidates`;
  return onSnapshot(
    collection(db, 'rooms', roomId, 'call_candidates'),
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data() as IceCandidateDoc;
          if (!minGeneration || !data.generation || data.generation >= minGeneration) {
            onCandidate({ ...data, id: change.doc.id });
          }
        }
      });
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}
