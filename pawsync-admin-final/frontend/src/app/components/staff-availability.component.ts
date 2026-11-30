import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { ApiService } from '../services/api.service';
import { BookingDto, StaffAvailabilityDto, StaffDto } from '../models/domain.models';
import {
  addDaysToDateStr,
  format12hTime,
  formatFullDate,
  formatShortDate,
  formatTimeRangeUtc,
  getDayOfWeekFromDateStr,
  getTenantLocalDateStr,
  getWeekStartDateStr,
} from '../utils/timezone.util';

@Component({
  selector: 'app-staff-availability',
  standalone: true,
  template: `
    <div class="space-y-4">
      <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-slate-900">Weekly Staff Availability Matrix</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Click any staff day cell to inspect working hours, scheduled breaks, and bookings.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="shiftWeek(-7)"
            class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            ← Prev Week
          </button>
          <button
            type="button"
            (click)="goThisWeek()"
            class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            This Week
          </button>
          <button
            type="button"
            (click)="shiftWeek(7)"
            class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Next Week →
          </button>
        </div>
      </div>

      <div class="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table class="w-full border-collapse min-w-[820px]">
          <thead>
            <tr class="border-b border-slate-200 bg-slate-50">
              <th class="w-52 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Staff Member
              </th>
              @for (dateStr of weekDates(); track dateStr) {
                <th class="px-3 py-3 text-left border-l border-slate-200">
                  <div class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {{ shortDate(dateStr).weekday }}
                  </div>
                  <div class="text-sm font-semibold text-slate-900 tabular-nums">
                    {{ shortDate(dateStr).label }}
                  </div>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (st of staff(); track st.id) {
              <tr class="border-b border-slate-100 last:border-b-0">
                <td class="px-4 py-3 align-top">
                  <div class="font-semibold text-sm text-slate-900">{{ st.name }}</div>
                  <div class="text-xs text-slate-500">{{ st.roleTitle }}</div>
                  @if (st.status === 'INACTIVE') {
                    <div class="text-[11px] font-medium text-rose-600 mt-1">Inactive</div>
                  }
                </td>
                @for (dateStr of weekDates(); track dateStr) {
                  <td class="p-2 border-l border-slate-200 align-top">
                    <button
                      type="button"
                      (click)="openCell(st, dateStr)"
                      class="w-full text-left rounded-lg border border-slate-200 hover:border-teal-500 hover:bg-teal-50/30 p-2 transition cursor-pointer min-h-[72px]"
                    >
                      @if (workingWindowsFor(st.id, dateStr).length === 0) {
                        <span class="text-xs text-slate-400">Day Off</span>
                      } @else {
                        <div class="space-y-1">
                          @for (w of workingWindowsFor(st.id, dateStr); track w.id) {
                            <div class="text-xs font-medium text-teal-800 tabular-nums">
                              {{ format12h(w.startTime) }} – {{ format12h(w.endTime) }}
                            </div>
                          }
                          @for (b of breakWindowsFor(st.id, dateStr); track b.id) {
                            <div class="text-[11px] text-amber-700 tabular-nums">
                              Break: {{ format12h(b.startTime) }} – {{ format12h(b.endTime) }}
                            </div>
                          }
                          @if (dayBookingsFor(st.id, dateStr).length > 0) {
                            <div class="text-[11px] font-semibold text-indigo-700 tabular-nums pt-0.5">
                              {{ dayBookingsFor(st.id, dateStr).length }} booking(s)
                            </div>
                          }
                        </div>
                      }
                    </button>
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td colspan="8" class="px-4 py-8 text-center text-sm text-slate-500">
                  No staff members configured for this tenant.
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (selectedCell(); as cell) {
      <div
        class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Staff day details"
      >
        <div class="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 class="text-base font-semibold text-slate-900">{{ cell.staff.name }}</h3>
              <p class="text-xs text-slate-500 mt-0.5">{{ fullDate(cell.dateStr) }}</p>
            </div>
            <button
              type="button"
              (click)="selectedCell.set(null)"
              class="text-slate-500 hover:text-slate-800 text-sm font-medium px-2 py-1 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div class="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Working Hours & Breaks
              </h4>
              @if (workingWindowsFor(cell.staff.id, cell.dateStr).length === 0) {
                <p class="text-sm text-slate-500">Scheduled off on this day.</p>
              } @else {
                <div class="space-y-1.5">
                  @for (w of workingWindowsFor(cell.staff.id, cell.dateStr); track w.id) {
                    <div class="text-sm text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-1.5 tabular-nums">
                      Shift: {{ format12h(w.startTime) }} – {{ format12h(w.endTime) }}
                    </div>
                  }
                  @for (b of breakWindowsFor(cell.staff.id, cell.dateStr); track b.id) {
                    <div class="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 tabular-nums">
                      Break: {{ format12h(b.startTime) }} – {{ format12h(b.endTime) }}
                    </div>
                  }
                </div>
              }
            </div>

            <div>
              <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Bookings ({{ dayBookingsFor(cell.staff.id, cell.dateStr).length }})
              </h4>
              <div class="space-y-2">
                @for (bk of dayBookingsFor(cell.staff.id, cell.dateStr); track bk.id) {
                  <button
                    type="button"
                    (click)="selectBooking.emit(bk); selectedCell.set(null)"
                    class="w-full text-left rounded-lg border border-slate-200 hover:border-indigo-400 bg-slate-50 px-3 py-2 transition cursor-pointer"
                  >
                    <div class="flex items-center justify-between text-xs font-semibold text-slate-900">
                      <span>{{ bk.serviceName }}</span>
                      <span class="tabular-nums text-indigo-700">{{ formatRange(bk.startAt, bk.endAt) }}</span>
                    </div>
                    <div class="text-xs text-slate-600 mt-0.5">
                      {{ bk.customerName }} · Pet: {{ bk.petName || '—' }}
                    </div>
                  </button>
                } @empty {
                  <p class="text-sm text-slate-500">No bookings assigned on this date.</p>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class StaffAvailabilityComponent {
  private readonly api = inject(ApiService);

  readonly tenantId = input.required<string>();
  readonly tenantTimezone = input.required<string>();
  readonly staff = input.required<StaffDto[]>();
  readonly refreshTick = input<number>(0);

  readonly selectBooking = output<BookingDto>();

  protected readonly anchorDate = signal<string>('');
  protected readonly windows = signal<StaffAvailabilityDto[]>([]);
  protected readonly bookings = signal<BookingDto[]>([]);
  protected readonly selectedCell = signal<{ staff: StaffDto; dateStr: string } | null>(null);

  protected readonly weekDates = computed(() => {
    const tz = this.tenantTimezone();
    const base = this.anchorDate() || getTenantLocalDateStr(new Date().toISOString(), tz);
    const start = getWeekStartDateStr(base);
    return Array.from({ length: 7 }, (_, i) => addDaysToDateStr(start, i));
  });

  constructor() {
    effect(() => {
      const tz = this.tenantTimezone();
      if (!this.anchorDate() && tz) {
        this.anchorDate.set(getTenantLocalDateStr(new Date().toISOString(), tz));
      }
    });

    effect(() => {
      const _tid = this.tenantId();
      const _tick = this.refreshTick();
      void this.loadData();
    });
  }

  private async loadData(): Promise<void> {
    const [avail, bk] = await Promise.all([
      this.api.listAllAvailability(),
      this.api.listBookings(),
    ]);
    this.windows.set(avail);
    this.bookings.set(bk.filter((b) => b.status !== 'CANCELLED'));
  }

  protected shiftWeek(days: number): void {
    const tz = this.tenantTimezone();
    const current = this.anchorDate() || getTenantLocalDateStr(new Date().toISOString(), tz);
    this.anchorDate.set(addDaysToDateStr(current, days));
  }

  protected goThisWeek(): void {
    this.anchorDate.set(getTenantLocalDateStr(new Date().toISOString(), this.tenantTimezone()));
  }

  protected workingWindowsFor(staffId: string, dateStr: string): StaffAvailabilityDto[] {
    const dow = getDayOfWeekFromDateStr(dateStr);
    return this.windows().filter(
      (w) => w.staffId === staffId && w.dayOfWeek === dow && w.type === 'AVAILABLE'
    );
  }

  protected breakWindowsFor(staffId: string, dateStr: string): StaffAvailabilityDto[] {
    const dow = getDayOfWeekFromDateStr(dateStr);
    return this.windows().filter(
      (w) => w.staffId === staffId && w.dayOfWeek === dow && w.type === 'BREAK'
    );
  }

  protected dayBookingsFor(staffId: string, dateStr: string): BookingDto[] {
    const tz = this.tenantTimezone();
    return this.bookings().filter(
      (b) => b.staffId === staffId && getTenantLocalDateStr(b.startAt, tz) === dateStr
    );
  }

  protected openCell(staff: StaffDto, dateStr: string): void {
    this.selectedCell.set({ staff, dateStr });
  }

  protected shortDate(dateStr: string): { weekday: string; label: string } {
    return formatShortDate(dateStr);
  }

  protected fullDate(dateStr: string): string {
    return formatFullDate(dateStr);
  }

  protected format12h(hhmm: string): string {
    return format12hTime(hhmm);
  }

  protected formatRange(s: string, e: string): string {
    return formatTimeRangeUtc(s, e, this.tenantTimezone());
  }
}
