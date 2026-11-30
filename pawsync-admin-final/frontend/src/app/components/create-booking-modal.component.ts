import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../services/api.service';
import { BookingDto, ServiceDto, StaffDto } from '../models/domain.models';
import {
  format12hTime,
  formatCurrency,
  formatDuration,
  formatFullDate,
  getTenantLocalDateStr,
  getTenantLocalTimeStr,
} from '../utils/timezone.util';

@Component({
  selector: 'app-create-booking-modal',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create booking"
    >
      <div class="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 class="text-lg font-semibold text-slate-900">New Appointment</h2>
            <p class="text-xs text-slate-500 mt-0.5 tabular-nums">
              {{ localDateLabel() }} · {{ localTimeLabel() }} ({{ tenantTimezone() }})
            </p>
          </div>
          <button
            type="button"
            (click)="closed.emit()"
            class="text-slate-500 hover:text-slate-800 text-sm font-medium px-2 py-1 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        <form (ngSubmit)="submit()" class="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          @if (errorMsg()) {
            <div class="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {{ errorMsg() }}
            </div>
          }

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Service
            </label>
            <select
              name="serviceId"
              [ngModel]="selectedServiceId()"
              (ngModelChange)="onServiceChanged($event)"
              class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              @for (svc of activeServices(); track svc.id) {
                <option [value]="svc.id">
                  {{ svc.name }} ({{ formatDur(svc.durationMinutes) }} · {{ formatPrice(svc.price) }})
                </option>
              }
            </select>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Eligible Staff Member
            </label>
            @if (loadingStaff()) {
              <div class="text-sm text-slate-500 py-2">Checking live availability…</div>
            } @else if (eligibleStaff().length === 0) {
              <div class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                No staff members are available for this full service duration at this slot.
              </div>
            } @else {
              <select
                name="staffId"
                [ngModel]="selectedStaffId()"
                (ngModelChange)="selectedStaffId.set($event)"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                @for (st of eligibleStaff(); track st.id) {
                  <option [value]="st.id">{{ st.name }} — {{ st.roleTitle }}</option>
                }
              </select>
            }
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Client Name *
              </label>
              <input
                type="text"
                name="customerName"
                required
                [(ngModel)]="customerName"
                placeholder="Jordan Blake"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Client Phone
              </label>
              <input
                type="text"
                name="customerPhone"
                [(ngModel)]="customerPhone"
                placeholder="(555) 010-9911"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Pet Name
              </label>
              <input
                type="text"
                name="petName"
                [(ngModel)]="petName"
                placeholder="Biscuit"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Pet Breed
              </label>
              <input
                type="text"
                name="petBreed"
                [(ngModel)]="petBreed"
                placeholder="Corgi"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Care Notes
            </label>
            <textarea
              name="notes"
              rows="2"
              [(ngModel)]="notes"
              placeholder="Sensitive skin shampoo, nail trim included"
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            ></textarea>
          </div>

          <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              (click)="closed.emit()"
              class="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              [disabled]="submitting() || eligibleStaff().length === 0 || !customerName.trim()"
              class="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
            >
              {{ submitting() ? 'Booking…' : 'Confirm Booking' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class CreateBookingModalComponent {
  private readonly api = inject(ApiService);

  readonly initialServiceId = input.required<string>();
  readonly initialStaffId = input<string | undefined>(undefined);
  readonly initialStartAt = input.required<string>();
  readonly services = input.required<ServiceDto[]>();
  readonly tenantTimezone = input.required<string>();

  readonly closed = output<void>();
  readonly created = output<BookingDto>();

  protected readonly selectedServiceId = signal<string>('');
  protected readonly selectedStaffId = signal<string>('');
  protected readonly eligibleStaff = signal<StaffDto[]>([]);
  protected readonly loadingStaff = signal<boolean>(false);
  protected readonly submitting = signal<boolean>(false);
  protected readonly errorMsg = signal<string | null>(null);

  protected customerName = '';
  protected customerPhone = '';
  protected petName = '';
  protected petBreed = '';
  protected notes = '';

  constructor() {
    effect(() => {
      const svcId = this.initialServiceId();
      const startAt = this.initialStartAt();
      if (!svcId || !startAt) return;
      this.selectedServiceId.set(svcId);
      void this.loadEligibleStaff(svcId, startAt, this.initialStaffId());
    });
  }

  protected activeServices(): ServiceDto[] {
    return this.services().filter((s) => s.status === 'ACTIVE');
  }

  protected localDateLabel(): string {
    return formatFullDate(getTenantLocalDateStr(this.initialStartAt(), this.tenantTimezone()));
  }

  protected localTimeLabel(): string {
    return format12hTime(getTenantLocalTimeStr(this.initialStartAt(), this.tenantTimezone()));
  }

  protected formatDur(m: number): string {
    return formatDuration(m);
  }

  protected formatPrice(p: number): string {
    return formatCurrency(p);
  }

  async onServiceChanged(serviceId: string): Promise<void> {
    this.selectedServiceId.set(serviceId);
    await this.loadEligibleStaff(serviceId, this.initialStartAt(), this.selectedStaffId());
  }

  private async loadEligibleStaff(
    serviceId: string,
    startAt: string,
    preferredStaffId?: string
  ): Promise<void> {
    this.loadingStaff.set(true);
    this.errorMsg.set(null);
    try {
      const res = await this.api.getAvailableStaffForSlot(serviceId, startAt);
      this.eligibleStaff.set(res.eligibleStaff);
      const preferred = res.eligibleStaff.find((s) => s.id === preferredStaffId);
      this.selectedStaffId.set(preferred?.id ?? res.eligibleStaff[0]?.id ?? '');
    } catch (err) {
      this.errorMsg.set(this.readErr(err, 'Failed to check eligible staff'));
    } finally {
      this.loadingStaff.set(false);
    }
  }

  async submit(): Promise<void> {
    if (!this.selectedServiceId() || !this.selectedStaffId() || !this.customerName.trim()) {
      return;
    }
    this.submitting.set(true);
    this.errorMsg.set(null);
    try {
      const booking = await this.api.createBooking({
        serviceId: this.selectedServiceId(),
        staffId: this.selectedStaffId(),
        startAt: this.initialStartAt(),
        customerName: this.customerName.trim(),
        customerPhone: this.customerPhone.trim() || null,
        petName: this.petName.trim() || null,
        petBreed: this.petBreed.trim() || null,
        notes: this.notes.trim() || null,
      });
      this.created.emit(booking);
    } catch (err) {
      this.errorMsg.set(this.readErr(err, 'Could not complete booking'));
    } finally {
      this.submitting.set(false);
    }
  }

  private readErr(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { message?: string } | null;
      return body?.message || fallback;
    }
    return err instanceof Error ? err.message : fallback;
  }
}
