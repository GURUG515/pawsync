import crypto from 'crypto';
import type Database from 'better-sqlite3';
import {
  AvailabilityWindowInput,
  evaluateStaffEligibility,
  generateDaySlots,
  validateAvailabilityWindows,
} from '../domain/availability';
import { addDaysToDateStr, getLocalDateTimeParts } from '../domain/timezone';
import {
  AuthenticatedContext,
  AvailabilitySlotSummary,
  Booking,
  BookingStatus,
  EntityStatus,
  Service,
  Staff,
  StaffAvailability,
} from '../domain/types';
import { badRequest, conflict, notFound, unprocessable } from './errors';

interface ServiceRow {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  category: string;
  duration_minutes: number;
  price: number;
  status: EntityStatus;
  created_at: string;
  updated_at: string;
}

interface StaffRow {
  id: string;
  tenant_id: string;
  user_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  role_title: string;
  status: EntityStatus;
  created_at: string;
  updated_at: string;
}

interface StaffAvailabilityRow {
  id: string;
  tenant_id: string;
  staff_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  type: 'AVAILABLE' | 'BREAK';
}

interface BookingRow {
  id: string;
  tenant_id: string;
  service_id: string;
  staff_id: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  customer_name: string;
  customer_phone: string | null;
  pet_name: string | null;
  pet_breed: string | null;
  notes: string | null;
  cancellation_reason: string | null;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  service_name?: string;
  service_category?: string;
  service_duration_minutes?: number;
  service_price?: number;
  staff_name?: string;
  staff_role_title?: string;
}

function mapService(row: ServiceRow, assignedStaffIds?: string[]): Service {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    description: row.description,
    category: row.category,
    durationMinutes: row.duration_minutes,
    price: row.price,
    status: row.status,
    ...(assignedStaffIds ? { assignedStaffIds } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapStaff(row: StaffRow, assignedServiceIds?: string[]): Staff {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    roleTitle: row.role_title,
    status: row.status,
    ...(assignedServiceIds ? { assignedServiceIds } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAvailability(row: StaffAvailabilityRow): StaffAvailability {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    staffId: row.staff_id,
    dayOfWeek: row.day_of_week,
    startTime: row.start_time,
    endTime: row.end_time,
    type: row.type,
  };
}

function mapBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    serviceId: row.service_id,
    staffId: row.staff_id,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    petName: row.pet_name,
    petBreed: row.pet_breed,
    notes: row.notes,
    cancellationReason: row.cancellation_reason,
    createdByUserId: row.created_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.service_name !== undefined ? { serviceName: row.service_name } : {}),
    ...(row.service_category !== undefined ? { serviceCategory: row.service_category } : {}),
    ...(row.service_duration_minutes !== undefined
      ? { serviceDurationMinutes: row.service_duration_minutes }
      : {}),
    ...(row.service_price !== undefined ? { servicePrice: row.service_price } : {}),
    ...(row.staff_name !== undefined ? { staffName: row.staff_name } : {}),
    ...(row.staff_role_title !== undefined ? { staffRoleTitle: row.staff_role_title } : {}),
  };
}

export class PlatformService {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  // ---------------- SERVICES ----------------

  listServices(ctx: AuthenticatedContext): Service[] {
    const rows = this.db
      .prepare('SELECT * FROM services WHERE tenant_id = ? ORDER BY status ASC, name ASC')
      .all(ctx.tenantId) as ServiceRow[];

    const assigns = this.db
      .prepare('SELECT service_id, staff_id FROM service_staff WHERE tenant_id = ?')
      .all(ctx.tenantId) as Array<{ service_id: string; staff_id: string }>;

    const byService = new Map<string, string[]>();
    for (const a of assigns) {
      const list = byService.get(a.service_id) ?? [];
      list.push(a.staff_id);
      byService.set(a.service_id, list);
    }

    return rows.map((r) => mapService(r, byService.get(r.id) ?? []));
  }

