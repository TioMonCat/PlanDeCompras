# ApexPlan Security Specification

## Data Invariants
1. No document in `/teams/{teamId}` or its subcollections may be read or modified by unauthenticated or unverified users (`request.auth != null && request.auth.token.email_verified == true`).
2. `list` queries on `/teams` root collection are forbidden to prevent room enumeration.
3. Subcollection writes (`drivers`, `catalog`, `series`, `ownership`) require the parent `/teams/{teamId}` document to exist (`Master Gate`).
4. `createdAt` and `createdByUid` on `/teams/{teamId}` are immutable after creation.
5. Every `updatedByUid` must equal `request.auth.uid` on create and update.
6. Every timestamp (`createdAt`, `updatedAt`) must equal `request.time`.
7. All document IDs (`teamId`, `driverId`, `itemId`, `seriesId`, `entryId`) must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length 1..128).
8. Strict key allowlists (`hasAll` + `hasOnly`) prevent shadow/ghost fields on create, and `affectedKeys().hasOnly(...)` guards updates.
9. Bounded strings and bounded lists (`carIds.size() <= 30`, `weeks.size() <= 16`, `customRates.size() <= 15`) protect against resource exhaustion.
10. Only team creator (`createdByUid`) may delete the team document or toggle `openEdit`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/teams/main` -> DENIED.
2. Unverified email (`email_verified: false`) creating driver -> DENIED.
3. Spoofed `updatedByUid` != `request.auth.uid` -> DENIED.
4. Mutating `createdByUid` on `/teams/main` update -> DENIED.
5. Injecting ghost field `isAdmin: true` on `/teams/main/drivers/d1` -> DENIED.
6. Poisoned `teamId` containing `/` or >128 chars -> DENIED.
7. Forged client timestamp `updatedAt: "2020-01-01"` instead of `request.time` -> DENIED.
8. Invalid currency enum `"ZZZ"` on driver -> DENIED.
9. Negative price `-10` or absurd price `99999` on catalog item -> DENIED.
10. Unbounded `weeks` array (20 items > max 16) on series -> DENIED.
11. Invalid ownership status `"stolen"` -> DENIED.
12. `list` query on root `/teams` collection -> DENIED.
