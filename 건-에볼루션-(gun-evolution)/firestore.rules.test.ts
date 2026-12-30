/**
 * Security Rules Specification Tests (Phase 0 TDD)
 * Documents the exact Dirty Dozen + valid owner scenarios that firestore.rules must enforce.
 * Note: Automated execution requires @firebase/rules-unit-testing + Firestore Emulator if available.
 */
export interface RulesTestCase {
  id: string;
  title: string;
  actor: 'anon' | 'ownerA' | 'userB' | 'unverifiedAdminEmail' | 'verifiedAdmin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: RulesTestCase[] = [
  {
    id: 'DD-01',
    title: 'Unauthenticated profile read rejected',
    actor: 'anon',
    operation: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    title: 'Cross-user IDOR get rejected',
    actor: 'userB',
    operation: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    title: 'Non-admin collection list scraping rejected',
    actor: 'userB',
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    title: 'Shadow field injection (isAdmin: true) on create rejected',
    actor: 'ownerA',
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', nick: 'Hero', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    title: 'Identity spoofing (uid != auth.uid) rejected',
    actor: 'userB',
    operation: 'create',
    path: '/users/userB',
    payload: { uid: 'userA', nick: 'Spoofer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    title: 'Self-assigned admin document write rejected',
    actor: 'ownerA',
    operation: 'create',
    path: '/admins/userA',
    payload: { uid: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    title: 'Unverified email spoofing bootstrapped admin rejected',
    actor: 'unverifiedAdminEmail',
    operation: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    title: 'Immutable createdAt / uid mutation on update rejected',
    actor: 'ownerA',
    operation: 'update',
    path: '/users/userA',
    payload: { uid: 'other', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    title: 'Forged client timestamp instead of request.time rejected',
    actor: 'ownerA',
    operation: 'update',
    path: '/users/userA',
    payload: { updatedAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    title: 'Resource poisoning (oversized nick / oversized list) rejected',
    actor: 'ownerA',
    operation: 'update',
    path: '/users/userA',
    payload: { nick: 'A'.repeat(200), ownSkins: Array(50).fill('base') },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    title: 'Value poisoning (negative coins / out-of-range stage) rejected',
    actor: 'ownerA',
    operation: 'update',
    path: '/users/userA',
    payload: { coins: -500, maxStg: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    title: 'Cross-owner or mismatched cid custom gun subcollection write rejected',
    actor: 'userB',
    operation: 'create',
    path: '/users/userA/customGuns/cg_1',
    payload: { cid: 'cg_other', uid: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
];
