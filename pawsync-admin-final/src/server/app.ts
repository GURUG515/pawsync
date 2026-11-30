import type Database from 'better-sqlite3';
import express, { NextFunction, Request, Response } from 'express';
import { BookingStatus } from '../domain/types';
import { AuthService, createAuthMiddleware, requireRole } from './auth';
import { ApiError } from './errors';
import { OPENAPI_SPEC, renderApiDocsHtml } from './openapi';
import { PlatformService } from './service';

export function createApiApp(db: Database.Database) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const authService = new AuthService(db);
  const platformService = new PlatformService(db);
  const authenticate = createAuthMiddleware(authService);

  // Public health & OpenAPI documentation
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/openapi.json', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });

  app.get('/api/docs', (_req, res) => {
    res.type('html').send(renderApiDocsHtml());
  });

  // OIDC Discovery & Token endpoints
  app.get('/api/auth/oidc/config', (_req, res) => {
    res.json({
      ...authService.getConfig(),
      accounts: authService.listAvailableOidcAccounts(),
    });
  });

  app.post('/api/auth/oidc/token', async (req, res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      if (!email) {
        throw new ApiError(400, 'BAD_REQUEST', 'OIDC identity email is required');
      }
      const tokenResult = await authService.issueLocalOidcToken(email);
      res.json(tokenResult);
    } catch (err) {
      next(err);
    }
  });

  // All business endpoints below require valid OIDC Bearer token
  app.use('/api', authenticate);

  app.get('/api/me', (req, res) => {
    res.json(req.auth);
  });

  app.get('/api/dashboard', (req, res) => {
    res.json(platformService.getDashboardSummary(req.auth!));
  });

  // Services
  app.get('/api/services', (req, res) => {
    res.json({ items: platformService.listServices(req.auth!) });
  });

  app.get('/api/services/:id', (req, res) => {
    res.json(platformService.getServiceById(req.auth!, req.params.id));
  });

  app.post('/api/services', requireRole('TENANT_ADMIN'), (req, res) => {
    const created = platformService.createService(req.auth!, req.body);
    res.status(201).json(created);
  });

  app.put('/api/services/:id', requireRole('TENANT_ADMIN'), (req, res) => {
    const updated = platformService.updateService(req.auth!, req.params.id, req.body);
    res.json(updated);
  });

  app.delete('/api/services/:id', requireRole('TENANT_ADMIN'), (req, res) => {
    const deactivated = platformService.deactivateService(req.auth!, req.params.id);
    res.json(deactivated);
  });

  // Service-Staff Assignments
  app.post('/api/services/:serviceId/staff/:staffId', requireRole('TENANT_ADMIN'), (req, res) => {
    const result = platformService.assignStaffToService(
      req.auth!,
      req.params.serviceId,
      req.params.staffId
    );
    res.json(result);
  });

  app.delete('/api/services/:serviceId/staff/:staffId', requireRole('TENANT_ADMIN'), (req, res) => {
    const result = platformService.removeStaffFromService(
      req.auth!,
      req.params.serviceId,
      req.params.staffId
    );
    res.json(result);
  });

  // Availability Calculation
  app.get('/api/services/:serviceId/available-staff', (req, res) => {
    const startAt = typeof req.query.startAt === 'string' ? req.query.startAt : '';
    const result = platformService.getAvailableStaffForSlot(
      req.auth!,
      req.params.serviceId,
      startAt
    );
    res.json(result);
  });

  app.get('/api/calendar/slots', (req, res) => {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
    const days = Number(req.query.days ?? 7);
    const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : '';
    const staffId =
      typeof req.query.staffId === 'string' && req.query.staffId.trim()
        ? req.query.staffId.trim()
        : undefined;

    if (!serviceId) {
      throw new ApiError(400, 'BAD_REQUEST', 'serviceId query parameter is required');
    }
    const result = platformService.getCalendarSlots(req.auth!, {
      startDate,
      days,
      serviceId,
      staffId,
    });
    res.json(result);
  });

  // Staff
  app.get('/api/staff', (req, res) => {
    res.json({ items: platformService.listStaff(req.auth!) });
  });

  app.get('/api/staff/:id', (req, res) => {
    res.json(platformService.getStaffById(req.auth!, req.params.id));
  });

  app.post('/api/staff', requireRole('TENANT_ADMIN'), (req, res) => {
    const created = platformService.createStaff(req.auth!, req.body);
    res.status(201).json(created);
  });

  app.put('/api/staff/:id', requireRole('TENANT_ADMIN'), (req, res) => {
    const updated = platformService.updateStaff(req.auth!, req.params.id, req.body);
    res.json(updated);
  });

  // Staff Availability
  app.get('/api/availability', (req, res) => {
    res.json({ items: platformService.listAllStaffAvailability(req.auth!) });
  });

  app.get('/api/staff/:id/availability', (req, res) => {
    res.json({ items: platformService.getStaffAvailability(req.auth!, req.params.id) });
  });

  app.post('/api/staff/:id/availability', requireRole('TENANT_ADMIN'), (req, res) => {
    const updated = platformService.addStaffAvailabilityWindow(
      req.auth!,
      req.params.id,
      req.body
    );
    res.status(201).json({ items: updated });
  });

  app.put('/api/staff/:id/availability', requireRole('TENANT_ADMIN'), (req, res) => {
    const windows = req.body?.windows;
    const updated = platformService.replaceStaffAvailability(
      req.auth!,
      req.params.id,
      windows
    );
    res.json({ items: updated });
  });

  // Bookings
  app.get('/api/bookings', (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined;
    const staffId = typeof req.query.staffId === 'string' ? req.query.staffId : undefined;
    const status =
      typeof req.query.status === 'string' &&
      ['CONFIRMED', 'CANCELLED', 'COMPLETED'].includes(req.query.status)
        ? (req.query.status as BookingStatus)
        : undefined;

    res.json({
      items: platformService.listBookings(req.auth!, {
        from,
        to,
        serviceId,
        staffId,
        status,
      }),
    });
  });

  app.get('/api/bookings/:id', (req, res) => {
    res.json(platformService.getBookingById(req.auth!, req.params.id));
  });

  app.post('/api/bookings', (req, res) => {
    const booking = platformService.createBooking(req.auth!, req.body);
    res.status(201).json(booking);
  });

  app.post('/api/bookings/:id/cancel', (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const updated = platformService.cancelBooking(req.auth!, req.params.id, reason);
    res.json(updated);
  });

  app.post('/api/bookings/:id/complete', (req, res) => {
    const updated = platformService.completeBooking(req.auth!, req.params.id);
    res.json(updated);
  });

  // Unknown API route fallback
  app.use('/api', (_req, _res, next) => {
    next(new ApiError(404, 'NOT_FOUND', 'API endpoint not found'));
  });

  // Structured Error Handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) {
      res.status(err.status).json(err.toPayload());
      return;
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message,
      },
    });
  });

  return app;
}
