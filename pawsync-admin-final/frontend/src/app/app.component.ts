import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './services/auth.service';
import { ApiService } from './services/api.service';
import {
  ActiveTab,
  BookingDto,
  ServiceDto,
  StaffDto,
} from './models/domain.models';
import { LoginComponent } from './components/login.component';
import {
  ServicesCalendarComponent,
  SlotBookRequest,
} from './components/services-calendar.component';
import { StaffAvailabilityComponent } from './components/staff-availability.component';
import { DashboardComponent } from './components/dashboard.component';
import { ServicesComponent } from './components/services.component';
import { StaffComponent } from './components/staff.component';
import { BookingsComponent } from './components/bookings.component';
import { CreateBookingModalComponent } from './components/create-booking-modal.component';
import { BookingDetailModalComponent } from './components/booking-detail-modal.component';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'calendar', label: 'Services Calendar' },
  { id: 'staff-availability', label: 'Staff Availability' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'services', label: 'Services' },
  { id: 'staff', label: 'Staff' },
  { id: 'bookings', label: 'Bookings' },
];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    FormsModule,
    LoginComponent,
    ServicesCalendarComponent,
    StaffAvailabilityComponent,
    DashboardComponent,
    ServicesComponent,
    StaffComponent,
    BookingsComponent,
    CreateBookingModalComponent,
    BookingDetailModalComponent,
  ],
  template: `
    @if (auth.loading() && !auth.user()) {
      <div class="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying OIDC session…
      </div>
    } @else if (!auth.user()) {
      <app-login />
    } @else {
      <div class="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
        <!-- Left Sidebar -->
        <aside class="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
          <div>
            <div class="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
              <div class="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center font-semibold text-sm">
                PS
              </div>
              <div class="min-w-0">
                <div class="font-semibold text-sm text-slate-900 truncate">PawSync</div>
                <div class="text-xs text-slate-500 truncate">{{ auth.user()!.tenantName }}</div>
              </div>
            </div>

            <nav class="p-3 flex lg:flex-col gap-1 overflow-x-auto">
              @for (item of navItems; track item.id) {
                <button
                  type="button"
                  (click)="activeTab.set(item.id)"
                  [class]="activeTab() === item.id
                    ? 'text-left px-3 py-2 rounded-lg bg-teal-50 text-teal-800 font-semibold text-sm whitespace-nowrap cursor-pointer'
                    : 'text-left px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium text-sm whitespace-nowrap cursor-pointer'"
                >
                  {{ item.label }}
                </button>
              }
            </nav>
          </div>

          <div class="p-4 border-t border-slate-200 hidden lg:block space-y-2">
            <div class="text-xs font-semibold text-slate-800 truncate">{{ auth.user()!.name }}</div>
            <div class="text-[11px] font-mono text-slate-500 truncate">{{ auth.user()!.email }}</div>
            <div class="text-[11px] text-slate-500">
              {{ auth.user()!.role }} · {{ auth.user()!.tenantTimezone }}
            </div>
          </div>
        </aside>

        <!-- Main Workspace -->
        <div class="flex-1 min-w-0 flex flex-col">
          <!-- 3-Zone Top Header -->
          <header class="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 class="text-lg font-semibold text-slate-900 tracking-tight">
                {{ pageTitle() }}
              </h1>
              <p class="text-xs text-slate-500">
                {{ auth.user()!.tenantName }} · {{ auth.user()!.tenantTimezone }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
             <div class="text-xs font-semibold text-slate-800 truncate">{{ auth.user()!.name }}</div>
            <div class="text-[11px] font-mono text-slate-500 truncate">{{ auth.user()!.email }}</div>
            

              <button
                type="button"
                (click)="auth.signOut()"
                class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </header>

          <main class="flex-1 p-6 max-w-7xl w-full mx-auto">
            @if (loadingCatalog()) {
              <div class="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                Loading tenant catalog…
              </div>
            } @else {
              @switch (activeTab()) {
                @case ('calendar') {
                  <app-services-calendar
                    [tenantId]="auth.user()!.tenantId"
                    [tenantTimezone]="auth.user()!.tenantTimezone"
                    [services]="services()"
                    [staff]="staff()"
                    [refreshTick]="refreshTick()"
                    (bookSlot)="slotBookRequest.set($event)"
                    (selectBooking)="selectedBooking.set($event)"
                  />
                }
                @case ('staff-availability') {
                  <app-staff-availability
                    [tenantId]="auth.user()!.tenantId"
                    [tenantTimezone]="auth.user()!.tenantTimezone"
                    [staff]="staff()"
                    [refreshTick]="refreshTick()"
                    (selectBooking)="selectedBooking.set($event)"
                  />
                }
                @case ('dashboard') {
                  <app-dashboard
                    [tenantId]="auth.user()!.tenantId"
                    [tenantTimezone]="auth.user()!.tenantTimezone"
                    [refreshTick]="refreshTick()"
                    (selectBooking)="selectedBooking.set($event)"
                    (openCalendar)="activeTab.set('calendar')"
                  />
                }
                @case ('services') {
                  <app-services
                    [services]="services()"
                    [staff]="staff()"
                    [isAdmin]="auth.isAdmin()"
                    (changed)="reloadAll()"
                  />
                }
                @case ('staff') {
                  <app-staff
                    [staff]="staff()"
                    [services]="services()"
                    [isAdmin]="auth.isAdmin()"
                    (changed)="reloadAll()"
                  />
                }
                @case ('bookings') {
                  <app-bookings
                    [tenantId]="auth.user()!.tenantId"
                    [tenantTimezone]="auth.user()!.tenantTimezone"
                    [services]="services()"
                    [staff]="staff()"
                    [refreshTick]="refreshTick()"
                    (selectBooking)="selectedBooking.set($event)"
                  />
                }
              }
            }
          </main>
        </div>
      </div>

      @if (slotBookRequest(); as req) {
        <app-create-booking-modal
          [initialServiceId]="req.serviceId"
          [initialStaffId]="req.staffId"
          [initialStartAt]="req.startAt"
          [services]="services()"
          [tenantTimezone]="auth.user()!.tenantTimezone"
          (closed)="slotBookRequest.set(null)"
          (created)="onBookingCreated()"
        />
      }

      @if (selectedBooking(); as bk) {
        <app-booking-detail-modal
          [booking]="bk"
          [tenantTimezone]="auth.user()!.tenantTimezone"
          (closed)="selectedBooking.set(null)"
          (updated)="onBookingUpdated()"
        />
      }
    }
  `,
})
export class AppComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  protected readonly navItems = NAV_ITEMS;
  protected readonly activeTab = signal<ActiveTab>('calendar');
  protected readonly services = signal<ServiceDto[]>([]);
  protected readonly staff = signal<StaffDto[]>([]);
  protected readonly loadingCatalog = signal<boolean>(false);
  protected readonly refreshTick = signal<number>(0);

  protected readonly slotBookRequest = signal<SlotBookRequest | null>(null);
  protected readonly selectedBooking = signal<BookingDto | null>(null);

  protected readonly pageTitle = computed(
    () => NAV_ITEMS.find((n) => n.id === this.activeTab())?.label ?? 'PawSync'
  );

  private loadedForKey = '';

  constructor() {
    effect(() => {
      const current = this.auth.user();
      if (!current) {
        this.loadedForKey = '';
        this.services.set([]);
        this.staff.set([]);
        this.slotBookRequest.set(null);
        this.selectedBooking.set(null);
        return;
      }
      const key = `${current.tenantId}:${current.userId}`;
      if (this.loadedForKey !== key) {
        this.loadedForKey = key;
        void this.loadCatalog();
      }
    });
  }

  async ngOnInit(): Promise<void> {
    await this.auth.initialize();
  }

  async switchAccount(email: string): Promise<void> {
    // Clear previous tenant state immediately before exchanging token
    this.loadedForKey = '';
    this.services.set([]);
    this.staff.set([]);
    this.slotBookRequest.set(null);
    this.selectedBooking.set(null);
    await this.auth.signInWithDirectoryEmail(email);
  }

  async reloadAll(): Promise<void> {
    await this.loadCatalog();
    this.refreshTick.update((n) => n + 1);
  }

  protected onBookingCreated(): void {
    this.slotBookRequest.set(null);
    this.refreshTick.update((n) => n + 1);
  }

  protected onBookingUpdated(): void {
    this.selectedBooking.set(null);
    this.refreshTick.update((n) => n + 1);
  }

  private async loadCatalog(): Promise<void> {
    if (!this.auth.isAuthenticated()) return;
    this.loadingCatalog.set(true);
    try {
      const [svcList, staffList] = await Promise.all([
        this.api.listServices(),
        this.api.listStaff(),
      ]);
      this.services.set(svcList);
      this.staff.set(staffList);
      this.refreshTick.update((n) => n + 1);
    } finally {
      this.loadingCatalog.set(false);
    }
  }
}
