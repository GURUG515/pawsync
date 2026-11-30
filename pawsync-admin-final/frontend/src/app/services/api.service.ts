import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AvailableStaffForSlotResponse,
  AvailabilityWindowInput,
  BookingDto,
  BookingStatus,
  CalendarSlotsResponse,
  DashboardSummary,
  EntityStatus,
  ServiceDto,
  StaffAvailabilityDto,
  StaffDto,
} from '../models/domain.models';

export interface ServiceUpsertPayload {
  name: string;
  description?: string | null;
  category: string;
  durationMinutes: number;
  price: number;
  status?: EntityStatus;
  assignedStaffIds?: string[];
}

export interface StaffUpsertPayload {
  name: string;
  email: string;
  phone?: string | null;
  roleTitle: string;
  status?: EntityStatus;
  assignedServiceIds?: string[];
}

export interface CreateBookingPayload {
  serviceId: string;
  staffId: string;
  startAt: string;
  customerName: string;
  customerPhone?: string | null;
  petName?: string | null;
  petBreed?: string | null;
  notes?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getDashboard(): Promise<DashboardSummary> {
    return firstValueFrom(this.http.get<DashboardSummary>(`${this.base}/dashboard`));
  }

  async listServices(): Promise<ServiceDto[]> {
    const res = await firstValueFrom(
      this.http.get<{ items: ServiceDto[] }>(`${this.base}/services`)
    );
    return res.items;
  }

  createService(payload: ServiceUpsertPayload): Promise<ServiceDto> {
    return firstValueFrom(this.http.post<ServiceDto>(`${this.base}/services`, payload));
  }

  updateService(id: string, payload: Partial<ServiceUpsertPayload>): Promise<ServiceDto> {
    return firstValueFrom(this.http.put<ServiceDto>(`${this.base}/services/${id}`, payload));
  }

  deactivateService(id: string): Promise<ServiceDto> {
    return firstValueFrom(this.http.delete<ServiceDto>(`${this.base}/services/${id}`));
  }

  getAvailableStaffForSlot(serviceId: string, startAt: string): Promise<AvailableStaffForSlotResponse> {
    const params = new HttpParams().set('startAt', startAt);
    return firstValueFrom(
      this.http.get<AvailableStaffForSlotResponse>(
        `${this.base}/services/${serviceId}/available-staff`,
        { params }
      )
    );
  }

  async listStaff(): Promise<StaffDto[]> {
    const res = await firstValueFrom(
      this.http.get<{ items: StaffDto[] }>(`${this.base}/staff`)
    );
    return res.items;
  }

  createStaff(payload: StaffUpsertPayload): Promise<StaffDto> {
    return firstValueFrom(this.http.post<StaffDto>(`${this.base}/staff`, payload));
  }

  updateStaff(id: string, payload: Partial<StaffUpsertPayload>): Promise<StaffDto> {
    return firstValueFrom(this.http.put<StaffDto>(`${this.base}/staff/${id}`, payload));
  }

  async listAllAvailability(): Promise<StaffAvailabilityDto[]> {
    const res = await firstValueFrom(
      this.http.get<{ items: StaffAvailabilityDto[] }>(`${this.base}/availability`)
    );
    return res.items;
  }

  async getStaffAvailability(staffId: string): Promise<StaffAvailabilityDto[]> {
    const res = await firstValueFrom(
      this.http.get<{ items: StaffAvailabilityDto[] }>(
        `${this.base}/staff/${staffId}/availability`
      )
    );
    return res.items;
  }

  async replaceStaffAvailability(
    staffId: string,
    windows: AvailabilityWindowInput[]
  ): Promise<StaffAvailabilityDto[]> {
    const res = await firstValueFrom(
      this.http.put<{ items: StaffAvailabilityDto[] }>(
        `${this.base}/staff/${staffId}/availability`,
        { windows }
      )
    );
    return res.items;
  }

  getCalendarSlots(params: {
    startDate: string;
    days: number;
    serviceId: string;
    staffId?: string;
  }): Promise<CalendarSlotsResponse> {
    let httpParams = new HttpParams()
      .set('startDate', params.startDate)
      .set('days', String(params.days))
      .set('serviceId', params.serviceId);
    if (params.staffId) {
      httpParams = httpParams.set('staffId', params.staffId);
    }
    return firstValueFrom(
      this.http.get<CalendarSlotsResponse>(`${this.base}/calendar/slots`, {
        params: httpParams,
      })
    );
  }

  async listBookings(filters?: {
    from?: string;
    to?: string;
    serviceId?: string;
    staffId?: string;
    status?: BookingStatus;
  }): Promise<BookingDto[]> {
    let params = new HttpParams();
    if (filters?.from) params = params.set('from', filters.from);
    if (filters?.to) params = params.set('to', filters.to);
    if (filters?.serviceId) params = params.set('serviceId', filters.serviceId);
    if (filters?.staffId) params = params.set('staffId', filters.staffId);
    if (filters?.status) params = params.set('status', filters.status);

    const res = await firstValueFrom(
      this.http.get<{ items: BookingDto[] }>(`${this.base}/bookings`, { params })
    );
    return res.items;
  }

  createBooking(payload: CreateBookingPayload): Promise<BookingDto> {
    return firstValueFrom(this.http.post<BookingDto>(`${this.base}/bookings`, payload));
  }

  cancelBooking(id: string, reason?: string): Promise<BookingDto> {
    return firstValueFrom(
      this.http.post<BookingDto>(`${this.base}/bookings/${id}/cancel`, { reason })
    );
  }

  completeBooking(id: string): Promise<BookingDto> {
    return firstValueFrom(
      this.http.post<BookingDto>(`${this.base}/bookings/${id}/complete`, {})
    );
  }
}
