# AI Usage Log

## Tools Used
- Google AI Studio Coding Assistant for domain architecture, Spring Boot backend implementation, Angular 19 standalone frontend, Flyway/SQL schema design, Docker Compose orchestration, and automated tests.

## Major Tasks Delegated & Engineering Review Decisions
1. **Spring Boot Backend & Domain Engine (`/backend`)**:
   - Implemented Java 21 / Spring Boot 3.4 REST API with Flyway migrations (`V1__init_schema.sql`), JPA entities, `PESSIMISTIC_WRITE` staff row locking on booking creation, Spring Security OAuth2 Resource Server (`AUTH_MODE=okta` or `local-oidc-simulator` with dummy Okta OIDC config `dev-00000000.okta.com` / `0oa000000000000005d7`), and Springdoc OpenAPI UI.
   - Isolated pure availability/overlap math into `AvailabilityCalculator` and verified edge cases & multi-tenant isolation in `AvailabilityCalculatorTest` and `MultiTenantBookingIntegrationTest`.
2. **Angular 19 Standalone SPA (`/frontend`)**:
   - Built standalone signal-based components for Services Calendar (Week/Day), Staff Availability weekly matrix + Day Detail modal, Dashboard, Services CRUD + staff assignment, Staff CRUD + 7-day working hours/break editor, and Create/Detail booking modals.
   - Configured `@okta/okta-angular` + `@okta/okta-auth-js` with memory-only token storage and a functional `authInterceptor` (`Authorization: Bearer <token>`), clearing tenant state reactively on account switches to avoid cross-tenant race requests.
