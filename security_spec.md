# Security Specification — AQur (Mushalla Al-Muttaqin)

## 1. Data Invariants
1. **Default Deny**: Any path not explicitly matched is denied (`read, write: if false`).
2. **Verified Identity**: All authenticated writes and privileged reads require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Authority**: Privileged mutations (members, livestock, shahibul decisions, expenses, settings, report logs, verifying deposits) require `isAdmin()`, backed by the bootstrapped admin email `mhhindonesia@gmail.com` (with `email_verified == true`) or existence in `/admins/{request.auth.uid}`.
4. **PII Isolation**: WhatsApp phone numbers and member emails live strictly in `/members/{memberId}/private/contact`. Non-admin members cannot read or list another member's private contact doc.
5. **Relational Integrity**: Deposits and Shahibul assignments reference an existing `/members/{memberId}` document (and Shahibul also references an existing `/livestock/{animalId}` document) on creation.
6. **Temporal & Immutable Integrity**: `createdAt` equals `request.time` on create and cannot change on update. `updatedAt` equals `request.time` on create and update. `recordedByUid`, `createdByUid`, `decidedByUid`, and `sentByUid` must equal `request.auth.uid` on create and remain immutable on update.
7. **Self-Deposit Scoping**: Regular verified users may only create a deposit with `status == 'menunggu'`, `verifiedByUid == ''`, and `recordedByUid == request.auth.uid`. They cannot self-verify or alter another member's deposit.
8. **Strict Query Enforcement**: Every `allow list` rule evaluates `resource.data` (or `isAdmin()`) so queries cannot bypass visibility constraints.
9. **Terminal State Protection**: Once a deposit reaches `terverifikasi` or `ditolak`, non-admin users cannot update it. Admins retain override rights to correct accounting records.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read of `/members/m1`** → DENIED (`isSignedIn()` required).
2. **Regular user reading another member's PII `/members/m1/private/contact`** → DENIED (`isAdmin() || linkedUid == request.auth.uid`).
3. **Unverified email spoofing admin** (`email: 'mhhindonesia@gmail.com', email_verified: false`) → DENIED (`email_verified == true` enforced).
4. **Shadow field injection on deposit create** (`{ ..., isVerified: true }`) → DENIED (`keys().hasOnly(...)`).
5. **Regular user self-verifying deposit** (`status: 'terverifikasi'`) → DENIED (non-admins must create with `status == 'menunggu'`).
6. **Negative or zero deposit amount** (`amount: -500000`) → DENIED (`amount >= 1000`).
7. **Invalid document ID poisoning** (`/deposits/../../etc` or 1.5KB ID) → DENIED (`isValidId(depositId)`).
8. **Client-spoofed `createdAt` timestamp** (`createdAt: '2020-01-01'`) → DENIED (`incoming().createdAt == request.time`).
9. **Orphaned deposit referencing non-existent memberId** → DENIED (`exists(/databases/$(database)/documents/members/$(incoming().memberId))`).
10. **Regular user creating an `/admins/{uid}` document** → DENIED (only existing `isAdmin()` may write).
11. **Regular user modifying `/settings/general` bank account** → DENIED (only `isAdmin()` may write).
12. **Blanket list query scraping unverified deposits as non-admin** → DENIED (`allow list` requires `resource.data.status == 'terverifikasi' || resource.data.recordedByUid == request.auth.uid`).
