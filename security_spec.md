# VYBEX Security Specification

## 1. Data Invariants
1. **PII Isolation**: User emails, blocked user lists, and messaging privacy preferences live strictly in `/users/{userId}/private/settings`, readable and writable only by `userId` (or admin read). Public `/users/{userId}` profiles contain no email, phone, or private settings.
2. **Role & Suspension Integrity**: Users cannot set `role: 'admin'` or modify `status: 'suspended'` on `/users/{userId}`. Only verified admins (`isAdmin()`) can change `status` or grant admin role.
3. **Immutable Ownership**: `uid`, `authorId`, `followerId`, `reporterId`, `senderId`, and `createdAt` cannot be modified after creation.
4. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time` on creation/update.
5. **Participant Confinement**: Direct conversations and messages in `/conversations/{conversationId}` are strictly restricted to the two UIDs in `participantIds`.
6. **Story View Privacy**: Records in `/stories/{storyId}/views/{viewerId}` are readable only by the story author or the viewer themselves.
7. **Owner-Only Bookmarks**: `/users/{userId}/bookmarks/{postId}` is strictly private to `userId`.
8. **Payload Size & Type Bounds**: Every string, array, and document ID is bounded to prevent resource exhaustion and shadow-field injection.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Creating `/users/u1` with `"role": "admin"` from a non-admin account.
2. Creating `/users/u1` with an extra shadow field `"isVerified": true`.
3. Reading `/users/u1/private/settings` while signed in as `u2`.
4. Updating `/users/u1` `"status": "suspended"` while signed in as `u1` (non-admin).
5. Creating `/posts/p1` with `"authorId": "u2"` while signed in as `u1`.
6. Updating `/posts/p1` `"likesCount": 999999` (counter jump != +/-1).
7. Creating `/posts/p1/likes/u2` while signed in as `u1` (like spoofing).
8. Creating `/follows/u2_u1` with `"followerId": "u2"` while signed in as `u1`.
9. Reading `/stories/s1/views/v1` while signed in as `u3` (neither story author nor viewer).
10. Reading `/conversations/u1_u2/messages/m1` while signed in as `u3` (non-participant).
11. Updating `/reports/r1` `"status": "resolved"` while signed in as a regular user (non-admin).
12. Creating `/posts/bad` with a 5000-char caption exceeding `maxLength: 2200` or client-spoofed `createdAt`.
