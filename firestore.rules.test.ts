/**
 * Security Rules Specification & Verification Suite for ZIPFIT Firestore Rules.
 * Covers all 12 "Dirty Dozen" adversarial payloads defined in security_spec.md.
 *
 * Run against the Firebase Emulator Suite when @firebase/rules-unit-testing is installed:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actorUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read of User Profile',
    operation: 'get',
    path: '/users/userA',
    actorUid: null,
    emailVerified: false,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isSignedIn() && isOwner(userId)',
  },
  {
    id: 2,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/userA',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId)',
  },
  {
    id: 3,
    name: 'Unverified Email Write Attempt',
    operation: 'create',
    path: '/users/userA',
    actorUid: 'userA',
    emailVerified: false,
    payload: {uid: 'userA', email: 'spoof@example.com'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser()',
  },
  {
    id: 4,
    name: 'Identity Spoofing on User Create',
    operation: 'create',
    path: '/users/userA',
    actorUid: 'userA',
    emailVerified: true,
    payload: {uid: 'userB', email: 'a@example.com'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserAccount: data.uid == request.auth.uid',
  },
  {
    id: 5,
    name: 'Shadow Field Injection (isAdmin / role)',
    operation: 'create',
    path: '/users/userA',
    actorUid: 'userA',
    emailVerified: true,
    payload: {uid: 'userA', isAdmin: true, role: 'admin'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly([...])',
  },
  {
    id: 6,
    name: 'Forged Client Timestamp on Create',
    operation: 'create',
    path: '/users/userA',
    actorUid: 'userA',
    emailVerified: true,
    payload: {uid: 'userA', createdAt: '2020-01-01T00:00:00Z'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 7,
    name: 'Immutable Field Mutation on Update',
    operation: 'update',
    path: '/users/userA',
    actorUid: 'userA',
    emailVerified: true,
    payload: {createdAt: '2026-01-01T00:00:00Z'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == existing().createdAt && affectedKeys().hasOnly(...)',
  },
  {
    id: 8,
    name: 'Value Poisoning on Update (Invalid Enum / Oversized displayName)',
    operation: 'update',
    path: '/users/userA',
    actorUid: 'userA',
    emailVerified: true,
    payload: {dealMode: 'invalid', displayName: 'x'.repeat(200)},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserAccount(incoming()) on allow update',
  },
  {
    id: 9,
    name: 'Path ID Poisoning on SavedComplex',
    operation: 'create',
    path: '/users/userA/savedComplexes/bad$id..with..spaces',
    actorUid: 'userA',
    emailVerified: true,
    payload: {uid: 'userA', complexId: 'bad'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(complexDocId)',
  },
  {
    id: 10,
    name: 'Orphaned Subcollection Write Without Parent User Doc',
    operation: 'create',
    path: '/users/userA/savedComplexes/cx_1',
    actorUid: 'userA',
    emailVerified: true,
    payload: {uid: 'userA', complexId: 'cx_1'},
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'exists(/databases/$(database)/documents/users/$(userId))',
  },
  {
    id: 11,
    name: 'Oversized Checklist Memo (Denial of Wallet)',
    operation: 'create',
    path: '/users/userA/savedComplexes/cx_1',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      uid: 'userA',
      complexId: 'cx_1',
      checklist: {memo: 'A'.repeat(5000)},
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidChecklist: memo.size() <= 1000',
  },
  {
    id: 12,
    name: 'Cross-User SavedComplex List & Delete',
    operation: 'list',
    path: '/users/userA/savedComplexes',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) && resource.data.uid == request.auth.uid',
  },
];
