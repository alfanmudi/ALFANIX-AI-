# ALFANIX AI Security Specification

## 1. Data Invariants
- Users can only read, create, update, and delete their own chat threads, messages, and media generation logs.
- PII (`email`) is isolated under `/users/{userId}/private/contact` and strictly readable only by the owner or verified admin.
- Users cannot self-assign `role: 'admin'`, escalate `plan`, or grant themselves extra credits.
- Subscription orders created from the client MUST start in `pending_provider_setup` status (never `paid` or `approved_manual`).
- Only the bootstrapped verified admin (`alfanmudi02@gmail.com` with `email_verified == true`) or members of `/admins/{uid}` can read the admin directory, edit platform settings, manage user plans/credits, or approve/cancel orders.
- All timestamps (`createdAt`, `updatedAt`) are strictly bound to `request.time`.
- All document IDs are strictly validated against `^[a-zA-Z0-9_\-]+$` with `<= 128` characters.
- Direct messages between users and founder/admin live in `/directThreads/{userId}` and `/directThreads/{userId}/messages/{messageId}` with zero raw email PII. Users can only read/write their own thread as `senderRole: 'user'`; only verified admins can list all threads, resolve threads, or send messages with `senderRole: 'admin'`.

## 2. Adversarial Payloads Blocked
1. Self-escalation on user create (`role: "admin"`).
2. Plan escalation on user update (`plan: "premium"`).
3. Credit forging on user update (`imageCredits: 99999`).
4. Cross-user chat read/write (`ownerId != request.auth.uid`).
5. Shadow field injection on chat create (`isVerified: true`).
6. Oversized message body (`content.size() > 32000`).
7. Oversized ID path poisoning (`chatId` > 128 chars or special characters).
8. Fake paid order creation (`status: "approved_manual"`).
9. Spoofed admin email with `email_verified: false`.
10. Cross-user PII read on `/users/{otherUid}/private/contact`.
11. Unbounded `attachmentNames` array (`size() > 5`).
12. Non-admin mutation of `/platformSettings/config`.
13. User impersonating founder inside `/directThreads/{userId}/messages` (`senderRole: "admin"`).
14. Cross-user read/list of `/directThreads/{otherUid}` or its messages.
15. Direct message creation with oversized body (`text.size() > 4000`) or orphaned parent thread (missing `directThreads/{userId}`).
