import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../services/api.service';
import {
  AvailabilityWindowInput,
  EntityStatus,
  ServiceDto,
  StaffDto,
} from '../models/domain.models';
import { validateAvailabilityWindowsClient } from '../utils/availability-validation.util';

interface DayScheduleRow {
  dayOfWeek: number;
  label: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
  hasBreak: boolean;
  breakStart: string;
  breakEnd: string;
}

const DAY_LABELS: Array<{ dow: number; label: string }> = [
  { dow: 1, label: 'Mon' },
  { dow: 2, label: 'Tue' },
  { dow: 3, label: 'Wed' },
  { dow: 4, label: 'Thu' },
  { dow: 5, label: 'Fri' },
  { dow: 6, label: 'Sat' },
  { dow: 0, label: 'Sun' },
];

@Component({
  selector: 'app-staff',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-slate-900">Staff Roster &amp; Schedules</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Manage team profiles, eligible services, and 7-day working hours with break windows.
          </p>
        </div>
        @if (isAdmin()) {
          <button
            type="button"
            (click)="openCreate()"
            class="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
          >
            + Add Staff Member
          </button>
        }
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (st of staff(); track st.id) {
          <div class="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h3 class="text-base font-semibold text-slate-900">{{ st.name }}</h3>
                  <div class="text-xs text-teal-700 font-medium">{{ st.roleTitle }}</div>
                </div>
                <span
                  [class]="st.status === 'ACTIVE'
                    ? 'text-xs font-medium text-teal-700'
                    : 'text-xs font-medium text-slate-400'"
                >
                  {{ st.status }}
                </span>
              </div>

              <div class="mt-3 text-xs text-slate-600 space-y-1">
                <div>{{ st.email }}</div>
                @if (st.phone) {
                  <div class="tabular-nums">{{ st.phone }}</div>
                }
              </div>

              <div class="mt-3 text-xs text-slate-500">
                Services: {{ serviceNamesFor(st.assignedServiceIds) }}
              </div>
            </div>

            @if (isAdmin()) {
              <div class="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  (click)="openEditProfile(st)"
                  class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Profile
                </button>
                <button
                  type="button"
                  (click)="openScheduleEditor(st)"
                  class="px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50/50 hover:bg-teal-50 text-xs font-medium text-teal-800 cursor-pointer"
                >
                  Weekly Schedule
                </button>
              </div>
            }
          </div>
        } @empty {
          <div class="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No staff members found.
          </div>
        }
      </div>
    </div>

    <!-- Staff Profile Modal -->
    @if (profileModalOpen()) {
      <div
        class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Edit staff profile"
      >
        <div class="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 class="text-base font-semibold text-slate-900">
              {{ editingStaffId() ? 'Edit Staff Member' : 'New Staff Member' }}
            </h3>
            <button
              type="button"
              (click)="profileModalOpen.set(false)"
              class="text-slate-500 hover:text-slate-800 text-sm font-medium px-2 py-1 cursor-pointer"
            >
              Close
            </button>
          </div>

          <form (ngSubmit)="saveProfile()" class="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
            @if (errorMsg()) {
              <div class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {{ errorMsg() }}
              </div>
            }

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Name *
                </label>
                <input
                  type="text"
                  name="name"
                  required
                  [(ngModel)]="formName"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Role Title *
                </label>
                <input
                  type="text"
                  name="roleTitle"
                  required
                  [(ngModel)]="formRoleTitle"
                  placeholder="Lead Pet Stylist"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2">
                <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  [(ngModel)]="formEmail"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Status
                </label>
                <select
                  name="status"
                  [(ngModel)]="formStatus"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Phone
              </label>
              <input
                type="text"
                name="phone"
                [(ngModel)]="formPhone"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div class="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                Assigned Services
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                @for (svc of services(); track svc.id) {
                  <label class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      [checked]="isServiceAssigned(svc.id)"
                      (change)="toggleService(svc.id)"
                      class="rounded border-slate-300 text-teal-700"
                    />
                    <span class="font-medium text-slate-800">{{ svc.name }}</span>
                  </label>
                }
              </div>
            </div>

            <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="profileModalOpen.set(false)"
                class="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                [disabled]="saving()"
                class="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                {{ saving() ? 'Saving…' : 'Save Profile' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- Weekly Schedule Modal -->
    @if (scheduleStaff(); as st) {
      <div
        class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Edit weekly schedule"
      >
        <div class="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 class="text-base font-semibold text-slate-900">Weekly Schedule — {{ st.name }}</h3>
              <p class="text-xs text-slate-500 mt-0.5">
                Configure working windows and breaks in the tenant’s local timezone.
              </p>
            </div>
            <button
              type="button"
              (click)="scheduleStaff.set(null)"
              class="text-slate-500 hover:text-slate-800 text-sm font-medium px-2 py-1 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div class="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
            @if (scheduleError()) {
              <div class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {{ scheduleError() }}
              </div>
            }

            @for (row of scheduleRows(); track row.dayOfWeek) {
              <div class="rounded-lg border border-slate-200 p-3 flex flex-wrap items-center gap-3 text-xs">
                <label class="flex items-center gap-2 w-20 font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="row.enabled" class="rounded border-slate-300" />
                  <span>{{ row.label }}</span>
                </label>

                @if (row.enabled) {
                  <div class="flex items-center gap-1.5">
                    <span class="text-slate-500">Work:</span>
                    <input
                      type="time"
                      [(ngModel)]="row.startTime"
                      class="rounded border border-slate-300 px-2 py-1 tabular-nums"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      [(ngModel)]="row.endTime"
                      class="rounded border border-slate-300 px-2 py-1 tabular-nums"
                    />
                  </div>

                  <label class="flex items-center gap-1.5 text-slate-700 cursor-pointer ml-auto">
                    <input type="checkbox" [(ngModel)]="row.hasBreak" class="rounded border-slate-300" />
                    <span>Break</span>
                  </label>

                  @if (row.hasBreak) {
                    <div class="flex items-center gap-1.5">
                      <input
                        type="time"
                        [(ngModel)]="row.breakStart"
                        class="rounded border border-slate-300 px-2 py-1 tabular-nums"
                      />
                      <span>–</span>
                      <input
                        type="time"
                        [(ngModel)]="row.breakEnd"
                        class="rounded border border-slate-300 px-2 py-1 tabular-nums"
                      />
                    </div>
                  }
                } @else {
                  <span class="text-slate-400">Off</span>
                }
              </div>
            }
          </div>

          <div class="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              (click)="scheduleStaff.set(null)"
              class="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="saveSchedule()"
              [disabled]="savingSchedule()"
              class="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
            >
              {{ savingSchedule() ? 'Saving…' : 'Save Weekly Schedule' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class StaffComponent {
  private readonly api = inject(ApiService);

  readonly staff = input.required<StaffDto[]>();
  readonly services = input.required<ServiceDto[]>();
  readonly isAdmin = input.required<boolean>();
  readonly changed = output<void>();

  protected readonly profileModalOpen = signal(false);
  protected readonly editingStaffId = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly errorMsg = signal<string | null>(null);
  protected readonly assignedServiceIds = signal<string[]>([]);

  protected formName = '';
  protected formRoleTitle = '';
  protected formEmail = '';
  protected formPhone = '';
  protected formStatus: EntityStatus = 'ACTIVE';

  protected readonly scheduleStaff = signal<StaffDto | null>(null);
  protected readonly scheduleRows = signal<DayScheduleRow[]>([]);
  protected readonly savingSchedule = signal(false);
  protected readonly scheduleError = signal<string | null>(null);

  protected serviceNamesFor(ids: string[]): string {
    if (ids.length === 0) return 'None assigned';
    return ids
      .map((id) => this.services().find((s) => s.id === id)?.name ?? id)
      .join(', ');
  }

  protected openCreate(): void {
    this.editingStaffId.set(null);
    this.formName = '';
    this.formRoleTitle = '';
    this.formEmail = '';
    this.formPhone = '';
    this.formStatus = 'ACTIVE';
    this.assignedServiceIds.set([]);
    this.errorMsg.set(null);
    this.profileModalOpen.set(true);
  }

  protected openEditProfile(st: StaffDto): void {
    this.editingStaffId.set(st.id);
    this.formName = st.name;
    this.formRoleTitle = st.roleTitle;
    this.formEmail = st.email;
    this.formPhone = st.phone ?? '';
    this.formStatus = st.status;
    this.assignedServiceIds.set([...st.assignedServiceIds]);
    this.errorMsg.set(null);
    this.profileModalOpen.set(true);
  }

  protected isServiceAssigned(id: string): boolean {
    return this.assignedServiceIds().includes(id);
  }

  protected toggleService(id: string): void {
    this.assignedServiceIds.update((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
    );
  }

  async saveProfile(): Promise<void> {
    this.saving.set(true);
    this.errorMsg.set(null);
    try {
      const payload = {
        name: this.formName.trim(),
        roleTitle: this.formRoleTitle.trim(),
        email: this.formEmail.trim(),
        phone: this.formPhone.trim() || null,
        status: this.formStatus,
        assignedServiceIds: this.assignedServiceIds(),
      };
      const id = this.editingStaffId();
      if (id) {
        await this.api.updateStaff(id, payload);
      } else {
        await this.api.createStaff(payload);
      }
      this.profileModalOpen.set(false);
      this.changed.emit();
    } catch (err) {
      this.errorMsg.set(this.readErr(err, 'Failed to save staff profile'));
    } finally {
      this.saving.set(false);
    }
  }

  async openScheduleEditor(st: StaffDto): Promise<void> {
    this.scheduleStaff.set(st);
    this.scheduleError.set(null);
    const existing = await this.api.getStaffAvailability(st.id);

    const rows: DayScheduleRow[] = DAY_LABELS.map((d) => {
      const av = existing.find((w) => w.dayOfWeek === d.dow && w.type === 'AVAILABLE');
      const br = existing.find((w) => w.dayOfWeek === d.dow && w.type === 'BREAK');
      return {
        dayOfWeek: d.dow,
        label: d.label,
        enabled: !!av,
        startTime: av?.startTime ?? '09:00',
        endTime: av?.endTime ?? '17:00',
        hasBreak: !!br,
        breakStart: br?.startTime ?? '12:00',
        breakEnd: br?.endTime ?? '13:00',
      };
    });
    this.scheduleRows.set(rows);
  }

  async saveSchedule(): Promise<void> {
    const st = this.scheduleStaff();
    if (!st) return;

    const windows: AvailabilityWindowInput[] = [];
    for (const row of this.scheduleRows()) {
      if (!row.enabled) continue;
      windows.push({
        dayOfWeek: row.dayOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        type: 'AVAILABLE',
      });
      if (row.hasBreak) {
        windows.push({
          dayOfWeek: row.dayOfWeek,
          startTime: row.breakStart,
          endTime: row.breakEnd,
          type: 'BREAK',
        });
      }
    }

    const clientErr = validateAvailabilityWindowsClient(windows);
    if (clientErr) {
      this.scheduleError.set(clientErr);
      return;
    }

    this.savingSchedule.set(true);
    this.scheduleError.set(null);
    try {
      await this.api.replaceStaffAvailability(st.id, windows);
      this.scheduleStaff.set(null);
      this.changed.emit();
    } catch (err) {
      this.scheduleError.set(this.readErr(err, 'Failed to save weekly schedule'));
    } finally {
      this.savingSchedule.set(false);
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
