# Security Specification for Together Watch Rooms

## 1. Data Invariants
1. **No Room Enumeration**: A stranger cannot list (`list` query) all rooms in the database. `allow list: if false;` on `/rooms`.
2. **Room Participant Cap**: A room strictly holds at most 2 participants. Third users attempting to create a participant document are denied.
3. **Identity Verification**: A user can only write participant documents where `participantId == request.auth.uid`.
4. **Host Termination Privilege**: Only room participants (especially the host) can transition the room `status` to `ended`.
5. **Terminal State Immutability**: Once a room `status` is `ended`, it cannot be reactivated or mutated.
6. **Room Membership Gating**: Chat messages can only be read or written by authorized members of that specific room.
7. **Strict Field Types and Sizes**: Display names <= 50 characters, message text <= 500 characters, room IDs <= 64 chars matching safe regex.

## 2. The "Dirty Dozen" Threat Payloads
1. **Payload 1 (Room Enumeration Attack)**: `collection('rooms').get()` by an arbitrary signed-in user -> **DENIED**.
2. **Payload 2 (Ghost Field Injection)**: Room update injecting `{ "isAdmin": true, "vipAccess": true }` -> **DENIED** (strict key validation).
3. **Payload 3 (Oversized Room ID)**: Room document created with a 2KB junk character string -> **DENIED** (`isValidId` check).
4. **Payload 4 (Identity Spoofing in Participant)**: User A creates a participant document with `userId: "user_B"` -> **DENIED** (`participantId == request.auth.uid`).
5. **Payload 5 (Third Wheel Attack)**: A third participant attempts to join when `participantCount >= 2` -> **DENIED**.
6. **Payload 6 (Terminal Resurrection Attack)**: Attempting to update `status` from `'ended'` back to `'active'` -> **DENIED**.
7. **Payload 7 (Oversized Display Name)**: Participant document with `displayName` containing 5,000 characters -> **DENIED** (max 50 chars).
8. **Payload 8 (Stranger Chat Write)**: User C (not in room) attempts to write to `/rooms/{roomId}/messages/{msgId}` -> **DENIED**.
9. **Payload 9 (Fake Creator ID)**: Creating a room document where `creatorId` does not match `request.auth.uid` -> **DENIED**.
10. **Payload 10 (Direct Room Deletion by Stranger)**: User B attempts `deleteDoc(rooms/roomId)` created by User A -> **DENIED**.
11. **Payload 11 (Oversized Message Payload)**: Chat message text of 50,000 characters -> **DENIED** (max 500 chars).
12. **Payload 12 (Client-Forged Timestamp Manipulation)**: Modifying immutable fields like `createdAt` during room update -> **DENIED**.
