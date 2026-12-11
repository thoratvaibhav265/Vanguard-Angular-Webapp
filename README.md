# Wealth Management

The Angular 15 SPA and NestJS BFF support Employment Income, Social Security Income, and Other Income. The development stack includes a separate local HTTP service with seeded Investor and Spouse data for all three categories.

## Run locally

Use Node.js 18 and npm.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4200. Use **View demo as** to switch between the Investor and Spouse. Either can add or edit income for both people. Only the current owner can delete an entry. The mock stores updates in memory and resets when restarted.

```sh
npm run build
npm test
```

The integration test starts NestJS and the mock on temporary loopback ports and exercises the REST contract.

## Spring Boot connection

The default downstream is the mock at `127.0.0.1:3001`. Set `SPRING_BOOT_BASE_URL` on the BFF to use a Spring Boot service instead. In that mode, the BFF forwards the caller's `Authorization: Bearer …` header for Spring Boot to verify. The SPA currently sends a demo identity. Connect real sign-in and supply the authenticated household before using the SPA with a live service.

The proposed downstream shapes and status codes are in [the income REST contract](contracts/employment.md). Use the same `BUSINESS_TIME_ZONE` across services. The local default is `Asia/Kolkata`.
