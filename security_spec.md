# Buna Bolt Firestore Security Specification

## 1. Data Invariants
1. `users/{userId}` documents contain private player progression (`totalSini`, `totalRekebots`, `bestScore`, `missionStats`, `unlockedRunners`). Only the authenticated, email-verified owner (`request.auth.uid == userId`) can `get` or `write` their profile. Blanket `list` on `/users` is denied.
2. `leaderboard/{entryId}` documents contain zero PII (`email`, `phone`, `address` are forbidden) and are keyed strictly by the owner's `userId` (`entryId == request.auth.uid`). Public/authenticated `get` and `list` are allowed for global competitive rankings, while `create` and `update` require strict owner identity, server timestamps (`request.time`), immutable `userId` and `createdAt`, and exact mathematical parity with Buna Bolt's scoring formula: `score == (distance * multiplier) + (sini * powerups)`.
3. All document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `size() <= 128`).
4. All strings enforce explicit `.size()` bounds; all arrays enforce explicit `.size()` caps and first-element type validation.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated profile write**: Unauth user writes `/users/userA` -> `PERMISSION_DENIED`.
2. **Cross-user profile read/write**: `userB` reads or updates `/users/userA` -> `PERMISSION_DENIED`.
3. **Blanket user list scrape**: `userA` queries `collection(db, 'users')` -> `PERMISSION_DENIED`.
4. **Shadow field injection on profile**: `userA` writes `/users/userA` with extra `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Unverified email write**: Unverified token (`email_verified: false`) writes `/users/userA` -> `PERMISSION_DENIED`.
6. **Client timestamp forgery**: `userA` sets `createdAt` or `updatedAt` to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
7. **Immutable field tampering**: `userA` updates `/users/userA` changing `uid` or `createdAt` -> `PERMISSION_DENIED`.
8. **Score formula tampering on leaderboard**: `userA` submits `score: 999999` with `distance: 10, multiplier: 1, sini: 5, powerups: 0` -> `PERMISSION_DENIED`.
9. **Leaderboard identity spoofing**: `userB` writes `/leaderboard/userA` or sets `userId: 'userA'` -> `PERMISSION_DENIED`.
10. **Leaderboard score downgrade**: `userA` tries to overwrite higher `existing().score` with a lower `incoming().score` -> `PERMISSION_DENIED`.
11. **Oversized string / Denial-of-Wallet**: `userA` sends a 5KB `runnerName` or 50-element `unlockedRunners` array -> `PERMISSION_DENIED`.
12. **Ghost field on leaderboard**: `userA` includes `email: 'leak@example.com'` on `/leaderboard/userA` -> `PERMISSION_DENIED`.
