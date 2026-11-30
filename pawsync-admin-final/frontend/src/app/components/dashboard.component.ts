import { Component, effect, inject, input, output, signal } from '@angular/core';
import { ApiService } from '../services/api.service';
import { BookingDto, DashboardSummary } from '../models/domain.models';
import {
  formatFullDate,
  formatTimeRangeUtc,
  getTenantLocalDateStr,
} from '../utils/timezone.util';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  template: `
    @if (loading()) {
      <div class="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        Loading workspace summary…
      </div>
    } @else {
      @if (summary(); as dash) {
        <div class="space-y-6">
          <!-- KPI Strip -->
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white border border-slate-200 rounded-xl p-4">
              <div class="text-xs font-medium text-slate-500">Total Active Bookings</div>
              <div class="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {{ dash.stats.totalBookings }}
              </div>
              <div class="text-xs text-slate-500 mt-1">Confirmed &amp; completed</div>
            </div>
            <div class="bg-white border border-slate-200 rounded-xl p-4">
              <div class="text-xs font-medium text-slate-500">Today’s Schedule</div>
              <div class="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {{ dash.stats.todaysBookingsCount }}
              </div>
              <div class="text-xs text-slate-500 mt-1 tabular-nums">{{ dash.todayLocal }}</div>
            </div>
            <div class="bg-white border border-slate-200 rounded-xl p-4">
              <div class="text-xs font-medium text-slate-500">Active Staff</div>
              <div class="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {{ dash.stats.activeStaffCount }}
                <span class="text-sm font-normal text-slate-400">/ {{ dash.stats.totalStaffCount }}</span>
              </div>
              <div class="text-xs text-slate-500 mt-1">On tenant roster</div>
            </div>
            <div class="bg-white border border-slate-200 rounded-xl p-4">
              <div class="text-xs font-medium text-slate-500">Active Services</div>
              <div class="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {{ dash.stats.activeServicesCount }}
                <span class="text-sm font-normal text-slate-400">/ {{ dash.stats.totalServicesCount }}</span>
              </div>
              <div class="text-xs text-slate-500 mt-1">Bookable catalog items</div>
            </div>
          </div>

          <!-- Two-Column Lists -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 class="text-sm font-semibold text-slate-900">Today’s Schedule</h3>
                <button
                  type="button"
                  (click)="openCalendar.emit()"
                  class="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  Open Calendar →
                </button>
              </div>
              <div class="divide-y divide-slate-100">
                @for (bk of dash.todaysBookings; track bk.id) {
                  <button
                    type="button"
                    (click)="selectBooking.emit(bk)"
                    class="w-full text-left px-5 py-3 hover:bg-slate-50 transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div class="min-w-0">
                      <div class="text-sm font-medium text-slate-900 truncate">
                        {{ bk.petName || bk.customerName }} — {{ bk.serviceName }}
                      </div>
                      <div class="text-xs text-slate-500 truncate">
                        {{ bk.staffName }} · Client: {{ bk.customerName }}
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="text-xs font-mono text-slate-800 tabular-nums">
                        {{ timeRange(bk.startAt, bk.endAt) }}
                      </div>
                      <div class="text-[11px] font-medium text-teal-700">{{ bk.status }}</div>
                    </div>
                  </button>
                } @empty {
                  <div class="px-5 py-8 text-center text-sm text-slate-500">
                    No appointments scheduled for today yet.
                  </div>
                }
              </div>
            </div>

            <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 class="text-sm font-semibold text-slate-900">Upcoming Bookings</h3>
                <span class="text-xs text-slate-500 tabular-nums">{{ dash.tenantTimezone }}</span>
              </div>
              <div class="divide-y divide-slate-100">
                @for (bk of dash.upcomingBookings; track bk.id) {
                  <button
                    type="button"
                    (click)="selectBooking.emit(bk)"
                    class="w-full text-left px-5 py-3 hover:bg-slate-50 transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div class="min-w-0">
                      <div class="text-sm font-medium text-slate-900 truncate">
                        {{ bk.serviceName }} · {{ bk.petName || bk.customerName }}
                      </div>
                      <div class="text-xs text-slate-500 truncate">
                        {{ bk.staffName }} · {{ fullDate(bk.startAt) }}
                      </div>
                    </div>
                    <div class="text-xs font-mono text-slate-700 tabular-nums shrink-0">
                      {{ timeRange(bk.startAt, bk.endAt) }}
                    </div>
                  </button>
                } @empty {
                  <div class="px-5 py-8 text-center text-sm text-slate-500">
                    No upcoming bookings queued.
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class DashboardComponent {
  private readonly api = inject(ApiService);

  readonly tenantId = input.required<string>();
  readonly tenantTimezone = input.required<string>();
  readonly refreshTick = input<number>(0);

  readonly selectBooking = output<BookingDto>();
  readonly openCalendar = output<void>();

  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly loading = signal<boolean>(true);

  constructor() {
    effect(() => {
      const _tid = this.tenantId();
      const _tick = this.refreshTick();
      void this.load();
    });
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.summary.set(await this.api.getDashboard());
    } finally {
      this.loading.set(false);
    }
  }

  protected timeRange(startAt: string, endAt: string): string {
    return formatTimeRangeUtc(startAt, endAt, this.tenantTimezone());
  }

  protected fullDate(startAt: string): string {
    return formatFullDate(getTenantLocalDateStr(startAt, this.tenantTimezone()));
  }
}
