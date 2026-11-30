import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../services/api.service';
import { BookingDto } from '../models/domain.models';
import {
  formatCurrency,
  formatDuration,
  formatFullDate,
  formatTimeRangeUtc,
  getTenantLocalDateStr,
} from '../utils/timezone.util';

@Component({
  selector: 'app-booking-detail-modal',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Booking details"
    >
      <div class="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 class="text-lg font-semibold text-slate-900">
              {{ booking().serviceName ?? 'Appointment' }}
            </h2>
            <p class="text-xs text-slate-500 mt-0.5 tabular-nums">
              {{ dateLabel() }} · {{ timeRangeLabel() }}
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

        <div class="p-6 space-y-4">
          @if (errorMsg()) {
            <div class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {{ errorMsg() }}
            </div>
          }

          <div class="grid grid-cols-2 gap-3 text-sm bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div>
              <div class="text-xs text-slate-500">Status</div>
              <div class="font-semibold text-slate-900 mt-0.5">{{ booking().status }}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">Staff Member</div>
              <div class="font-semibold text-slate-900 mt-0.5">{{ booking().staffName ?? '—' }}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">Client</div>
              <div class="font-medium text-slate-900 mt-0.5">{{ booking().customerName }}</div>
              @if (booking().customerPhone) {
                <div class="text-xs text-slate-500 tabular-nums">{{ booking().customerPhone }}</div>
              }
            </div>
            <div>
              <div class="text-xs text-slate-500">Pet</div>
              <div class="font-medium text-slate-900 mt-0.5">
                {{ booking().petName || '—' }}
                @if (booking().petBreed) {
                  <span class="text-slate-500">({{ booking().petBreed }})</span>
                }
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-500">Duration</div>
              <div class="font-medium text-slate-900 tabular-nums mt-0.5">
                {{ booking().serviceDurationMinutes ? formatDur(booking().serviceDurationMinutes!) : '—' }}
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-500">Rate</div>
              <div class="font-medium text-slate-900 tabular-nums mt-0.5">
                {{ booking().servicePrice != null ? formatPrice(booking().servicePrice!) : '—' }}
              </div>
            </div>
          </div>

          @if (booking().notes) {
            <div>
              <div class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Care Notes</div>
              <p class="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                {{ booking().notes }}
              </p>
            </div>
          }

          @if (booking().cancellationReason) {
            <div class="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              Cancellation reason: {{ booking().cancellationReason }}
            </div>
          }

          @if (booking().status === 'CONFIRMED') {
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Cancellation Reason (if cancelling)
              </label>
              <input
                type="text"
                [(ngModel)]="cancelReason"
                placeholder="Client rescheduled"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div class="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                (click)="cancel()"
                [disabled]="busy()"
                class="px-3.5 py-2 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                Cancel Booking
              </button>
              <button
                type="button"
                (click)="complete()"
                [disabled]="busy()"
                class="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                Mark Completed
              </button>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class BookingDetailModalComponent {
  private readonly api = inject(ApiService);

  readonly booking = input.required<BookingDto>();
  readonly tenantTimezone = input.required<string>();
  readonly closed = output<void>();
  readonly updated = output<BookingDto>();

  protected cancelReason = '';
  protected readonly busy = signal(false);
  protected readonly errorMsg = signal<string | null>(null);

  protected dateLabel(): string {
    return formatFullDate(getTenantLocalDateStr(this.booking().startAt, this.tenantTimezone()));
  }

  protected timeRangeLabel(): string {
    return formatTimeRangeUtc(this.booking().startAt, this.booking().endAt, this.tenantTimezone());
  }

  protected formatDur(m: number): string {
    return formatDuration(m);
  }

  protected formatPrice(p: number): string {
    return formatCurrency(p);
  }

  async cancel(): Promise<void> {
    this.busy.set(true);
    this.errorMsg.set(null);
    try {
      const res = await this.api.cancelBooking(this.booking().id, this.cancelReason.trim() || undefined);
      this.updated.emit(res);
    } catch (err) {
      this.errorMsg.set(this.readErr(err, 'Failed to cancel booking'));
    } finally {
      this.busy.set(false);
    }
  }

  async complete(): Promise<void> {
    this.busy.set(true);
    this.errorMsg.set(null);
    try {
      const res = await this.api.completeBooking(this.booking().id);
      this.updated.emit(res);
    } catch (err) {
      this.errorMsg.set(this.readErr(err, 'Failed to mark booking completed'));
    } finally {
      this.busy.set(false);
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
