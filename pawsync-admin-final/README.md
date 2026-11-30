# PawSync Admin — Multi-Tenant Service, Staff Availability & Booking Platform

A multi-tenant SaaS admin portal for pet-service businesses featuring Okta OIDC JWT validation, strict server-side tenant isolation, recurring weekly staff availability with break windows, real-time slot eligibility calculation, and concurrency-safe booking creation.

## Tech Stack

- **Frontend (`/frontend`)**: Angular 19 (Standalone Components, Signals, Tailwind CSS v4, `@okta/okta-angular`, `@okta/okta-auth-js`)
- **Backend (`/pawsync`)**: Java 21 / Spring Boot 3.4 (Spring Web, Spring Data JPA, Spring Security OAuth2 Resource Server, Flyway, PostgreSQL 16, Springdoc OpenAPI)
- **Local Preview Runtime (`/server.ts`, `/src/server`, `/src/domain`)**: Node/Express + SQLite API server serving the compiled Angular frontend on port `3000` for instant Node-only container preview

## Quick Start — Angular + Spring Boot + PostgreSQL (Docker Compose)

```bash
docker compose up --build
```

- **Angular Portal**: `http://localhost:4200`
- **Spring Boot API**: `http://localhost:8080`
- **Swagger / OpenAPI UI**: `http://localhost:4200/swagger-ui.html` (or `http://localhost:8080/swagger-ui.html`)

### Run Spring Boot & Angular Locally

1. **Spring Boot Backend** (`/pawsync`):
   ```bash
   cd pawsync
   mvn spring-boot:run
   ```
   Run JUnit 5 domain & multi-tenant integration tests:
   ```bash
   cd pawsync
   mvn test
   ```

2. **Angular Frontend** (`/frontend`):
   ```bash
   cd frontend
   npm install
   npm start
   ```
   Open `http://localhost:4200`. `proxy.conf.json` routes `/api`, `/swagger-ui.html`, and `/v3/api-docs` to `http://localhost:8080`.

### Run Angular + Node/Express Preview (Port 3000)

```bash
npm run build
npm run dev
npm test
```

## Dummy Okta OIDC Configuration & Multi-Tenancy

Non-secret public dummy Okta defaults are configured in both `/pawsync/src/main/resources/application.yml` and `/frontend/src/environments/environment.ts`:
- **Issuer**: `https://dev-00000000.okta.com/oauth2/default`
- **Client ID**: `0oa000000000000005d7`
- **Audience**: `api://default`
- **Default Auth Mode**: `AUTH_MODE=local-oidc-simulator`

When `AUTH_MODE=local-oidc-simulator`, `/api/auth/oidc/token` signs HS256 OIDC JWTs so the full stack works immediately without live Okta credentials. To connect a live Okta org, replace the dummy domain/client ID and set `AUTH_MODE=okta`.

### Seeded Tenants & Directory Profiles
- **Happy Paws** (`America/Los_Angeles`):
  - `admin@happypaws.test` (`TENANT_ADMIN`)
  - `staff@happypaws.test` (`STAFF_VIEWER` / `STAFF`)
  - Services: Full Grooming (90m), Bath & Dry (45m), Nail Trim (30m), Puppy Training (60m), Teeth Cleaning (30m), Seasonal Shed Package (Inactive)
  - Staff: John Smith, Sarah Johnson, Mike Thomas, Laura Martinez (Inactive)
- **Paws & Play** (`America/New_York`):
  - `admin@pawsplay.test` (`TENANT_ADMIN`)
  - Services: Dog Training (60m), Nail Trim (30m)
  - Staff: Alex Rivera, Maya Lin

## Key Engineering Decisions

1. **Server-Side Tenant Isolation**: `tenantId` is never accepted from query strings or request payloads; it is derived exclusively on the server from the verified JWT subject/email and persisted/queried with `WHERE tenant_id = :tenantId`. Cross-tenant lookups return `404 Not Found`.
2. **UTC Storage & IANA Timezone Scheduling**: Bookings store canonical UTC timestamps (`TIMESTAMPTZ`), while staff weekly availability windows and breaks are evaluated in the tenant's IANA timezone (`ZoneId` in Java / `Intl.DateTimeFormat` in Angular).
3. **Concurrency-Safe Booking Creation**: `PlatformApplicationService.createBooking` acquires a `PESSIMISTIC_WRITE` row lock (`SELECT ... FOR UPDATE`) on the target staff record inside `@Transactional`, serializing overlapping booking attempts so one commits (`201`) and concurrent collisions return `409 Conflict`.
4. **Half-Open Interval Semantics**: Overlaps use `[start, end)` (`startA < endB && startB < endA`) so adjacent back-to-back appointments never falsely conflict.
