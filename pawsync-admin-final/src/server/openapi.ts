export const OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: 'PawSync Multi-Tenant Booking & Availability API',
    version: '1.0.0',
    description:
      'Tenant-isolated REST API for pet-service catalog, staff management, weekly availability windows, server-side eligibility calculation, and concurrency-safe booking creation.',
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Okta OIDC / OAuth 2.0 Access Token. Tenant context is derived exclusively server-side.',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {},
            },
          },
        },
      },
      ServiceInput: {
        type: 'object',
        required: ['name', 'category', 'durationMinutes', 'price'],
        properties: {
          name: { type: 'string', example: 'Full Grooming' },
          description: { type: 'string', nullable: true },
          category: { type: 'string', example: 'Grooming' },
          durationMinutes: { type: 'integer', minimum: 1, example: 90 },
          price: { type: 'number', minimum: 0, example: 75.0 },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
          assignedStaffIds: { type: 'array', items: { type: 'string' } },
        },
      },
      StaffInput: {
        type: 'object',
        required: ['name', 'email', 'roleTitle'],
        properties: {
          name: { type: 'string', example: 'John Smith' },
          email: { type: 'string', format: 'email' },
          phone: { type: 'string', nullable: true },
          roleTitle: { type: 'string', example: 'Senior Groomer' },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
          assignedServiceIds: { type: 'array', items: { type: 'string' } },
        },
      },
      AvailabilityWindow: {
        type: 'object',
        required: ['dayOfWeek', 'startTime', 'endTime', 'type'],
        properties: {
          dayOfWeek: { type: 'integer', minimum: 0, maximum: 6 },
          startTime: { type: 'string', example: '09:00' },
          endTime: { type: 'string', example: '18:00' },
          type: { type: 'string', enum: ['AVAILABLE', 'BREAK'] },
        },
      },
      CreateBookingInput: {
        type: 'object',
        required: ['serviceId', 'staffId', 'startAt', 'customerName'],
        properties: {
          serviceId: { type: 'string' },
          staffId: { type: 'string' },
          startAt: { type: 'string', format: 'date-time' },
          customerName: { type: 'string' },
          customerPhone: { type: 'string', nullable: true },
          petName: { type: 'string', nullable: true },
          petBreed: { type: 'string', nullable: true },
          notes: { type: 'string', nullable: true },
        },
      },
    },
  },
  security: [{ BearerAuth: [] }],
  paths: {
    '/me': {
      get: {
        summary: 'Current authenticated user and server-derived tenant context',
        responses: { '200': { description: 'Authenticated user + tenant context' }, '401': { description: 'Unauthorized' } },
      },
    },
    '/dashboard': {
      get: {
        summary: 'Tenant dashboard KPIs and today/upcoming bookings',
        responses: { '200': { description: 'Dashboard summary' } },
      },
    },
    '/services': {
      get: { summary: 'List tenant services', responses: { '200': { description: 'Service list' } } },
      post: {
        summary: 'Create service (TENANT_ADMIN only)',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ServiceInput' } } } },
        responses: { '201': { description: 'Service created' }, '403': { description: 'Forbidden' } },
      },
    },
    '/services/{id}': {
      get: { summary: 'Get service by ID', responses: { '200': { description: 'Service detail' }, '404': { description: 'Not found' } } },
      put: { summary: 'Update service (TENANT_ADMIN only)', responses: { '200': { description: 'Updated service' } } },
      delete: { summary: 'Deactivate service (TENANT_ADMIN only)', responses: { '200': { description: 'Deactivated service' } } },
    },
    '/services/{serviceId}/staff/{staffId}': {
      post: { summary: 'Assign staff member to service (TENANT_ADMIN only)', responses: { '200': { description: 'Assigned' } } },
      delete: { summary: 'Remove staff assignment (TENANT_ADMIN only)', responses: { '200': { description: 'Removed' } } },
    },
    '/services/{serviceId}/available-staff': {
      get: {
        summary: 'Calculate eligible staff for a service at a requested UTC startAt instant',
        parameters: [{ name: 'startAt', in: 'query', required: true, schema: { type: 'string', format: 'date-time' } }],
        responses: { '200': { description: 'Eligible staff list' } },
      },
    },
    '/calendar/slots': {
      get: {
        summary: 'Compute multi-day calendar availability slots for a service',
        parameters: [
          { name: 'startDate', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'days', in: 'query', schema: { type: 'integer', default: 7 } },
          { name: 'serviceId', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'staffId', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Calendar slot matrix' } },
      },
    },
    '/staff': {
      get: { summary: 'List tenant staff', responses: { '200': { description: 'Staff list' } } },
      post: {
        summary: 'Create staff member (TENANT_ADMIN only)',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/StaffInput' } } } },
        responses: { '201': { description: 'Created staff' } },
      },
    },
    '/staff/{id}': {
      get: { summary: 'Get staff member detail', responses: { '200': { description: 'Staff detail' } } },
      put: { summary: 'Update staff member (TENANT_ADMIN only)', responses: { '200': { description: 'Updated staff' } } },
    },
    '/staff/{id}/availability': {
      get: { summary: 'Get recurring weekly working & break windows for staff member', responses: { '200': { description: 'Availability windows' } } },
      post: { summary: 'Add a single availability/break window (TENANT_ADMIN only)', responses: { '201': { description: 'Updated windows' } } },
      put: {
        summary: 'Replace full weekly availability schedule (TENANT_ADMIN only)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { windows: { type: 'array', items: { $ref: '#/components/schemas/AvailabilityWindow' } } },
              },
            },
          },
        },
        responses: { '200': { description: 'Replaced windows' }, '422': { description: 'Overlapping windows rejected' } },
      },
    },
    '/bookings': {
      get: {
        summary: 'List bookings (filterable by from, to, serviceId, staffId, status)',
        responses: { '200': { description: 'Bookings list' } },
      },
      post: {
        summary: 'Create booking with server-side re-validation & serialized transaction lock',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateBookingInput' } } } },
        responses: {
          '201': { description: 'Booking confirmed' },
          '409': { description: 'Overlapping booking conflict' },
          '422': { description: 'Staff ineligible (hours/break/assignment/inactive)' },
        },
      },
    },
    '/bookings/{id}': {
      get: { summary: 'Get booking details', responses: { '200': { description: 'Booking detail' } } },
    },
    '/bookings/{id}/cancel': {
      post: { summary: 'Cancel booking and release slot availability', responses: { '200': { description: 'Booking cancelled' } } },
    },
    '/bookings/{id}/complete': {
      post: { summary: 'Mark booking completed', responses: { '200': { description: 'Booking completed' } } },
    },
  },
};

