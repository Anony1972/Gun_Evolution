# Security Specification — Gun Evolution Cross-Device Cloud Save

## 1. Data Invariants
1. **Owner-Only Profile & Save Isolation**: A player document at `/users/{userId}` can ONLY be read (`get`), created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`, or by a verified admin (`isAdmin()`).
2. **No Blanket Reads or Collection Scraping**: Unauthenticated users have zero read/write access. Authenticated non-admin users cannot `list` the `/users` collection or `get` another user's `/users/{otherUid}` document.
3. **Master Gate on Subcollections**: Access to `/users/{userId}/customGuns/{gunId}` requires verifying the parent `/users/{userId}` document exists and belongs to `request.auth.uid` via `get(...)`, plus matching `incoming().uid == userId` and `gunId == incoming().cid`.
4. **Path Variable & Payload Size Hardening**: Every document ID (`userId`, `gunId`) must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length `<= 128`). Every string and list has explicit `.size()` bounds.
5. **Immutable Identity & Temporal Integrity**: `uid` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema Enforcement (Anti-Shadow / Anti-Value-Poisoning)**: `create` checks `keys().hasAll(...) && keys().hasOnly(...)`; `update` checks `isValidEntity(incoming())`, immutable fields unchanged, and `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
7. **Verified Admin & Email Spoof Protection**: `isAdmin()` mandates `request.auth != null && request.auth.token.email_verified == true` alongside either the bootstrapped admin email (`2418a16@sc.gyo6.net`) or existence of `/admins/$(request.auth.uid)`. Client cannot write to `/admins`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Unauthenticated client attempts `get(/users/userA)`.
2. **Cross-User Profile Read (IDOR)**: Authenticated verified `userB` attempts `get(/users/userA)`.
3. **Users Collection List Scraping**: Authenticated verified `userB` attempts `list(/users)` to enumerate all accounts.
4. **Shadow / Ghost Field Injection on Create**: Verified `userA` creates `/users/userA` with valid fields plus `{ isAdmin: true }`.
5. **Identity Spoofing on Create**: Verified `userB` attempts to create `/users/userB` with `{ uid: "userA", ... }`.
6. **Self-Assigned Admin Escalation**: Verified `userA` attempts `set(/admins/userA, { uid: "userA", createdAt: request.time })`.
7. **Unverified Admin Email Spoof**: User with `email: "2418a16@sc.gyo6.net"` and `email_verified: false` attempts `get(/users/userA)`.
8. **Immutable Field Tampering (`uid` / `createdAt`)**: Verified `userA` updates `/users/userA` attempting to alter `uid` or `createdAt`.
9. **Client Timestamp Forgery**: Verified `userA` creates or updates `/users/userA` with a hardcoded past/future `updatedAt` instead of `serverTimestamp()`.
10. **Denial-of-Wallet String / Array Bomb**: Verified `userA` writes `/users/userA` with a 10KB `nick` or `ownSkins` array of 500 items or `friends` list containing non-string at index 0.
11. **Value Poisoning on Update (Invalid Coins / Stage Type)**: Verified `userA` updates `/users/userA` setting `coins: -500` or `coins: "infinite"` or `maxStg: 999`.
12. **Orphan / Cross-Owner Subcollection Write**: Verified `userB` attempts to create `/users/userA/customGuns/cg_1`, OR `userA` creates `/users/userA/customGuns/cg_1` with `cid` mismatch or without an existing parent `/users/userA`.
