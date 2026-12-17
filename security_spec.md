# Security Specification: Anonymous App User Presence Tracking

## 1. Data Invariants
1. **Strict Zero-PII Model**: `/app_users/{deviceId}` may only store `deviceId`, `firstSeenAt`, `lastSeenAt`, `lastActiveDate`, `isStandalone`, and `appVersion`. Emails, names, phone numbers, IPs, and extra ghost keys are rejected.
2. **ID & Shape Integrity**: `deviceId` path parameter must be 16–64 alphanumeric/underscore/hyphen characters and must equal `request.resource.data.deviceId`.
3. **Temporal Integrity**: `firstSeenAt` must equal `request.time` on creation and remain immutable on updates. `lastSeenAt` must equal `request.time` on both creation and updates.
4. **Update Scope Locking**: Non-admin updates may only modify `lastSeenAt`, `lastActiveDate`, `isStandalone`, and `appVersion`; `deviceId` and `firstSeenAt` are immutable.
5. **Admin-Only Reads & Deletes**: Only the verified admin (`mohamed.mahless@gmail.com` with `email_verified == true`) may `get`, `list`, or `delete` documents in `/app_users`. Unauthenticated visitors and non-admin accounts cannot read or enumerate user counts or device IDs.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Blanket List Scrape (Unauthenticated)**: `list` on `/app_users` with `auth: null`.
2. **Blanket List Scrape (Non-Admin User)**: `list` on `/app_users` with `auth: { uid: 'other', token: { email: 'other@example.com', email_verified: true } }`.
3. **Email Spoofing (Unverified Admin Email)**: `list` on `/app_users` with `auth: { uid: 'spoof', token: { email: 'mohamed.mahless@gmail.com', email_verified: false } }`.
4. **Single Document Read (Non-Admin)**: `get` on `/app_users/u_1234567890abcdef` with `auth: null` or non-admin user.
5. **Ghost Field / Shadow Write on Create**: `create` `/app_users/u_1234567890abcdef` with extra `{ isAdmin: true }`.
6. **Device ID Mismatch (Identity Spoof)**: `create` `/app_users/u_1234567890abcdef` with `data.deviceId = "u_different_id_99999"`.
7. **ID Poisoning (Short or Oversized/Invalid Characters)**: `create` `/app_users/bad..id` or 500-char ID.
8. **Client-Forged Timestamp on Create**: `create` with `firstSeenAt` set to a past client timestamp (`!== request.time`).
9. **Immutable Field Tampering on Update**: `update` changing `firstSeenAt` or `deviceId`.
10. **Ghost Key Injection on Update**: `update` modifying `lastSeenAt` plus adding `{ extraField: "junk" }`.
11. **Value Poisoning on Update**: `update` setting `appVersion` to a 500-character string or `lastActiveDate` to `"not-a-date"`.
12. **Unauthorized Delete**: `delete` on `/app_users/u_1234567890abcdef` from `auth: null` or non-admin user.
