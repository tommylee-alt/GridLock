# Security Specification & Invariants — Gridlock XO

## 1. Data Invariants
1. **Unique Player ID & Username Lock**: Every `/players/{playerId}` document must have a valid `XO-XXXX` ID matching `^XO-[A-Z0-9]{4}$` and an atomic `/usernames/{usernameSlug}` claim pointing back to `playerId`.
2. **Zero-Inflation Rank Integrity**: Newly created profiles MUST start at `wins = 0`, `losses = 0`, `draws = 0`, `matchesPlayed = 0`, `currentStreak = 0`, `bestStreak = 0`, `rankScore = 1000`. Stat updates may only advance `matchesPlayed` by `+1` per match with bounded `rankScore` deltas (`-40` to `+50`).
3. **Immutable Audit Trail**: `playerId` and `createdAt` can never be changed after creation; timestamps MUST equal `request.time`.
4. **Feedback Isolation & Validation**: Anyone using the site or app may create a validated feedback entry tagged with their `XO-XXXX` Player ID, rating (`1..5`), valid category, source (`site` | `app`), and bounded message (`3..1000` chars), while `get`/`list` of feedback is restricted to verified admins or the authenticated author (`ownerUid`).
5. **No Shadow Fields / Zero PII**: Every `create` uses `hasAll` + `hasOnly`, and every `update` uses `affectedKeys().hasOnly(...)`. No email, phone, or address fields exist in public collections.
6. **Admin-Only Remote Config (`config/*`)**: Only the 3 allowlisted config docs (`aiSettings`, `themes`, `announcements`) can be fetched directly (`allow get`), `allow list: if false`, and only verified admins may create/update/delete validated config payloads.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Spoofed #1 Leaderboard on Create**: `players/XO-HACK` with `rankScore: 9999, wins: 500`.
2. **Ghost Shadow Field**: `players/XO-4K7M` create with extra `{ isAdmin: true }`.
3. **Missing Atomic Username Claim**: `players/XO-4K7M` create without matching `/usernames/{slug}` batch write.
4. **Oversized Path ID Poisoning**: `players/` with 200-char ID or invalid prefix `BAD-123`.
5. **Massive Jump Stat Fraud**: Updating `players/XO-4K7M` `rankScore` from `1000` to `5000` in one write.
6. **Negative / Decreasing Match Counter**: Decrementing `matchesPlayed` or `bestStreak`.
7. **Mutating Immutable ID/CreatedAt**: Updating `playerId` or backdating `createdAt`.
8. **Backdated Client Timestamp**: Submitting `feedback` with `createdAt` != `request.time`.
9. **Rating Out of Range**: Submitting `feedback` with `rating: 99` or `rating: 0`.
10. **1MB Message Exhaustion**: Submitting `feedback` with 50,000-char `message`.
11. **Scraping Usernames / Feedback / Config**: `list` on `/usernames`, `/config`, or unauthenticated `list` on `/feedback`.
12. **Unverified Admin Email Spoof**: Request with `request.auth.token.email == 'bruce2005510@gmail.com'` and `email_verified == false`.