  getServiceById(ctx: AuthenticatedContext, serviceId: string): Service {
    const row = this.db
      .prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?')
      .get(serviceId, ctx.tenantId) as ServiceRow | undefined;
    if (!row) {
      throw notFound(`Service '${serviceId}' not found`);
    }
    const assigns = this.db
      .prepare('SELECT staff_id FROM service_staff WHERE tenant_id = ? AND service_id = ?')
      .all(ctx.tenantId, serviceId) as Array<{ staff_id: string }>;
    return mapService(
      row,
      assigns.map((a) => a.staff_id)
    );
  }

  createService(
    ctx: AuthenticatedContext,
    input: {
      name: string;
      description?: string | null;
      category: string;
      durationMinutes: number;
      price: number;
      status?: EntityStatus;
      assignedStaffIds?: string[];
    }
  ): Service {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const category = typeof input.category === 'string' ? input.category.trim() : '';
    const durationMinutes = Number(input.durationMinutes);
    const price = Number(input.price);
    const status: EntityStatus = input.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    if (!name) throw badRequest('Service name is required');
    if (!category) throw badRequest('Service category is required');
    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0 || durationMinutes > 720) {
      throw badRequest('durationMinutes must be a positive integer between 1 and 720');
    }
    if (!Number.isFinite(price) || price < 0) {
      throw badRequest('price must be a non-negative number');
    }

