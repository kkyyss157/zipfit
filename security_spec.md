# ZIPFIT Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: `/users/{userId}` stores email and financial/commute settings. No user may read, list, create, update, or delete another user's `/users/{userId}` document or any document in `/users/{userId}/savedComplexes/{complexDocId}`.
2. **Verified Email Gate**: Every Firestore write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Master Gate**: Every read/write on `/users/{userId}/savedComplexes/{complexDocId}` verifies parent `/users/{userId}` exists (`exists(...)`) and `userId == request.auth.uid`.
4. **Strict Schema & No Shadow Fields**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)`; every `update` runs `isValidUserAccount` / `isValidSavedComplex` and restricts mutated keys via `affectedKeys().hasOnly(...)`.
5. **Immutable Identity & Server Timestamps**: `uid` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on both create and update.
6. **Path ID & Size Hardening**: Document IDs (`userId`, `complexDocId`) must satisfy `^[a-zA-Z0-9_\-]+$` and `<= 128` chars. All string fields enforce explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read of User Profile**: `GET /users/userA` with `auth = null`.
2. **Cross-User PII Read**: `GET /users/userA` authenticated as `userB` (verified).
3. **Unverified Email Spoofing Create**: `CREATE /users/userA` where `auth.uid == "userA"` but `auth.token.email_verified == false`.
4. **Identity Spoofing on Create**: `CREATE /users/userA` as `userA` with payload `uid: "userB"`.
5. **Shadow Field Injection (Privilege Escalation)**: `CREATE /users/userA` with extra field `isAdmin: true` or `role: "admin"`.
6. **Fake Client Timestamp on Create**: `CREATE /users/userA` with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`.
7. **Immutable Field Tampering on Update**: `UPDATE /users/userA` attempting to change `createdAt` or `uid`.
8. **Invalid Enum / Value Poisoning on Update**: `UPDATE /users/userA` setting `dealMode: "hacked"` or `displayName` of 500 characters.
9. **Path ID Poisoning**: `CREATE /users/userA/savedComplexes/bad$id..with..spaces` or a 200-char ID.
10. **Orphaned Subcollection Write (Master Gate Bypass)**: `CREATE /users/userA/savedComplexes/cx_1` when `/users/userA` does not exist.
11. **Oversized Memo Payload (Denial of Wallet)**: `CREATE /users/userA/savedComplexes/cx_1` with `checklist.memo` of 5,000 characters (exceeds 1,000 limit).
12. **Cross-User Subcollection List/Delete**: `LIST /users/userA/savedComplexes` or `DELETE /users/userA/savedComplexes/cx_1` authenticated as `userB`.
