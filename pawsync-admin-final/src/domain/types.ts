export type Role = 'TENANT_ADMIN' | 'STAFF';

export type EntityStatus = 'ACTIVE' | 'INACTIVE';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';

export type AvailabilityType = 'AVAILABLE' | 'BREAK';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  createdAt: string;
}

export interface User {
  id: string;
  tenantId: string;
  oktaSubject: string;
  email: string;
  name: string;
  role: Role;
  status: EntityStatus;
  createdAt: string;
}

export interface AuthenticatedContext {
  userId: string;
  tenantId: string;
  tenantName: string;
  tenantTimezone: string;
  role: Role;
  email: string;
  name: string;
  oktaSubject: string;
}

export interface Service {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  category: string;
  durationMinutes: number;
  price: number;
  status: EntityStatus;
  assignedStaffIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Staff {
  id: string;
  tenantId: string;
  userId: string | null;
  name: string;
  email: string;
  phone: string | null;
  roleTitle: string;
  status: EntityStatus;
  assignedServiceIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffAvailability {
  id: string;
  tenantId: string;
  staffId: string;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
  startTime: string; // HH:mm in tenant timezone
  endTime: string; // HH:mm in tenant timezone
  type: AvailabilityType;
}

export interface Booking {
  id: string;
  tenantId: string;
  serviceId: string;
  staffId: string;
  startAt: string; // UTC ISO-8601
  endAt: string; // UTC ISO-8601 (derived: startAt + service duration)
  status: BookingStatus;
  customerName: string;
  customerPhone: string | null;
  petName: string | null;
  petBreed: string | null;
  notes: string | null;
  cancellationReason: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  serviceName?: string;
  serviceCategory?: string;
  serviceDurationMinutes?: number;
  servicePrice?: number;
  staffName?: string;
  staffRoleTitle?: string;
}

export interface AvailabilitySlotSummary {
  startAt: string;
  endAt: string;
  localDate: string;
  localTime: string;
  eligibleStaff: Array<{
    id: string;
    name: string;
    roleTitle: string;
  }>;
  bookedCount: number;
  isWithinAnyWorkingHours: boolean;
  isBreakForFilteredStaff: boolean;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
