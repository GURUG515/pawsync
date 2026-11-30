import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services/api.service';
import {
  BookingDto,
  CalendarDaySlots,
  ServiceDto,
  SlotSummaryDto,
  StaffDto,
} from '../models/domain.models';
import {
  addDaysToDateStr,
  format12hTime,
  formatCurrency,
  formatDuration,
  formatShortDate,
  getTenantLocalDateStr,
  getTenantLocalTimeStr,
  getWeekStartDateStr,
} from '../utils/timezone.util';

export interface SlotBookRequest {
  serviceId: string;
  staffId?: string;
  startAt: string;
}

@Component({
  selector: 'app-services-calendar',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <!-- Top Control Bar -->
      <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="shiftRange(-1)"
            class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            ← Prev
          </button>
          <button
            type="button"
            (click)="goToday()"
            class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            (click)="shiftRange(1)"
            class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Next →
          </button>
          <span class="ml-2 text-sm font-semibold text-slate-900 tabular-nums">
            {{ rangeTitle() }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <select
            [ngModel]="selectedServiceId()"
            (ngModelChange)="selectedServiceId.set($event)"
            aria-label="Filter by service"
            class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            @for (svc of activeServices(); track svc.id) {
              <option [value]="svc.id">
                {{ svc.name }} ({{ formatDur(svc.durationMinutes) }} · {{ formatPrice(svc.price) }})
              </option>
            }
          </select>

          <select
            [ngModel]="selectedStaffId()"
            (ngModelChange)="selectedStaffId.set($event)"
            aria-label="Filter by staff"
            class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="">All Assigned Staff</option>
            @for (st of activeStaff(); track st.id) {
              <option [value]="st.id">{{ st.name }} — {{ st.roleTitle }}</option>
            }
          </select>

          <div class="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              (click)="viewMode.set('week')"
              [class]="viewMode() === 'week'
                ? 'px-3 py-1 rounded-md bg-white shadow-xs text-xs font-semibold text-slate-900 cursor-pointer'
                : 'px-3 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer'"
            >
              Week
            </button>
            <button
              type="button"
              (click)="viewMode.set('day')"
              [class]="viewMode() === 'day'
                ? 'px-3 py-1 rounded-md bg-white shadow-xs text-xs font-semibold text-slate-900 cursor-pointer'
                : 'px-3 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer'"
            >
              Day
            </button>
          </div>
        </div>
      </div>

      <!-- Legend -->
      <div class="flex flex-wrap items-center gap-4 text-xs text-slate-600 px-1">
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded border border-teal-200 bg-teal-50 inline-block"></span>
          Available Slot (click to book)
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded border border-indigo-200 bg-indigo-50 inline-block"></span>
          Booked Appointment
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded border border-amber-200 break-hatch inline-block"></span>
          Staff Break
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded border border-slate-200 off-hatch inline-block"></span>
          Outside Working Hours
        </span>
      </div>

      @if (activeServices().length === 0) {
        <div class="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No active services configured for this tenant yet.
        </div>
      } @else if (loading()) {
        <div class="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Calculating live slot availability…
        </div>
      } @else {
        <!-- Calendar Grid -->
        <div class="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table
            [class]="viewMode() === 'week'
              ? 'w-full border-collapse min-w-[920px] table-fixed'
              : 'w-full border-collapse min-w-[540px]'"
          >
            <thead>
              <tr class="border-b border-slate-200 bg-slate-50">
                <th class="w-20 px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Time
                </th>
                @for (day of days(); track day.dateStr) {
                  <th class="px-2.5 py-2.5 text-left border-l border-slate-200">
                    <div class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {{ shortDate(day.dateStr).weekday }}
                    </div>
                    <div
                      [class]="day.dateStr === todayStr()
                        ? 'text-sm font-semibold text-teal-700 tabular-nums'
                        : 'text-sm font-semibold text-slate-900 tabular-nums'"
                    >
                      {{ shortDate(day.dateStr).label }}
                    </div>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (time of timeRows(); track time; let rowIdx = $index) {
                <tr class="border-b border-slate-100 last:border-b-0">
                  <td class="px-3 py-2 text-xs font-mono text-slate-500 align-top whitespace-nowrap tabular-nums">
                    {{ format12h(time) }}
                  </td>
                  @for (day of days(); track day.dateStr) {
                    <td class="p-1.5 border-l border-slate-200 align-top">
                      @if (slotAt(day, rowIdx); as slot) {
                        <div class="space-y-1">
                          @for (bk of bookingsStartingAt(day.dateStr, slot.localTime); track bk.id) {
                            <button
                              type="button"
                              (click)="selectBooking.emit(bk)"
                              class="w-full text-left rounded-lg border border-indigo-200 bg-indigo-50/90 hover:bg-indigo-100/80 px-2 py-1.5 transition cursor-pointer"
                            >
                              <div class="text-xs font-semibold text-indigo-950 truncate">
                                {{ bk.petName || bk.customerName }} · {{ bk.serviceName }}
                              </div>
                              <div class="text-[11px] text-indigo-700 truncate">
                                {{ bk.staffName }} · {{ bk.customerName }}
                              </div>
                            </button>
                          }

                          @if (slot.eligibleStaff.length > 0) {
                            <button
                              type="button"
                              (click)="onClickSlot(slot)"
                              class="w-full text-left rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/80 px-2 py-1.5 transition cursor-pointer"
                            >
                              <div class="flex items-center justify-between gap-1">
                                <span class="text-[11px] font-semibold text-teal-800">Book Slot</span>
                                <span class="text-[11px] font-mono text-teal-700 tabular-nums">
                                  {{ slot.eligibleStaff.length }} avail
                                </span>
                              </div>
                              <div class="text-[11px] text-teal-700 truncate mt-0.5">
                                {{ staffNamesSummary(slot) }}
                              </div>
                            </button>
                          } @else if (bookingsStartingAt(day.dateStr, slot.localTime).length === 0) {
                            @if (slot.isBreakForFilteredStaff) {
                              <div class="h-10 rounded-lg border border-amber-200/80 break-hatch px-2 flex items-center text-[11px] text-amber-800">
                                Break
                              </div>
                            } @else if (slot.isWithinAnyWorkingHours) {
                              <div class="h-10 rounded-lg border border-slate-200 bg-slate-50 px-2 flex items-center text-[11px] text-slate-400">
                                Busy / short
                              </div>
                            } @else {
                              <div class="h-10 rounded-lg border border-slate-100 off-hatch px-2 flex items-center text-[11px] text-slate-400">
                                Off
                              </div>
                            }
                          }
                        </div>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class ServicesCalendarComponent {
  private readonly api = inject(ApiService);

  readonly tenantId = input.required<string>();
  readonly tenantTimezone = input.required<string>();
  readonly services = input.required<ServiceDto[]>();
  readonly staff = input.required<StaffDto[]>();
  readonly refreshTick = input<number>(0);

  readonly bookSlot = output<SlotBookRequest>();
  readonly selectBooking = output<BookingDto>();

  protected readonly viewMode = signal<'week' | 'day'>('week');
  protected readonly anchorDate = signal<string>('');
  protected readonly selectedServiceId = signal<string>('');
  protected readonly selectedStaffId = signal<string>('');
  protected readonly days = signal<CalendarDaySlots[]>([]);
  protected readonly bookings = signal<BookingDto[]>([]);
  protected readonly loading = signal<boolean>(false);

  protected readonly activeServices = computed(() =>
    this.services().filter((s) => s.status === 'ACTIVE')
  );
  protected readonly activeStaff = computed(() =>
    this.staff().filter((s) => s.status === 'ACTIVE')
  );

  protected readonly todayStr = computed(() =>
    getTenantLocalDateStr(new Date().toISOString(), this.tenantTimezone())
  );

  protected readonly timeRows = computed(() => {
    const first = this.days()[0];
    return first ? first.slots.map((s) => s.localTime) : [];
  });

  protected readonly rangeTitle = computed(() => {
    const d = this.days();
    if (d.length === 0) return '';
    if (d.length === 1) {
      const s = formatShortDate(d[0].dateStr);
      return `${s.weekday}, ${s.label}`;
    }
    const start = formatShortDate(d[0].dateStr);
    const end = formatShortDate(d[d.length - 1].dateStr);
    return `${start.label} – ${end.label}`;
  });

  constructor() {
    // Initialize anchorDate & default service safely for the active tenant
    effect(() => {
      const tz = this.tenantTimezone();
      if (!this.anchorDate() && tz) {
        this.anchorDate.set(getTenantLocalDateStr(new Date().toISOString(), tz));
      }
    });

    effect(() => {
      const active = this.activeServices();
      const tid = this.tenantId();
      const current = this.selectedServiceId();
      const valid = active.some((s) => s.id === current && s.tenantId === tid);
      if (!valid) {
        this.selectedServiceId.set(active[0]?.id ?? '');
      }
    });

    effect(() => {
      const tid = this.tenantId();
      const svcId = this.selectedServiceId();
      const staffId = this.selectedStaffId();
      const mode = this.viewMode();
      const anchor = this.anchorDate();
      const tz = this.tenantTimezone();
      const _tick = this.refreshTick();
      const svc = this.activeServices().find((s) => s.id === svcId && s.tenantId === tid);
      if (!svc || !anchor || !tz) {
        this.days.set([]);
        return;
      }
      void this.loadCalendar(svcId, staffId, mode, anchor, tz);
    });
  }

  private async loadCalendar(
    serviceId: string,
    staffId: string,
    mode: 'week' | 'day',
    anchor: string,
    tz: string
  ): Promise<void> {
    this.loading.set(true);
    try {
      const startDate = mode === 'week' ? getWeekStartDateStr(anchor) : anchor;
      const numDays = mode === 'week' ? 7 : 1;
      const [slotsRes, bkList] = await Promise.all([
        this.api.getCalendarSlots({
          startDate,
          days: numDays,
          serviceId,
          staffId: staffId || undefined,
        }),
        this.api.listBookings({
          staffId: staffId || undefined,
        }),
      ]);
      this.days.set(slotsRes.days);
      this.bookings.set(bkList.filter((b) => b.status !== 'CANCELLED'));
      void tz;
    } finally {
      this.loading.set(false);
    }
  }

  protected shiftRange(direction: number): void {
    const delta = this.viewMode() === 'week' ? direction * 7 : direction;
    this.anchorDate.update((d) => addDaysToDateStr(d || this.todayStr(), delta));
  }

  protected goToday(): void {
    this.anchorDate.set(this.todayStr());
  }

  protected shortDate(dateStr: string): { weekday: string; label: string } {
    return formatShortDate(dateStr);
  }

  protected format12h(hhmm: string): string {
    return format12hTime(hhmm);
  }

  protected formatDur(m: number): string {
    return formatDuration(m);
  }

  protected formatPrice(p: number): string {
    return formatCurrency(p);
  }

  protected slotAt(day: CalendarDaySlots, idx: number): SlotSummaryDto | null {
    return day.slots[idx] ?? null;
  }

  protected bookingsStartingAt(dateStr: string, localTime: string): BookingDto[] {
    const tz = this.tenantTimezone();
    return this.bookings().filter(
      (b) =>
        getTenantLocalDateStr(b.startAt, tz) === dateStr &&
        getTenantLocalTimeStr(b.startAt, tz) === localTime
    );
  }

  protected staffNamesSummary(slot: SlotSummaryDto): string {
    return slot.eligibleStaff.map((s) => s.name.split(' ')[0]).join(', ');
  }

  protected onClickSlot(slot: SlotSummaryDto): void {
    this.bookSlot.emit({
      serviceId: this.selectedServiceId(),
      staffId: this.selectedStaffId() || slot.eligibleStaff[0]?.id,
      startAt: slot.startAt,
    });
  }
}
