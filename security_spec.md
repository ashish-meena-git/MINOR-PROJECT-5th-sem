# Fintrack AI Security Specification

## Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`private`, `upiAccounts`, `transactions`, `budgets`) may only be read, listed, created, updated, or deleted by the authenticated owner (`request.auth.uid == userId` and `request.auth.token.email_verified == true`), with `ownerId` / `uid` matching `request.auth.uid`.
2. **PII Isolation**: Email addresses live strictly under `/users/{userId}/private/profile`, separated from `/users/{userId}` workspace settings.
3. **Strict Schema & Bounds**: Every string field enforces max length, dates enforce `^\d{4}-\d{2}-\d{2}$`, amounts enforce `0 < amount <= 10000000`, `lineItems` is bounded to `<= 15` items, and `hasOnly()` blocks ghost fields.
4. **Immutable Audit Fields & Server Time**: `ownerId` / `uid` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.

## The "Dirty Dozen" Attack Payloads (All Must Yield PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/u1/transactions/tx1`.
2. Cross-user read/list of `/users/victimUid/transactions` by `attackerUid`.
3. Identity spoofing: `attackerUid` creating `/users/attackerUid/transactions/tx1` with `ownerId: "victimUid"`.
4. Path variable poisoning: creating `/users/u1/transactions/bad$id!with#chars`.
5. Shadow/ghost field injection: creating transaction with extra `isVerifiedAdmin: true`.
6. Negative or zero expense amount: `amount: -500` or `amount: 0`.
7. Resource exhaustion: `merchant` or `notes` exceeding max string length (`> 120` / `> 300`).
8. Unbounded array injection: `lineItems` with 20 items (`> 15`) or non-string first element.
9. Invalid category/channel enum value: `category: "ArbitraryScript"`.
10. Timestamp forgery: setting `createdAt` or `updatedAt` to a past/future client timestamp instead of `request.time`.
11. Immutable field mutation on update: changing `ownerId` or `createdAt` on an existing transaction.
12. Unverified email write attempt: `request.auth.token.email_verified == false`.
