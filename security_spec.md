# Security Specification & Invariants — Gridlock XO

## 1. Segmented Architecture & Data Invariants
1. **Separated `users` Segment (`/users/{playerId}`)**: Every user document has a valid `XO-XXXX` ID matching `^XO-[A-Z0-9]{4}$` and an atomic `/usernames/{usernameSlug}` reservation lock pointing back to `playerId`. Legacy `/players/{playerId}` is read-only for seamless migration.
2. **Per-User `matches` Subcollection (`/users/{playerId}/matches/{matchId}`)**: Enforces the Master Gate by verifying the parent `/users/{playerId}` exists and ownership matches (`ownerUid` if claimed) before recording any match log (`rankDelta` bounded `-40..+50`).
3. **Zero-Inflation Rank Integrity**: Brand new `/users/{playerId}` profiles MUST start at `wins = 0`, `losses = 0`, `draws = 0`, `matchesPlayed = 0`, `currentStreak = 0`, `bestStreak = 0`, `rankScore = 1000` (unless migrating verbatim from an existing legacy `/players/{playerId}` doc). Stat updates advance `matchesPlayed` by `+1` with bounded `rankScore` deltas (`-40` to `+50`).
4. **Separated `feedbacks` Segment (`/feedbacks/{feedbackId}`)**: Anyone on the site or app may submit a validated feedback entry starting with `status = 'open'`, rating `1..5`, valid `category` and `source`, and bounded message (`3..1000` chars). Only verified admins may triage `status` (`open | reviewed | resolved`) and `adminNote`, while `get`/`list` of feedbacks is strictly restricted to admins or the authenticated author (`ownerUid`).
5. **Admin-Only Remote Config (`config/*`)**: Only the 3 allowlisted config docs (`aiSettings`, `themes`, `announcements`) can be fetched via `get`, `allow list: if false`, and only verified admins may write validated payloads.
6. **No Shadow Fields / Zero PII**: Every `create` enforces `hasAll` + `hasOnly`, and every `update` enforces `affectedKeys().hasOnly(...)`. No email, phone, or address fields exist in public collections.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Spoofed #1 Leaderboard on Create**: `users/XO-HACK` with `rankScore: 9999, wins: 500`.
2. **Ghost Shadow Field**: `users/XO-4K7M` create with extra `{ isAdmin: true }`.
3. **Missing Atomic Username Claim**: `users/XO-4K7M` create without matching `/usernames/{slug}` batch write.
4. **Oversized Path ID Poisoning**: `users/` with 200-char ID or invalid prefix `BAD-123`.
5. **Orphan Match Log Write**: Writing `/users/XO-NONE/matches/m1` when parent `/users/XO-NONE` does not exist.
6. **Massive Jump Stat Fraud**: Updating `users/XO-4K7M` `rankScore` from `1000` to `5000` in one write.
7. **Mutating Immutable ID/CreatedAt**: Updating `playerId` or backdating `createdAt`.
8. **Backdated Client Timestamp**: Submitting `feedbacks` with `createdAt` != `request.time`.
9. **Spoofed Feedback Triage Status**: Submitting `feedbacks` on create with `status: 'resolved'` or `adminNote`.
10. **1MB Message Exhaustion**: Submitting `feedbacks` with 50,000-char `message`.
11. **Scraping Usernames / Feedbacks / Config**: `list` on `/usernames`, `/config`, or unauthenticated `list` on `/feedbacks`.
12. **Unverified Admin Email Spoof**: Request with `request.auth.token.email == 'bruce2005510@gmail.com'` and `email_verified == false`.
