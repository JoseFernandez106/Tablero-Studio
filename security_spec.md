# Security Specification — Ajedrez v1.0

## 1. Data Invariants
1. A user cannot assign themselves `plan != 'free'`, `fideTitle != 'none'`, or `banned == true` during profile creation.
2. Only verified authenticated users (`request.auth.token.email_verified == true`) can create or update records.
3. A user can only upgrade their `plan` / `planExpiresAt` via either an Admin update OR an atomic batch transaction burning an unused `activationCodes/{codeId}` document (`used: false -> true`, `usedBy == uid`, matching `plan`).
4. PII (`email`) and Fair Play surveillance (`watchlistFlag`, `suspiciousWinStreak`) live strictly in `userPrivate/{uid}`, isolated from `publicProfiles/{uid}`.
5. `pvpMatches/{matchId}` enters terminal lock once `status` becomes `'finished'` or `'abandoned'`; non-admins cannot mutate finished matches.
6. `friendships/{pairId}` can only be read, listed, or updated by its two participants (`request.auth.uid in resource.data.users`).
7. Only Admin (`josealbertofernandezpushaina97@gmail.com` with `email_verified == true` or `admins/{uid}`) can create/delete `activationCodes`, grant `fideTitle` (`GM`/`IM`/`FM`), list `userPrivate`, or manually adjust other users' plans/bans.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Promotion on Create:** Creating `/publicProfiles/u1` with `{ plan: 'pro_annual', fideTitle: 'GM' }` -> DENIED.
2. **Ghost Field Injection (Shadow Update):** Updating `/publicProfiles/u1` with `{ bio: 'hi', isAdmin: true }` -> DENIED.
3. **Spoofed Admin Email (Unverified):** Auth with `email: 'josealbertofernandezpushaina97@gmail.com', email_verified: false` reading `/userPrivate/u2` -> DENIED.
4. **PII Leak Attempt:** User `u2` reading `/userPrivate/u1` -> DENIED.
5. **Fake Code Redemption:** User `u1` updating `/publicProfiles/u1` `{ plan: 'pro_annual', redeemedCodeId: 'FAKE' }` without burning an unused matching code in `activationCodes` -> DENIED.
6. **Code Enumeration:** Non-admin running `list` on `/activationCodes` -> DENIED.
7. **Code Reuse:** User `u2` attempting to burn an `activationCodes/{id}` where `used == true` -> DENIED.
8. **Post-Match Hijack (Terminal Lock):** Player updating `/pvpMatches/m1` after `status == 'finished'` -> DENIED.
9. **Unauthorized Match Move:** Non-participant `u3` updating moves on `/pvpMatches/m1` -> DENIED.
10. **Friendship Scraping:** User `u3` listing `/friendships` without being in `resource.data.users` -> DENIED.
11. **Timestamp Forgery:** Creating `/pvpMatches/m1` with client-forged `createdAt` instead of `request.time` -> DENIED.
12. **ID Poisoning:** Writing `/publicProfiles/bad$id_with_2000_chars...` -> DENIED.
