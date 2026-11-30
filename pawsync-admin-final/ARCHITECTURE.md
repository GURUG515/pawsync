# Architecture & Technical Notes

## Angular + Spring Boot + PostgreSQL Architecture

```
+-------------------------------------------------------------------+
|                   Browser (Angular 19 Standalone SPA)             |
|  - @okta/okta-angular + @okta/okta-auth-js (PKCE memory config)   |
|  - In-memory Bearer JWT via functional HttpInterceptorFn          |
|  - Signals-driven Services Calendar, Staff Matrix, CRUD & Modals  |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON + Bearer JWT
                                  v
+-------------------------------------------------------------------+
|               Spring Boot 3.4 API Server (/backend)               |
|  1. SecurityConfig + JwtTokenService                              |
|     - AUTH_MODE=okta -> Nimbus Okta JWKS RSA verification         |
|     - AUTH_MODE=local-oidc-simulator -> HS256 OIDC simulator      |
|     - AuthenticatedUserResolver resolves tenantId + ZoneId        |
|  2. Controllers (Auth, Services, Staff, Bookings/Calendar)        |
|     - Springdoc OpenAPI 3 UI (/swagger-ui.html)                   |
|  3. PlatformApplicationService + AvailabilityCalculator           |
|     - @Transactional + PESSIMISTIC_WRITE lock on StaffEntity      |
|     - Pure 7-rule eligibility & half-open [start, end) checks     |
+---------------------------------+---------------------------------+
                                  | Spring Data JPA / Flyway SQL
                                  v
+-------------------------------------------------------------------+
|           PostgreSQL 16 (V1__init_schema.sql)                     |
|  tenants -> users, services, staff, service_staff,                |
|             staff_availability, bookings                          |
+-------------------------------------------------------------------+
```

## Technical Guarantees

### 1. Tenant Isolation
- Every domain table (`users`, `services`, `staff`, `service_staff`, `staff_availability`, `bookings`) carries a `tenant_id` foreign key.
- `AuthenticatedUserResolver` extracts the verified JWT claims (`sub` / `email`) and loads the `UserEntity` + `TenantEntity`, attaching an immutable `AuthenticatedUser` record.
- Repository lookups always scope by `tenantId` (`findByIdAndTenantId(...)`). Cross-tenant resource requests return `404 Not Found`.

### 2. Booking Concurrency Control
- `PlatformApplicationService.createBooking` runs inside `@Transactional` and calls `StaffRepository.findByIdAndTenantIdForUpdate(staffId, tenantId)` (`@Lock(LockModeType.PESSIMISTIC_WRITE)`), issuing `SELECT ... FOR UPDATE`.
- Competing simultaneous booking requests for the same staff member serialize at the database row lock; the second transaction observes the committed booking and throws `409 Conflict`.

### 3. Timezone & DST Handling
- `hibernate.jdbc.time_zone: UTC` persists all booking `Instant` fields in UTC.
- `AvailabilityCalculator` maps UTC instants into the tenant's `ZoneId` (`America/Los_Angeles` or `America/New_York`) using `ZonedDateTime` before checking recurring weekly `AVAILABLE` and `BREAK` windows.

> Note: `/server.ts`, `/src/server/*`, and `/src/domain/*` also provide a lightweight Node/Express + SQLite runtime that serves the compiled Angular application on port `3000` with the same API contract when running in Node-only environments.
