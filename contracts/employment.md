# Household income REST contract

BFF prefix: /api/v1/households/:householdId.

Investor and Spouse can edit either member's entries in their household. PATCH in any income category accepts an optional `ownerId` to assign the entry to another member of the same household. Omitting the field preserves the current owner. An invalid destination returns a field error. POST assigns the entry to the caller. Only the current owner can delete the entry.

- GET /income-and-taxes returns `{ businessDate, groups }`. Each group has `ownerId`, `name`, `role`, `canAdd`, and `entries`. Each entry has `id`, `ownerId`, `amount`, `dateAdded`, and `canEdit`.
- POST /employment-incomes requires `{ amount, dateAdded, startDate, endDate }` and returns 201 with the entry.
- PATCH /employment-incomes/:incomeId accepts one or more of those fields and returns 200 with the updated entry.
- Employment Income also accepts an optional string `employerName` on create and update. The downstream service trims whitespace. An empty string clears the name.
- DELETE /employment-incomes/:incomeId returns 204.
- GET /other-incomes returns the same grouped response as GET /income-and-taxes, scoped to Other Income.
- POST /other-incomes, PATCH /other-incomes/:incomeId, and DELETE /other-incomes/:incomeId use the same request and response shapes as their Employment Income counterparts. IDs are looked up within the requested category.
- Employment and Other Income entries require valid calendar dates in `startDate` and `endDate` on create and on the resulting record after an edit. Existing entries without dates can still be read and must receive both dates when edited. A partial update may change one date when the other already exists.

- GET /social-security-incomes returns the same grouped response, scoped to Social Security. Each entry also includes `benefitStartDate` and `benefitEndDate`.
- POST /social-security-incomes requires both benefit dates alongside `amount` and `dateAdded`. PATCH /social-security-incomes/:incomeId accepts any subset of these four fields with at least one field present. DELETE /social-security-incomes/:incomeId returns 204.
- Benefit dates are calendar strings in YYYY-MM-DD. In every category, the start date must be on or after the business date. The end date must be strictly later than the start date, including after a partial update. The today-or-later rule applies to Date Added.

The mock implements GET, POST, PATCH and DELETE under /api/v1/households/:householdId for employment-incomes, other-incomes, and social-security-incomes. Each downstream GET returns `{ actorId, members, entries }` with the caller's member ID, the household members' IDs, display names and roles, and the entries for that resource. Downstream entries omit presentation permissions. The demo SPA sends `X-Demo-Actor` to the BFF, which sends `X-Actor-Id` to the loopback mock. In live mode Spring Boot verifies the forwarded bearer identity and resolves household membership and ownership.

Amounts are positive unsigned decimal strings. Dates are calendar strings in YYYY-MM-DD. New or changed Date Added values must be on or after the business date. Existing dates may be retained. The downstream service enforces the rules at write time. Invalid fields return 400 with `{ message, fields }`. Missing identity is 401, denied writes within the household are 403, and missing or out-of-household records are 404. The BFF maps upstream unavailability and timeout to 502 and 504 respectively.
