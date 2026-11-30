import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services/api.service';
import { BookingDto, BookingStatus, ServiceDto, StaffDto } from '../models/domain.models';
import {
  formatCurrency,
  formatFullDate,
  formatTimeRangeUtc,
  getTenantLocalDateStr,
} from '../utils/timezone.util';

@Component({
  selector: 'app-bookings',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-slate-900">Appointments &amp; Bookings</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Tenant-scoped booking history and active appointments.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            [ngModel]="filterServiceId()"
            (ngModelChange)="filterServiceId.set($event)"
            aria-label="Filter bookings by service"
            class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="">All Services</option>
            @for (svc of services(); track svc.id) {
              <option [value]="svc.id">{{ svc.name }}</option>
            }
          </select>

          <select
            [ngModel]="filterStaffId()"
            (ngModelChange)="filterStaffId.set($event)"
            aria-label="Filter bookings by staff"
            class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="">All Staff</option>
            @for (st of staff(); track st.id) {
              <option [value]="st.id">{{ st.name }}</option>
            }
          </select>

          <select
            [ngModel]="filterStatus()"
            (ngModelChange)="filterStatus.set($event)"
            aria-label="Filter bookings by status"
            class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="">All Statuses</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>
      </div>

      <div class="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table class="w-full border-collapse min-w-[740px]">
          <thead>
            <tr class="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <th class="px-4 py-3">Date &amp; Time</th>
              <th class="px-4 py-3">Service</th>
              <th class="px-4 py-3">Staff</th>
              <th class="px-4 py-3">Client &amp; Pet</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3 text-right">Rate</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-sm">
            @for (bk of bookings(); track bk.id) {
              <tr
                (click)="selectBooking.emit(bk)"
                class="hover:bg-slate-50 transition cursor-pointer"
              >
                <td class="px-4 py-3 whitespace-nowrap">
                  <div class="font-medium text-slate-900 tabular-nums">{{ localDate(bk.startAt) }}</div>
                  <div class="text-xs text-slate-500 font-mono tabular-nums">
                    {{ timeRange(bk.startAt, bk.endAt) }}
                  </div>
                </td>
                <td class="px-4 py-3">
                  <div class="font-medium text-slate-900">{{ bk.serviceName ?? '—' }}</div>
                  <div class="text-xs text-slate-500">{{ bk.serviceCategory }}</div>
                </td>
                <td class="px-4 py-3 text-slate-800">{{ bk.staffName ?? '—' }}</td>
                <td class="px-4 py-3">
                  <div class="font-medium text-slate-900">{{ bk.customerName }}</div>
                  <div class="text-xs text-slate-500">
                    {{ bk.petName || 'No pet name' }}
                    @if (bk.petBreed) {
                      <span>({{ bk.petBreed }})</span>
                    }
                  </div>
                </td>
                <td class="px-4 py-3">
                  <span
                    [class]="bk.status === 'CONFIRMED'
                      ? 'text-xs font-semibold text-teal-700'
                      : bk.status === 'COMPLETED'
                        ? 'text-xs font-semibold text-indigo-700'
                        : 'text-xs font-semibold text-rose-600'"
                  >
                    {{ bk.status }}
                  </span>
                </td>
                <td class="px-4 py-3 text-right font-mono text-slate-800 tabular-nums">
                  {{ bk.servicePrice != null ? formatPrice(bk.servicePrice) : '—' }}
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="px-4 py-10 text-center text-sm text-slate-500">
                  No matching bookings found.
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class BookingsComponent {
  private readonly api = inject(ApiService);

  readonly tenantId = input.required<string>();
  readonly tenantTimezone = input.required<string>();
  readonly services = input.required<ServiceDto[]>();
  readonly staff = input.required<StaffDto[]>();
  readonly refreshTick = input<number>(0);

  readonly selectBooking = output<BookingDto>();

  protected readonly bookings = signal<BookingDto[]>([]);
  protected readonly filterServiceId = signal<string>('');
  protected readonly filterStaffId = signal<string>('');
  protected readonly filterStatus = signal<string>('');

  constructor() {
    effect(() => {
      const _tid = this.tenantId();
      const _tick = this.refreshTick();
      const serviceId = this.filterServiceId();
      const staffId = this.filterStaffId();
      const status = this.filterStatus() as BookingStatus | '';
      void this.loadBookings(serviceId, staffId, status);
    });
  }

  private async loadBookings(
    serviceId: string,
    staffId: string,
    status: BookingStatus | ''
  ): Promise<void> {
    const list = await this.api.listBookings({
      serviceId: serviceId || undefined,
      staffId: staffId || undefined,
      status: status || undefined,
    });
    this.bookings.set(list);
  }

  protected localDate(iso: string): string {
    return formatFullDate(getTenantLocalDateStr(iso, this.tenantTimezone()));
  }

  protected timeRange(s: string, e: string): string {
    return formatTimeRangeUtc(s, e, this.tenantTimezone());
  }

  protected formatPrice(p: number): string {
    return formatCurrency(p);
  }
}