    const id = `svc_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO services (id, tenant_id, name, description, category, duration_minutes, price, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          ctx.tenantId,
          name,
          input.description?.trim() || null,
          category,
          durationMinutes,
          Math.round(price * 100) / 100,
          status,
          now,
          now
        );

      if (Array.isArray(input.assignedStaffIds)) {
        for (const staffId of new Set(input.assignedStaffIds)) {
          const staffExists = this.db
            .prepare('SELECT 1 FROM staff WHERE id = ? AND tenant_id = ?')
            .get(staffId, ctx.tenantId);
          if (!staffExists) {
            throw notFound(`Staff '${staffId}' not found`);
          }
          this.db
            .prepare(
              'INSERT OR IGNORE INTO service_staff (tenant_id, service_id, staff_id, created_at) VALUES (?, ?, ?, ?)'
            )
            .run(ctx.tenantId, id, staffId, now);
        }
      }
    });

    tx();
    return this.getServiceById(ctx, id);
  }

  updateService(
    ctx: AuthenticatedContext,
    serviceId: string,
    input: {
      name?: string;
      description?: string | null;
      category?: string;
      durationMinutes?: number;
      price?: number;
      status?: EntityStatus;
      assignedStaffIds?: string[];
    }
  ): Service {
    const existing = this.getServiceById(ctx, serviceId);
    const name = input.name !== undefined ? input.name.trim() : existing.name;
    const category = input.category !== undefined ? input.category.trim() : existing.category;
    const description =
      input.description !== undefined ? input.description?.trim() || null : existing.description;
    const durationMinutes =
      input.durationMinutes !== undefined
        ? Number(input.durationMinutes)
        : existing.durationMinutes;
    const price = input.price !== undefined ? Number(input.price) : existing.price;
    const status =
      input.status !== undefined
        ? input.status === 'INACTIVE'
          ? 'INACTIVE'
          : 'ACTIVE'
        : existing.status;

    if (!name) throw badRequest('Service name cannot be empty');
    if (!category) throw badRequest('Service category cannot be empty');
    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0 || durationMinutes > 720) {
      throw badRequest('durationMinutes must be a positive integer between 1 and 720');
    }
    if (!Number.isFinite(price) || price < 0) {
      throw badRequest('price must be a non-negative number');
    }

    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE services
           SET name = ?, description = ?, category = ?, duration_minutes = ?, price = ?, status = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(
          name,
          description,
          category,
          durationMinutes,
          Math.round(price * 100) / 100,
          status,
          now,
          serviceId,
          ctx.tenantId
        );

      if (Array.isArray(input.assignedStaffIds)) {
        this.db
          .prepare('DELETE FROM service_staff WHERE tenant_id = ? AND service_id = ?')
          .run(ctx.tenantId, serviceId);

        for (const staffId of new Set(input.assignedStaffIds)) {
          const staffExists = this.db
            .prepare('SELECT 1 FROM staff WHERE id = ? AND tenant_id = ?')
            .get(staffId, ctx.tenantId);
          if (!staffExists) {
            throw notFound(`Staff '${staffId}' not found`);
          }
          this.db
            .prepare(
              'INSERT INTO service_staff (tenant_id, service_id, staff_id, created_at) VALUES (?, ?, ?, ?)'
            )
            .run(ctx.tenantId, serviceId, staffId, now);
        }
      }
    });

    tx();
    return this.getServiceById(ctx, serviceId);
  }

  deactivateService(ctx: AuthenticatedContext, serviceId: string): Service {
    return this.updateService(ctx, serviceId, { status: 'INACTIVE' });
  }

  // ---------------- STAFF ----------------

  listStaff(ctx: AuthenticatedContext): Staff[] {
    const rows = this.db
      .prepare('SELECT * FROM staff WHERE tenant_id = ? ORDER BY status ASC, name ASC')
      .all(ctx.tenantId) as StaffRow[];

    const assigns = this.db
      .prepare('SELECT staff_id, service_id FROM service_staff WHERE tenant_id = ?')
      .all(ctx.tenantId) as Array<{ staff_id: string; service_id: string }>;

    const byStaff = new Map<string, string[]>();
    for (const a of assigns) {
      const list = byStaff.get(a.staff_id) ?? [];
      list.push(a.service_id);
      byStaff.set(a.staff_id, list);
    }

    return rows.map((r) => mapStaff(r, byStaff.get(r.id) ?? []));
  }

  getStaffById(ctx: AuthenticatedContext, staffId: string): Staff {
    const row = this.db
      .prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?')
      .get(staffId, ctx.tenantId) as StaffRow | undefined;
    if (!row) {
      throw notFound(`Staff member '${staffId}' not found`);
    }
    const assigns = this.db
      .prepare('SELECT service_id FROM service_staff WHERE tenant_id = ? AND staff_id = ?')
      .all(ctx.tenantId, staffId) as Array<{ service_id: string }>;
    return mapStaff(
      row,
      assigns.map((a) => a.service_id)
    );
  }

  createStaff(
    ctx: AuthenticatedContext,
    input: {
      name: string;
      email: string;
      phone?: string | null;
      roleTitle: string;
      status?: EntityStatus;
      assignedServiceIds?: string[];
    }
  ): Staff {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const roleTitle = typeof input.roleTitle === 'string' ? input.roleTitle.trim() : '';
    const status: EntityStatus = input.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    if (!name) throw badRequest('Staff name is required');
    if (!email || !email.includes('@')) throw badRequest('Valid staff email is required');
    if (!roleTitle) throw badRequest('Staff roleTitle is required');

    const dup = this.db
      .prepare('SELECT 1 FROM staff WHERE tenant_id = ? AND LOWER(email) = LOWER(?)')
      .get(ctx.tenantId, email);
    if (dup) {
      throw conflict(`Staff member with email '${email}' already exists in this business`);
    }

    const id = `stf_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO staff (id, tenant_id, user_id, name, email, phone, role_title, status, created_at, updated_at)
           VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, ctx.tenantId, name, email, input.phone?.trim() || null, roleTitle, status, now, now);

      if (Array.isArray(input.assignedServiceIds)) {
        for (const serviceId of new Set(input.assignedServiceIds)) {
          const svcExists = this.db
            .prepare('SELECT 1 FROM services WHERE id = ? AND tenant_id = ?')
            .get(serviceId, ctx.tenantId);
          if (!svcExists) {
            throw notFound(`Service '${serviceId}' not found`);
          }
          this.db
            .prepare(
              'INSERT OR IGNORE INTO service_staff (tenant_id, service_id, staff_id, created_at) VALUES (?, ?, ?, ?)'
            )
            .run(ctx.tenantId, serviceId, id, now);
        }
      }
    });

    tx();
    return this.getStaffById(ctx, id);
  }

  updateStaff(
    ctx: AuthenticatedContext,
    staffId: string,
    input: {
      name?: string;
      email?: string;
      phone?: string | null;
      roleTitle?: string;
      status?: EntityStatus;
      assignedServiceIds?: string[];
    }
  ): Staff {
    const existing = this.getStaffById(ctx, staffId);
    const name = input.name !== undefined ? input.name.trim() : existing.name;
    const email = input.email !== undefined ? input.email.trim().toLowerCase() : existing.email;
    const phone = input.phone !== undefined ? input.phone?.trim() || null : existing.phone;
    const roleTitle = input.roleTitle !== undefined ? input.roleTitle.trim() : existing.roleTitle;
    const status =
      input.status !== undefined
        ? input.status === 'INACTIVE'
          ? 'INACTIVE'
          : 'ACTIVE'
        : existing.status;

    if (!name) throw badRequest('Staff name cannot be empty');
    if (!email || !email.includes('@')) throw badRequest('Valid staff email is required');
    if (!roleTitle) throw badRequest('Staff roleTitle cannot be empty');

    const dup = this.db
      .prepare('SELECT 1 FROM staff WHERE tenant_id = ? AND LOWER(email) = LOWER(?) AND id != ?')
      .get(ctx.tenantId, email, staffId);
    if (dup) {
      throw conflict(`Another staff member with email '${email}' already exists`);
    }

    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE staff
           SET name = ?, email = ?, phone = ?, role_title = ?, status = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(name, email, phone, roleTitle, status, now, staffId, ctx.tenantId);

      if (Array.isArray(input.assignedServiceIds)) {
        this.db
          .prepare('DELETE FROM service_staff WHERE tenant_id = ? AND staff_id = ?')
          .run(ctx.tenantId, staffId);

        for (const serviceId of new Set(input.assignedServiceIds)) {
          const svcExists = this.db
            .prepare('SELECT 1 FROM services WHERE id = ? AND tenant_id = ?')
            .get(serviceId, ctx.tenantId);
          if (!svcExists) {
            throw notFound(`Service '${serviceId}' not found`);
          }
          this.db
            .prepare(
              'INSERT INTO service_staff (tenant_id, service_id, staff_id, created_at) VALUES (?, ?, ?, ?)'
            )
            .run(ctx.tenantId, serviceId, staffId, now);
        }
      }
    });

    tx();
    return this.getStaffById(ctx, staffId);
  }

  // ---------------- ASSIGNMENTS ----------------

  assignStaffToService(
    ctx: AuthenticatedContext,
    serviceId: string,
    staffId: string
  ): { serviceId: string; staffId: string } {
    this.getServiceById(ctx, serviceId);
    this.getStaffById(ctx, staffId);
    this.db
      .prepare(
        'INSERT OR IGNORE INTO service_staff (tenant_id, service_id, staff_id, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(ctx.tenantId, serviceId, staffId, new Date().toISOString());
    return { serviceId, staffId };
  }

  removeStaffFromService(
    ctx: AuthenticatedContext,
    serviceId: string,
    staffId: string
  ): { removed: boolean } {
    this.getServiceById(ctx, serviceId);
    this.getStaffById(ctx, staffId);
    const res = this.db
      .prepare(
        'DELETE FROM service_staff WHERE tenant_id = ? AND service_id = ? AND staff_id = ?'
      )
      .run(ctx.tenantId, serviceId, staffId);
    return { removed: res.changes > 0 };
  }

  // ---------------- AVAILABILITY WINDOWS ----------------

  getStaffAvailability(ctx: AuthenticatedContext, staffId: string): StaffAvailability[] {
    this.getStaffById(ctx, staffId);
    const rows = this.db
      .prepare(
        `SELECT * FROM staff_availability
         WHERE tenant_id = ? AND staff_id = ?
         ORDER BY day_of_week ASC, type ASC, start_time ASC`
      )
      .all(ctx.tenantId, staffId) as StaffAvailabilityRow[];
    return rows.map(mapAvailability);
  }

  listAllStaffAvailability(ctx: AuthenticatedContext): StaffAvailability[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM staff_availability
         WHERE tenant_id = ?
         ORDER BY staff_id ASC, day_of_week ASC, type ASC, start_time ASC`
      )
      .all(ctx.tenantId) as StaffAvailabilityRow[];
    return rows.map(mapAvailability);
  }

  replaceStaffAvailability(
    ctx: AuthenticatedContext,
    staffId: string,
    windows: AvailabilityWindowInput[]
  ): StaffAvailability[] {
    this.getStaffById(ctx, staffId);
    if (!Array.isArray(windows)) {
      throw badRequest('windows must be an array');
    }

    const validation = validateAvailabilityWindows(windows);
    if (!validation.valid) {
      throw unprocessable('INVALID_AVAILABILITY_WINDOWS', validation.error ?? 'Invalid windows');
    }

    const tx = this.db.transaction(() => {
      this.db
        .prepare('DELETE FROM staff_availability WHERE tenant_id = ? AND staff_id = ?')
        .run(ctx.tenantId, staffId);

      const insertStmt = this.db.prepare(
        `INSERT INTO staff_availability (id, tenant_id, staff_id, day_of_week, start_time, end_time, type)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      for (const w of windows) {
        insertStmt.run(
          `av_${crypto.randomUUID().slice(0, 8)}`,
          ctx.tenantId,
          staffId,
          w.dayOfWeek,
          w.startTime,
          w.endTime,
          w.type
        );
      }
    });

    tx();
    return this.getStaffAvailability(ctx, staffId);
  }

  addStaffAvailabilityWindow(
    ctx: AuthenticatedContext,
    staffId: string,
    window: AvailabilityWindowInput
  ): StaffAvailability[] {
    const existing = this.getStaffAvailability(ctx, staffId);
    const combined: AvailabilityWindowInput[] = [
      ...existing.map((e) => ({
        dayOfWeek: e.dayOfWeek,
        startTime: e.startTime,
        endTime: e.endTime,
        type: e.type,
      })),
      window,
    ];
    return this.replaceStaffAvailability(ctx, staffId, combined);
  }

  // ---------------- AVAILABILITY CALCULATION ----------------

  getAvailableStaffForSlot(
    ctx: AuthenticatedContext,
    serviceId: string,
    startAtUtc: string
  ): {
    service: Service;
    startAt: string;
    endAt: string;
    eligibleStaff: Staff[];
  } {
    const startMs = Date.parse(startAtUtc);
    if (Number.isNaN(startMs)) {
      throw badRequest('Invalid startAt ISO-8601 timestamp');
    }
    const canonicalStartAt = new Date(startMs).toISOString();
    const service = this.getServiceById(ctx, serviceId);
    const endAt = new Date(startMs + service.durationMinutes * 60_000).toISOString();

    if (service.status !== 'ACTIVE') {
      return { service, startAt: canonicalStartAt, endAt, eligibleStaff: [] };
    }

    const staffList = this.listStaff(ctx);
    const allWindows = this.listAllStaffAvailability(ctx);
    const windowsByStaff = new Map<string, StaffAvailability[]>();
    for (const w of allWindows) {
      const arr = windowsByStaff.get(w.staffId) ?? [];
      arr.push(w);
      windowsByStaff.set(w.staffId, arr);
    }

    // Fetch active bookings near that day (+/- 24h to be safe across timezones)
    const rangeFrom = new Date(startMs - 24 * 3600_000).toISOString();
    const rangeTo = new Date(startMs + 24 * 3600_000).toISOString();
    const bookings = this.listBookings(ctx, { from: rangeFrom, to: rangeTo });

    const eligibleStaff = staffList.filter((s) => {
      const res = evaluateStaffEligibility({
        tenantId: ctx.tenantId,
        staff: s,
        assignedServiceIds: s.assignedServiceIds ?? [],
        service,
        availabilityWindows: windowsByStaff.get(s.id) ?? [],
        existingBookings: bookings,
        slotStartUtc: canonicalStartAt,
        timezone: ctx.tenantTimezone,
      });
      return res.eligible;
    });

    return {
      service,
      startAt: canonicalStartAt,
      endAt,
      eligibleStaff,
    };
  }

  getCalendarSlots(
    ctx: AuthenticatedContext,
    params: {
      startDate: string; // YYYY-MM-DD in tenant timezone
      days: number;
      serviceId: string;
      staffId?: string;
    }
  ): {
    service: Service;
    days: Array<{ dateStr: string; slots: AvailabilitySlotSummary[] }>;
  } {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.startDate)) {
      throw badRequest('startDate must be YYYY-MM-DD');
    }
    const daysCount = Math.min(Math.max(params.days || 7, 1), 14);
    const service = this.getServiceById(ctx, params.serviceId);

    if (params.staffId) {
      this.getStaffById(ctx, params.staffId);
    }

    const staffList = this.listStaff(ctx);
    const assignmentsByStaff = new Map<string, string[]>();
    for (const s of staffList) {
      assignmentsByStaff.set(s.id, s.assignedServiceIds ?? []);
    }

    const allWindows = this.listAllStaffAvailability(ctx);
    const availabilityByStaff = new Map<string, StaffAvailability[]>();
    for (const w of allWindows) {
      const arr = availabilityByStaff.get(w.staffId) ?? [];
      arr.push(w);
      availabilityByStaff.set(w.staffId, arr);
    }

    // Fetch bookings covering the entire window +/- 1 day for timezone margin
    const fromUtc = new Date(Date.parse(`${params.startDate}T00:00:00.000Z`) - 24 * 3600_000).toISOString();
    const endDate = addDaysToDateStr(params.startDate, daysCount + 1);
    const toUtc = new Date(Date.parse(`${endDate}T00:00:00.000Z`) + 24 * 3600_000).toISOString();
    const bookings = this.listBookings(ctx, { from: fromUtc, to: toUtc });

    const resultDays: Array<{ dateStr: string; slots: AvailabilitySlotSummary[] }> = [];
    for (let i = 0; i < daysCount; i++) {
      const d = addDaysToDateStr(params.startDate, i);
      const slots = generateDaySlots({
        tenantId: ctx.tenantId,
        dateStr: d,
        timezone: ctx.tenantTimezone,
        service,
        staffList,
        assignmentsByStaff,
        availabilityByStaff,
        bookings,
        filteredStaffId: params.staffId,
      });
      resultDays.push({ dateStr: d, slots });
    }

    return { service, days: resultDays };
  }

  // ---------------- BOOKINGS ----------------

  listBookings(
    ctx: AuthenticatedContext,
    filters?: {
      from?: string;
      to?: string;
      serviceId?: string;
      staffId?: string;
      status?: BookingStatus;
    }
  ): Booking[] {
    const conditions: string[] = ['b.tenant_id = ?'];
    const args: unknown[] = [ctx.tenantId];

    if (filters?.from) {
      conditions.push('b.end_at > ?');
      args.push(filters.from);
    }
    if (filters?.to) {
      conditions.push('b.start_at < ?');
      args.push(filters.to);
    }
    if (filters?.serviceId) {
      conditions.push('b.service_id = ?');
      args.push(filters.serviceId);
    }
    if (filters?.staffId) {
      conditions.push('b.staff_id = ?');
      args.push(filters.staffId);
    }
    if (filters?.status) {
      conditions.push('b.status = ?');
      args.push(filters.status);
    }

    const sql = `
      SELECT b.*,
             s.name AS service_name,
             s.category AS service_category,
             s.duration_minutes AS service_duration_minutes,
             s.price AS service_price,
             st.name AS staff_name,
             st.role_title AS staff_role_title
      FROM bookings b
      JOIN services s ON s.id = b.service_id AND s.tenant_id = b.tenant_id
      JOIN staff st ON st.id = b.staff_id AND st.tenant_id = b.tenant_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY b.start_at ASC
    `;

    const rows = this.db.prepare(sql).all(...args) as BookingRow[];
    return rows.map(mapBooking);
  }

  getBookingById(ctx: AuthenticatedContext, bookingId: string): Booking {
    const row = this.db
      .prepare(
        `SELECT b.*,
                s.name AS service_name,
                s.category AS service_category,
                s.duration_minutes AS service_duration_minutes,
                s.price AS service_price,
                st.name AS staff_name,
                st.role_title AS staff_role_title
         FROM bookings b
         JOIN services s ON s.id = b.service_id AND s.tenant_id = b.tenant_id
         JOIN staff st ON st.id = b.staff_id AND st.tenant_id = b.tenant_id
         WHERE b.id = ? AND b.tenant_id = ?`
      )
      .get(bookingId, ctx.tenantId) as BookingRow | undefined;

    if (!row) {
      throw notFound(`Booking '${bookingId}' not found`);
    }
    return mapBooking(row);
  }

  /**
   * Concurrency-safe transactional booking creation.
   * Uses SQLite BEGIN IMMEDIATE write lock so concurrent requests for the same
   * staff member serialize deterministically; at most one overlapping booking succeeds.
   */
  createBooking(
    ctx: AuthenticatedContext,
    input: {
      serviceId: string;
      staffId: string;
      startAt: string;
      customerName: string;
      customerPhone?: string | null;
      petName?: string | null;
      petBreed?: string | null;
      notes?: string | null;
    }
  ): Booking {
    const customerName = typeof input.customerName === 'string' ? input.customerName.trim() : '';
    if (!customerName) {
      throw badRequest('customerName is required');
    }
    if (!input.serviceId || !input.staffId || !input.startAt) {
      throw badRequest('serviceId, staffId, and startAt are required');
    }

    const parsedStartMs = Date.parse(input.startAt);
    if (Number.isNaN(parsedStartMs)) {
      throw badRequest('Invalid startAt ISO-8601 timestamp');
    }
    const canonicalStartAt = new Date(parsedStartMs).toISOString();

    const tx = this.db.transaction(() => {
      const svcRow = this.db
        .prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?')
        .get(input.serviceId, ctx.tenantId) as ServiceRow | undefined;
      if (!svcRow) {
        throw notFound(`Service '${input.serviceId}' not found`);
      }
      if (svcRow.status !== 'ACTIVE') {
        throw unprocessable('SERVICE_INACTIVE', 'Inactive services cannot be booked');
      }

      const staffRow = this.db
        .prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?')
        .get(input.staffId, ctx.tenantId) as StaffRow | undefined;
      if (!staffRow) {
        throw notFound(`Staff member '${input.staffId}' not found`);
      }
      if (staffRow.status !== 'ACTIVE') {
        throw unprocessable('STAFF_INACTIVE', 'Inactive staff members cannot be booked');
      }

      const assignRows = this.db
        .prepare('SELECT service_id FROM service_staff WHERE tenant_id = ? AND staff_id = ?')
        .all(ctx.tenantId, input.staffId) as Array<{ service_id: string }>;
      const assignedServiceIds = assignRows.map((a) => a.service_id);

      if (!assignedServiceIds.includes(svcRow.id)) {
        throw unprocessable(
          'STAFF_NOT_ASSIGNED',
          `${staffRow.name} is not assigned to perform ${svcRow.name}`
        );
      }

      const availRows = this.db
        .prepare('SELECT * FROM staff_availability WHERE tenant_id = ? AND staff_id = ?')
        .all(ctx.tenantId, input.staffId) as StaffAvailabilityRow[];

      const existingBookingRows = this.db
        .prepare(
          `SELECT * FROM bookings
           WHERE tenant_id = ? AND staff_id = ? AND status != 'CANCELLED'`
        )
        .all(ctx.tenantId, input.staffId) as BookingRow[];

      const service = mapService(svcRow, []);
      const staff = mapStaff(staffRow, assignedServiceIds);

      const eligibility = evaluateStaffEligibility({
        tenantId: ctx.tenantId,
        staff,
        assignedServiceIds,
        service,
        availabilityWindows: availRows.map(mapAvailability),
        existingBookings: existingBookingRows.map(mapBooking),
        slotStartUtc: canonicalStartAt,
        timezone: ctx.tenantTimezone,
      });

      if (!eligibility.eligible) {
        if (eligibility.reason?.toLowerCase().includes('existing booking')) {
          throw conflict(
            `${staff.name} is already booked for an overlapping time slot`
          );
        }
        throw unprocessable(
          'SLOT_UNAVAILABLE',
          eligibility.reason ?? 'Staff member is not available for the requested slot'
        );
      }

      const endAt = new Date(parsedStartMs + service.durationMinutes * 60_000).toISOString();
      const id = `bk_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();

      this.db
        .prepare(
          `INSERT INTO bookings (
            id, tenant_id, service_id, staff_id, start_at, end_at, status,
            customer_name, customer_phone, pet_name, pet_breed, notes,
            cancellation_reason, created_by_user_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
        )
        .run(
          id,
          ctx.tenantId,
          service.id,
          staff.id,
          canonicalStartAt,
          endAt,
          customerName,
          input.customerPhone?.trim() || null,
          input.petName?.trim() || null,
          input.petBreed?.trim() || null,
          input.notes?.trim() || null,
          ctx.userId,
          now,
          now
        );

      return id;
    });

    const createdId = tx.immediate();
    return this.getBookingById(ctx, createdId);
  }

  cancelBooking(
    ctx: AuthenticatedContext,
    bookingId: string,
    reason?: string
  ): Booking {
    const existing = this.getBookingById(ctx, bookingId);
    if (existing.status === 'CANCELLED') {
      return existing;
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE bookings
         SET status = 'CANCELLED', cancellation_reason = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ?`
      )
      .run(reason?.trim() || 'Cancelled by admin', now, bookingId, ctx.tenantId);

    return this.getBookingById(ctx, bookingId);
  }

  completeBooking(ctx: AuthenticatedContext, bookingId: string): Booking {
    const existing = this.getBookingById(ctx, bookingId);
    if (existing.status === 'CANCELLED') {
      throw unprocessable('BOOKING_CANCELLED', 'Cancelled bookings cannot be marked completed');
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE bookings
         SET status = 'COMPLETED', updated_at = ?
         WHERE id = ? AND tenant_id = ?`
      )
      .run(now, bookingId, ctx.tenantId);

    return this.getBookingById(ctx, bookingId);
  }

  getDashboardSummary(ctx: AuthenticatedContext) {
    const services = this.listServices(ctx);
    const staff = this.listStaff(ctx);
    const allBookings = this.listBookings(ctx);
    const todayLocal = getLocalDateTimeParts(new Date(), ctx.tenantTimezone).dateStr;

    const activeServices = services.filter((s) => s.status === 'ACTIVE');
    const activeStaff = staff.filter((s) => s.status === 'ACTIVE');

    const todaysBookings = allBookings.filter((b) => {
      if (b.status === 'CANCELLED') return false;
      return getLocalDateTimeParts(b.startAt, ctx.tenantTimezone).dateStr === todayLocal;
    });

    const nowMs = Date.now();
    const upcomingBookings = allBookings
      .filter((b) => b.status === 'CONFIRMED' && Date.parse(b.endAt) >= nowMs)
      .slice(0, 8);

    return {
      todayLocal,
      tenantTimezone: ctx.tenantTimezone,
      stats: {
        totalBookings: allBookings.filter((b) => b.status !== 'CANCELLED').length,
        todaysBookingsCount: todaysBookings.length,
        activeStaffCount: activeStaff.length,
        totalStaffCount: staff.length,
        activeServicesCount: activeServices.length,
        totalServicesCount: services.length,
      },
      todaysBookings,
      upcomingBookings,
    };
  }
}