export function renderApiDocsHtml(): string {
  const escapedJson = JSON.stringify(OPENAPI_SPEC, null, 2)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PawSync API Documentation (OpenAPI 3.0)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    header { background: #0f172a; color: #fff; padding: 20px 32px; display: flex; justify-content: space-between; align-items: center; }
    main { max-width: 1080px; margin: 32px auto; padding: 0 24px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin-bottom: 16px; }
    .endpoint { display: flex; gap: 12px; align-items: center; font-family: monospace; font-size: 14px; }
    .method { padding: 3px 8px; border-radius: 4px; font-weight: 700; font-size: 12px; }
    .GET { background: #dbeafe; color: #1e40af; }
    .POST { background: #dcfce7; color: #166534; }
    .PUT { background: #fef3c7; color: #92400e; }
    .DELETE { background: #fee2e2; color: #991b1b; }
    pre { background: #0f172a; color: #e2e8f0; padding: 16px; border-radius: 8px; overflow-x: auto; font-size: 12px; line-height: 1.5; }
    a { color: #93c5fd; text-decoration: none; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1 style="margin:0;font-size:20px;">PawSync API Reference</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">OpenAPI 3.0.3 · Bearer OIDC Auth · Server-Enforced Multi-Tenancy</p>
    </div>
    <div>
      <a href="/api/openapi.json">Download openapi.json</a>
    </div>
  </header>
  <main>
    <div class="card">
      <h2 style="margin-top:0;font-size:16px;">Endpoints</h2>
      ${Object.entries(OPENAPI_SPEC.paths)
        .flatMap(([path, methods]) =>
          Object.entries(methods).map(
            ([method, def]) => `
            <div style="padding:10px 0;border-bottom:1px solid #f1f5f9;">
              <div class="endpoint">
                <span class="method ${method.toUpperCase()}">${method.toUpperCase()}</span>
                <strong>/api${path}</strong>
                <span style="color:#64748b;font-family:system-ui;">— ${(def as { summary: string }).summary}</span>
              </div>
            </div>`
          )
        )
        .join('')}
    </div>
    <div class="card">
      <h2 style="margin-top:0;font-size:16px;">OpenAPI 3.0.3 Specification</h2>
      <pre>${escapedJson}</pre>
    </div>
  </main>
</body>
</html>`;
}
