# Together — Real-Time Synchronized Watch Room for Two

**Together** is a mobile-first, private web application designed for two people to watch YouTube videos simultaneously while seeing and hearing each other via peer-to-peer WebRTC video/audio and communicating in ephemeral real-time chat.

---

## 1. Architecture Overview

Together is built with **React 19**, **TypeScript**, **Tailwind CSS**, **Vite**, and **Google Firebase**:

- **Room Membership & State Synchronization (`Firestore`)**:
  - Each room document (`/rooms/{roomId}`) holds synchronized playback state, participant count, participant IDs, status, and ephemeral reactions.
  - Room joins are executed through an **atomic Firestore Transaction** (`runTransaction`) ensuring room capacity strictly caps at exactly 2 participants, even when visitors attempt to join simultaneously.
  - Ephemeral reactions (❤️, 😂, 😮) trigger instant animation overlays and are not saved into permanent chat history.

- **Synchronized YouTube Playback (`YouTube IFrame Player API`)**:
  - Embedded player runs client-side via the official YouTube IFrame API. No proxying, downloading, or re-streaming of media.
  - Anti-loop synchronization: changes received from the remote participant are applied with a suppression flag (`isApplyingRemoteUpdateRef`) to prevent reciprocal broadcast echoes.
  - Drift tolerance: micro-drifts under 2.0 seconds are intentionally ignored to prevent jarring micro-seeking; larger drifts (> 2.0s) gently seek to sync.
  - URL parser accepts standard `watch`, `shorts`, `youtu.be`, and embed URLs with strict ID validation.
  - Volume is strictly local to each device.

- **Two-Person Video & Audio Calling (`WebRTC`)**:
  - Explicit user consent: Camera and microphone are only accessed after clicking "Join Call".
  - Signaling via Firestore subcollections (`call_session` and `call_candidates`).
  - STUN servers configured via Google (`stun.l.google.com:19302`) and Cloudflare (`stun.cloudflare.com:3478`).
  - Proper hardware cleanup: all media tracks are stopped upon call leave, room termination, or tab unload.
  - Headphone advice banner appears automatically during video playback to prevent speaker echo into the microphone.

- **Ephemeral Chat & Rejoin Privacy (`Firestore Subcollection`)**:
  - In-memory session timestamps ensure that closing a tab and rejoining starts a fresh session. Messages sent prior to rejoining are excluded from the returning participant's view.
  - Immediate cleanup: when a room is ended, all messages in Firestore are batch-deleted.
  - Defense-in-depth TTL: a defensive 15-minute pruning window purges stale messages.
  - Zero browser logging of message contents.

---

## 2. Managed Services

1. **Google Cloud Firestore**: Provides low-latency real-time listeners (`onSnapshot`), ACID transactions (`runTransaction`), and server timestamps.
2. **Firebase Authentication**: Anonymous and Google authentication providers to secure participant identities and enforce security rules.
3. **Public STUN Infrastructure**: Google & Cloudflare STUN servers for NAT traversal in WebRTC.
4. **YouTube IFrame API**: Official embed player API directly hosted and served by YouTube.

No custom backend server needs to be operated or maintained.

---

## 3. Security Rules & Data Access

The application is protected by hardened rules in `firestore.rules`:
- **No Room Enumeration**: `allow list: if false;` on `/rooms`. Strangers cannot scan or crawl room IDs.
- **Participant-Only Access**: Only authenticated participants in `participantIds` can read messages, update playback state, send reactions, or access WebRTC signaling.
- **Strict Capacity Cap**: Joining requires `existing().participantCount == 1`, preventing a 3rd user from modifying the room document.
- **No Revision of Ended Rooms**: Once `status == 'ended'`, rooms cannot be revived or modified.

---

## 4. Cost Considerations

- **Firestore**: Free tier includes 50,000 reads, 20,000 writes, and 20,000 deletes daily. Because WebRTC audio/video streams peer-to-peer (P2P) and YouTube streams directly from Google's CDN, database usage is minimal (only playback control events and lightweight signaling).
- **WebRTC (STUN)**: Public STUN servers are 100% free of charge.
- **YouTube API**: Free under standard YouTube embed terms.

---

## 5. Data Retention Policy

- **Chat Messages**: Stored ephemerally during an active room session. Pruned defensively if older than 15 minutes, and deleted immediately when the room is ended.
- **WebRTC Signaling**: ICE candidates and session offers/answers are purged upon call leave or room end.
- **Rooms**: Expire automatically after 24 hours or when explicitly terminated with "End Room for Everyone".

---

## 6. Technical Limitations & Environment Notes

- **Symmetric NATs / Strict Enterprise Firewalls**: WebRTC uses STUN for peer-to-peer connectivity. In strict corporate or university networks with symmetric NATs on both sides, a TURN relay server (e.g., Twilio Network Traversal or Cloudflare Calls) may be required for video calling.
- **YouTube Embedding Restrictions**: Some music labels and content owners restrict playback of specific videos inside third-party embedded players (Error 150/101). Together detects this immediately and displays an informative banner requesting a different video.
