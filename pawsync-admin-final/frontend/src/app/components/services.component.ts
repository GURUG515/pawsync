import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../services/api.service';
import { EntityStatus, ServiceDto, StaffDto } from '../models/domain.models';
import { formatCurrency, formatDuration } from '../utils/timezone.util';

@Component({
  selector: 'app-services',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-slate-900">Service Catalog</h2>
          <p class="text-xs text-slate-500 mt-0.5">
            Duration, pricing, and staff eligibility for this tenant.
          </p>
        </div>
        @if (isAdmin()) {
          <button
            type="button"
            (click)="openCreate()"
            class="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
          >
            + Add Service
          </button>
        }
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (svc of services(); track svc.id) {
          <div class="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-xs font-semibold uppercase tracking-wide text-teal-700">
                    {{ svc.category }}
                  </div>
                  <h3 class="text-base font-semibold text-slate-900 mt-0.5">{{ svc.name }}</h3>
                </div>
                <span
                  [class]="svc.status === 'ACTIVE'
                    ? 'text-xs font-medium text-teal-700'
                    : 'text-xs font-medium text-slate-400'"
                >
                  {{ svc.status }}
                </span>
              </div>

              @if (svc.description) {
                <p class="text-xs text-slate-600 mt-2 leading-relaxed">{{ svc.description }}</p>
              }

              <div class="mt-4 flex items-center gap-4 text-xs text-slate-700 tabular-nums">
                <span>Duration: <strong>{{ formatDur(svc.durationMinutes) }}</strong></span>
                <span>Price: <strong>{{ formatPrice(svc.price) }}</strong></span>
              </div>
              <div class="mt-2 text-xs text-slate-500">
                Assigned staff: {{ staffNamesFor(svc.assignedStaffIds) }}
              </div>
            </div>

            @if (isAdmin()) {
              <div class="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  (click)="openEdit(svc)"
                  class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Edit &amp; Staff
                </button>
                @if (svc.status === 'ACTIVE') {
                  <button
                    type="button"
                    (click)="deactivate(svc)"
                    class="px-3 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs font-medium text-rose-700 cursor-pointer"
                  >
                    Deactivate
                  </button>
                }
              </div>
            }
          </div>
        } @empty {
          <div class="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No services found for this tenant.
          </div>
        }
      </div>
    </div>

    @if (modalOpen()) {
      <div
        class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Edit service"
      >
        <div class="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 class="text-base font-semibold text-slate-900">
              {{ editingId() ? 'Edit Service' : 'New Service' }}
            </h3>
            <button
              type="button"
              (click)="modalOpen.set(false)"
              class="text-slate-500 hover:text-slate-800 text-sm font-medium px-2 py-1 cursor-pointer"
            >
              Close
            </button>
          </div>

          <form (ngSubmit)="save()" class="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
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
                  Category *
                </label>
                <input
                  type="text"
                  name="category"
                  required
                  [(ngModel)]="formCategory"
                  placeholder="Grooming"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Description
              </label>
              <textarea
                name="description"
                rows="2"
                [(ngModel)]="formDescription"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              ></textarea>
            </div>

            <div class="grid grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Duration (min)
                </label>
                <input
                  type="number"
                  name="durationMinutes"
                  min="15"
                  max="720"
                  step="15"
                  [(ngModel)]="formDuration"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Price ($)
                </label>
                <input
                  type="number"
                  name="price"
                  min="0"
                  step="0.5"
                  [(ngModel)]="formPrice"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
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
              <div class="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                Assigned Staff Members
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                @for (st of staff(); track st.id) {
                  <label class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      [checked]="isStaffAssigned(st.id)"
                      (change)="toggleStaff(st.id)"
                      class="rounded border-slate-300 text-teal-700"
                    />
                    <span class="font-medium text-slate-800">{{ st.name }}</span>
                  </label>
                }
              </div>
            </div>

            <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="modalOpen.set(false)"
                class="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                [disabled]="saving()"
                class="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                {{ saving() ? 'Saving…' : 'Save Service' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class ServicesComponent {
  private readonly api = inject(ApiService);

  readonly services = input.required<ServiceDto[]>();
  readonly staff = input.required<StaffDto[]>();
  readonly isAdmin = input.required<boolean>();
  readonly changed = output<void>();

  protected readonly modalOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly errorMsg = signal<string | null>(null);
  protected readonly assignedStaffIds = signal<string[]>([]);

  protected formName = '';
  protected formCategory = 'Grooming';
  protected formDescription = '';
  protected formDuration = 60;
  protected formPrice = 50;
  protected formStatus: EntityStatus = 'ACTIVE';

  protected formatDur(m: number): string {
    return formatDuration(m);
  }

  protected formatPrice(p: number): string {
    return formatCurrency(p);
  }

  protected staffNamesFor(ids: string[]): string {
    if (ids.length === 0) return 'None assigned';
    return ids
      .map((id) => this.staff().find((s) => s.id === id)?.name ?? id)
      .join(', ');
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.formName = '';
    this.formCategory = 'Grooming';
    this.formDescription = '';
    this.formDuration = 60;
    this.formPrice = 50;
    this.formStatus = 'ACTIVE';
    this.assignedStaffIds.set([]);
    this.errorMsg.set(null);
    this.modalOpen.set(true);
  }

  protected openEdit(svc: ServiceDto): void {
    this.editingId.set(svc.id);
    this.formName = svc.name;
    this.formCategory = svc.category;
    this.formDescription = svc.description ?? '';
    this.formDuration = svc.durationMinutes;
    this.formPrice = svc.price;
    this.formStatus = svc.status;
    this.assignedStaffIds.set([...svc.assignedStaffIds]);
    this.errorMsg.set(null);
    this.modalOpen.set(true);
  }

  protected isStaffAssigned(id: string): boolean {
    return this.assignedStaffIds().includes(id);
  }

  protected toggleStaff(id: string): void {
    this.assignedStaffIds.update((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
    );
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.errorMsg.set(null);
    try {
      const payload = {
        name: this.formName.trim(),
        category: this.formCategory.trim(),
        description: this.formDescription.trim() || null,
        durationMinutes: Number(this.formDuration),
        price: Number(this.formPrice),
        status: this.formStatus,
        assignedStaffIds: this.assignedStaffIds(),
      };
      const id = this.editingId();
      if (id) {
        await this.api.updateService(id, payload);
      } else {
        await this.api.createService(payload);
      }
      this.modalOpen.set(false);
      this.changed.emit();
    } catch (err) {
      this.errorMsg.set(this.readErr(err, 'Failed to save service'));
    } finally {
      this.saving.set(false);
    }
  }

  async deactivate(svc: ServiceDto): Promise<void> {
    await this.api.deactivateService(svc.id);
    this.changed.emit();
  }

  private readErr(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { message?: string } | null;
      return body?.message || fallback;
    }
    return err instanceof Error ? err.message : fallback;
  }
}
