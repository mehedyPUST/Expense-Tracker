# Artho Firestore Security Specification

## 1. Data Invariants
- Every record in Artho lives strictly under `/users/{userId}/...` where `{userId}` matches `request.auth.uid` and `request.auth.token.email_verified == true`.
- The parent document `/users/{userId}` acts as the Master Gate for every subcollection (`settings`, `transactions`, `budgets`, `goals`, `recurring`, `debts`, `shoppingList`, `backups`, `backupEntries`).
- Every document stores `ownerUid` matching `request.auth.uid` and immutable after creation.
- Every `id` / `recordId` and path wildcard document ID must match `^[a-zA-Z0-9_\\-]+$` with length `1..128`.
- Every string field enforces strict `.size()` bounds; every array (`accounts`, `expenseCategories`, `incomeCategories`) enforces bounded `.size()` and first-element type validation.
- Every `createdAt` / `updatedAt` timestamp must equal `request.time` (server timestamp). `createdAt` is immutable on update.
- `backups/latest` and `backupEntries/{entryId}` are strictly owned by `userId` and cannot be read, listed, modified, or deleted by any other user.
- `debts/{debtId}` locks updates once `existing().settled == true`? Wait: users can still delete settled debts or record payments until `paidAmount >= amount`; once settled, state cannot regress to unsettled without explicit delete/re-create.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-user Read**: Authenticated user `userB` requests `get /users/userA/transactions/tx_1` -> `PERMISSION_DENIED`.
2. **Cross-user List**: Authenticated user `userB` queries `list /users/userA/transactions` -> `PERMISSION_DENIED`.
3. **Owner Spoofing on Create**: User `userA` creates `/users/userA/transactions/tx_1` with `{ ownerUid: "userB", ... }` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: User with `email_verified: false` attempts to create a transaction -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: User `userA` creates a transaction containing extra key `isAdmin: true` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User `userA` creates `/users/userA/transactions/bad..id$with$chars` or >128 chars -> `PERMISSION_DENIED`.
7. **String Resource Exhaustion**: User `userA` creates a transaction with a 50KB `title` or `note` -> `PERMISSION_DENIED`.
8. **Negative / Zero Amount**: User `userA` creates a transaction with `amount: -500` or `amount: 0` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User `userA` creates a transaction with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: User `userA` updates `ownerUid` or `createdAt` on an existing transaction -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: User `userA` updates `amount` on a whitelisted transaction field to `"not-a-number"` -> `PERMISSION_DENIED`.
12. **Unbounded Array Injection**: User `userA` updates `settings/default` with `accounts` containing 100 entries or a non-string first item -> `PERMISSION_DENIED`.
