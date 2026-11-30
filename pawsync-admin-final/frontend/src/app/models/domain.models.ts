export type Role = 'TENANT_ADMIN' | 'STAFF_VIEWER' | 'STAFF';
export type EntityStatus = 'ACTIVE' | 'INACTIVE';
export type BookingStatus = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
export type AvailabilityType = 'AVAILABLE' | 'BREAK';

export interface OidcAccountOption {
  oktaSubject: string;
  email: string;
  name: string;
  role: Role;
  tenantName: string;
}

export interface OidcConfigResponse {
  mode: string;
  issuer: string;
  clientId: string;
  accounts: OidcAccountOption[];
}

export interface TokenResponse {
  accessToken: string;
  expiresIn: number;
}

export interface UserContext {
  userId: string;
  tenantId: string;
  tenantName: string;
  tenantTimezone: string;
  role: Role;
  email: string;
  name: string;
  oktaSubject: string;
}

export interface ServiceDto {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  category: string;
  durationMinutes: number;
  price: number;
  status: EntityStatus;
  assignedStaffIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffDto {
  id: string;
  tenantId: string;
  userId: string | null;
  name: string;
  email: string;
  phone: string | null;
  roleTitle: string;
  status: EntityStatus;
  assignedServiceIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffAvailabilityDto {
  id: string;
  tenantId: string;
  staffId: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  type: AvailabilityType;
}

export interface AvailabilityWindowInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  type: AvailabilityType;
}

export interface BookingDto {
  id: string;
  tenantId: string;
  serviceId: string;
  staffId: string;
  startAt: string;
  endAt: string;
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
  serviceName: string | null;
  serviceCategory: string | null;
  serviceDurationMinutes: number | null;
  servicePrice: number | null;
  staffName: string | null;
  staffRoleTitle: string | null;
}

export interface SlotEligibleStaff {
  id: string;
  name: string;
  roleTitle: string;
}

export interface SlotSummaryDto {
  startAt: string;
  endAt: string;
  localDate: string;
  localTime: string;
  eligibleStaff: SlotEligibleStaff[];
  bookedCount: number;
  isWithinAnyWorkingHours: boolean;
  isBreakForFilteredStaff: boolean;
}

export interface CalendarDaySlots {
  dateStr: string;
  slots: SlotSummaryDto[];
}

export interface CalendarSlotsResponse {
  service: ServiceDto;
  days: CalendarDaySlots[];
}

export interface AvailableStaffForSlotResponse {
  service: ServiceDto;
  startAt: string;
  endAt: string;
  eligibleStaff: StaffDto[];
}

export interface DashboardSummary {
  todayLocal: string;
  tenantTimezone: string;
  stats: {
    totalBookings: number;
    todaysBookingsCount: number;
    activeStaffCount: number;
    totalStaffCount: number;
    activeServicesCount: number;
    totalServicesCount: number;
  };
  todaysBookings: BookingDto[];
  upcomingBookings: BookingDto[];
}

export type ActiveTab =
  | 'calendar'
  | 'staff-availability'
  | 'dashboard'
  | 'services'
  | 'staff'
  | 'bookings';
