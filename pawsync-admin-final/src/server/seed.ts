import type Database from 'better-sqlite3';
import { addDaysToDateStr, getLocalDateTimeParts, getWeekStartDateStr, localDateTimeToUtcIso } from '../domain/timezone';

export function seedDatabase(db: Database.Database, referenceDate?: Date): void {
  const existingTenants = db.prepare('SELECT COUNT(*) AS cnt FROM tenants').get() as { cnt: number };
  if (existingTenants.cnt > 0) {
    return;
  }

  const now = referenceDate ?? new Date();
  const nowIso = now.toISOString();

  const hpTz = 'America/Los_Angeles';
  const ppTz = 'America/New_York';

  const hpToday = getLocalDateTimeParts(nowIso, hpTz).dateStr;
  const hpMonday = getWeekStartDateStr(hpToday);
  const ppToday = getLocalDateTimeParts(nowIso, ppTz).dateStr;
  const ppMonday = getWeekStartDateStr(ppToday);

  const tx = db.transaction(() => {
    // 1. Tenants
    const insertTenant = db.prepare(
      'INSERT INTO tenants (id, name, slug, timezone, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    insertTenant.run('tenant_happypaws', 'Happy Paws', 'happy-paws', hpTz, nowIso);
    insertTenant.run('tenant_pawsplay', 'Paws & Play', 'paws-and-play', ppTz, nowIso);

    // 2. Users (mapped to Okta OIDC subjects)
    const insertUser = db.prepare(
      'INSERT INTO users (id, tenant_id, okta_subject, email, name, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertUser.run(
      'usr_hp_admin',
      'tenant_happypaws',
      'okta|hp-admin-01',
      'admin@happypaws.test',
      'Claire Bennett',
      'TENANT_ADMIN',
      'ACTIVE',
      nowIso
    );
    insertUser.run(
      'usr_hp_staff',
      'tenant_happypaws',
      'okta|hp-staff-01',
      'staff@happypaws.test',
      'John Smith',
      'STAFF',
      'ACTIVE',
      nowIso
    );
    insertUser.run(
      'usr_pp_admin',
      'tenant_pawsplay',
      'okta|pp-admin-01',
      'admin@pawsplay.test',
      'Marcus Vance',
      'TENANT_ADMIN',
      'ACTIVE',
      nowIso
    );

    // 3. Services
    const insertService = db.prepare(
      `INSERT INTO services (id, tenant_id, name, description, category, duration_minutes, price, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Happy Paws services
    insertService.run(
      'svc_hp_full_groom',
      'tenant_happypaws',
      'Full Grooming',
      'Complete grooming session: warm hydro-bath, blow dry, breed-specific haircut, nail trim, ear cleaning, and coat conditioning.',
      'Grooming',
      90,
      75.0,
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertService.run(
      'svc_hp_bath_dry',
      'tenant_happypaws',
      'Bath & Dry',
      'Gentle hypoallergenic wash, fluff blow-dry, brush-out, and paw balm.',
      'Grooming',
      45,
      45.0,
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertService.run(
      'svc_hp_nail_trim',
      'tenant_happypaws',
      'Nail Trim',
      'Stress-free nail clipping and dremel smoothing for dogs and cats.',
      'Grooming',
      30,
      25.0,
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertService.run(
      'svc_hp_puppy_train',
      'tenant_happypaws',
      'Puppy Training',
      'One-on-one foundational obedience, leash manners, and socialization session.',
      'Training',
      60,
      65.0,
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertService.run(
      'svc_hp_teeth_clean',
      'tenant_happypaws',
      'Teeth Cleaning',
      'Ultrasonic enzymatic dental brushing and breath freshening treatment.',
      'Wellness',
      30,
      35.0,
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertService.run(
      'svc_hp_shed_inactive',
      'tenant_happypaws',
      'Seasonal Shed Package',
      'Legacy spring deshedding treatment (archived for current season).',
      'Grooming',
      60,
      60.0,
      'INACTIVE',
      nowIso,
      nowIso
    );

    // Paws & Play services
    insertService.run(
      'svc_pp_dog_train',
      'tenant_pawsplay',
      'Dog Training',
      'Positive-reinforcement behavioral coaching and recall training.',
      'Training',
      60,
      85.0,
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertService.run(
      'svc_pp_nail_trim',
      'tenant_pawsplay',
      'Nail Trim',
      'Quick paw pad tidy and nail shaping.',
      'Grooming',
      30,
      30.0,
      'ACTIVE',
      nowIso,
      nowIso
    );

    // 4. Staff
    const insertStaff = db.prepare(
      `INSERT INTO staff (id, tenant_id, user_id, name, email, phone, role_title, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Happy Paws staff (3 active + 1 inactive)
    insertStaff.run(
      'stf_hp_john',
      'tenant_happypaws',
      'usr_hp_staff',
      'John Smith',
      'john.smith@happypaws.test',
      '(555) 210-4812',
      'Senior Groomer',
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertStaff.run(
      'stf_hp_sarah',
      'tenant_happypaws',
      null,
      'Sarah Johnson',
      'sarah.johnson@happypaws.test',
      '(555) 210-4930',
      'Master Stylist',
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertStaff.run(
      'stf_hp_mike',
      'tenant_happypaws',
      null,
      'Mike Thomas',
      'mike.thomas@happypaws.test',
      '(555) 210-5104',
      'Behavior & Care Specialist',
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertStaff.run(
      'stf_hp_laura',
      'tenant_happypaws',
      null,
      'Laura Martinez',
      'laura.martinez@happypaws.test',
      '(555) 210-5399',
      'Groomer (On Leave)',
      'INACTIVE',
      nowIso,
      nowIso
    );

    // Paws & Play staff (2 active)
    insertStaff.run(
      'stf_pp_alex',
      'tenant_pawsplay',
      null,
      'Alex Rivera',
      'alex.rivera@pawsplay.test',
      '(555) 891-2210',
      'Lead Dog Trainer',
      'ACTIVE',
      nowIso,
      nowIso
    );
    insertStaff.run(
      'stf_pp_maya',
      'tenant_pawsplay',
      null,
      'Maya Lin',
      'maya.lin@pawsplay.test',
      '(555) 891-2245',
      'Grooming Specialist',
      'ACTIVE',
      nowIso,
      nowIso
    );

    // 5. Service-Staff Assignments
    const insertAssign = db.prepare(
      'INSERT INTO service_staff (tenant_id, service_id, staff_id, created_at) VALUES (?, ?, ?, ?)'
    );
    // John: Full Grooming, Bath & Dry, Nail Trim, Teeth Cleaning
    insertAssign.run('tenant_happypaws', 'svc_hp_full_groom', 'stf_hp_john', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_bath_dry', 'stf_hp_john', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_nail_trim', 'stf_hp_john', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_teeth_clean', 'stf_hp_john', nowIso);

    // Sarah: Full Grooming, Bath & Dry, Nail Trim
    insertAssign.run('tenant_happypaws', 'svc_hp_full_groom', 'stf_hp_sarah', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_bath_dry', 'stf_hp_sarah', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_nail_trim', 'stf_hp_sarah', nowIso);

    // Mike: Puppy Training, Bath & Dry, Teeth Cleaning
    insertAssign.run('tenant_happypaws', 'svc_hp_puppy_train', 'stf_hp_mike', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_bath_dry', 'stf_hp_mike', nowIso);
    insertAssign.run('tenant_happypaws', 'svc_hp_teeth_clean', 'stf_hp_mike', nowIso);

    // Laura (Inactive): Full Grooming (must still be excluded from eligibility!)
    insertAssign.run('tenant_happypaws', 'svc_hp_full_groom', 'stf_hp_laura', nowIso);

    // Paws & Play assignments
    insertAssign.run('tenant_pawsplay', 'svc_pp_dog_train', 'stf_pp_alex', nowIso);
    insertAssign.run('tenant_pawsplay', 'svc_pp_nail_trim', 'stf_pp_maya', nowIso);
    insertAssign.run('tenant_pawsplay', 'svc_pp_nail_trim', 'stf_pp_alex', nowIso);

    // 6. Staff Availability Windows
    const insertAvail = db.prepare(
      `INSERT INTO staff_availability (id, tenant_id, staff_id, day_of_week, start_time, end_time, type)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    let avSeq = 1;
    const addAvail = (
      tenantId: string,
      staffId: string,
      dayOfWeek: number,
      startTime: string,
      endTime: string,
      type: 'AVAILABLE' | 'BREAK'
    ) => {
      insertAvail.run(`av_${avSeq++}`, tenantId, staffId, dayOfWeek, startTime, endTime, type);
    };

    // John: Mon, Tue, Thu, Fri, Sat (Wed & Sun OFF)
    for (const d of [1, 2, 5, 6]) {
      addAvail('tenant_happypaws', 'stf_hp_john', d, '09:00', '18:00', 'AVAILABLE');
      addAvail('tenant_happypaws', 'stf_hp_john', d, '13:00', '14:00', 'BREAK');
    }
    addAvail('tenant_happypaws', 'stf_hp_john', 4, '10:00', '19:00', 'AVAILABLE');
    addAvail('tenant_happypaws', 'stf_hp_john', 4, '13:30', '14:30', 'BREAK');

    // Sarah: Mon-Fri 09:00-17:30, Wed 09:00-18:00
    for (const d of [1, 2, 3, 4, 5]) {
      addAvail('tenant_happypaws', 'stf_hp_sarah', d, '09:00', '18:00', 'AVAILABLE');
      addAvail('tenant_happypaws', 'stf_hp_sarah', d, '12:30', '13:30', 'BREAK');
    }

    // Mike: Tue-Sat 08:30-17:00
    for (const d of [2, 3, 4, 5, 6]) {
      addAvail('tenant_happypaws', 'stf_hp_mike', d, '08:30', '17:00', 'AVAILABLE');
      addAvail('tenant_happypaws', 'stf_hp_mike', d, '12:00', '13:00', 'BREAK');
    }

    // Laura (Inactive): Mon-Fri 09:00-17:00
    for (const d of [1, 2, 3, 4, 5]) {
      addAvail('tenant_happypaws', 'stf_hp_laura', d, '09:00', '17:00', 'AVAILABLE');
    }

    // Paws & Play staff: Alex & Maya Mon-Fri 09:00-18:00 with 13:00-14:00 break
    for (const d of [1, 2, 3, 4, 5]) {
      addAvail('tenant_pawsplay', 'stf_pp_alex', d, '09:00', '18:00', 'AVAILABLE');
      addAvail('tenant_pawsplay', 'stf_pp_alex', d, '13:00', '14:00', 'BREAK');
      addAvail('tenant_pawsplay', 'stf_pp_maya', d, '09:00', '17:00', 'AVAILABLE');
      addAvail('tenant_pawsplay', 'stf_pp_maya', d, '12:00', '13:00', 'BREAK');
    }

    // 7. Seed Bookings across the current week
    const insertBooking = db.prepare(
      `INSERT INTO bookings (
        id, tenant_id, service_id, staff_id, start_at, end_at, status,
        customer_name, customer_phone, pet_name, pet_breed, notes,
        cancellation_reason, created_by_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const addBooking = (params: {
      id: string;
      tenantId: string;
      tz: string;
      dateStr: string;
      startTime: string;
      durationMin: number;
      serviceId: string;
      staffId: string;
      status: 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
      customerName: string;
      customerPhone: string;
      petName: string;
      petBreed: string;
      notes: string;
      createdBy: string;
    }) => {
      const startAt = localDateTimeToUtcIso(params.dateStr, params.startTime, params.tz);
      const endAt = new Date(Date.parse(startAt) + params.durationMin * 60_000).toISOString();
      insertBooking.run(
        params.id,
        params.tenantId,
        params.serviceId,
        params.staffId,
        startAt,
        endAt,
        params.status,
        params.customerName,
        params.customerPhone,
        params.petName,
        params.petBreed,
        params.notes,
        null,
        params.createdBy,
        nowIso,
        nowIso
      );
    };

    // Happy Paws bookings (Mon, Tue, Thu, Fri of current week)
    addBooking({
      id: 'bk_hp_101',
      tenantId: 'tenant_happypaws',
      tz: hpTz,
      dateStr: hpMonday,
      startTime: '10:30',
      durationMin: 90,
      serviceId: 'svc_hp_full_groom',
      staffId: 'stf_hp_john',
      status: 'CONFIRMED',
      customerName: 'Alex Johnson',
      customerPhone: '(555) 123-4567',
      petName: 'Bruno',
      petBreed: 'Golden Retriever',
      notes: 'Sensitive around ears, prefers warm air dryer.',
      createdBy: 'usr_hp_admin',
    });

    addBooking({
      id: 'bk_hp_102',
      tenantId: 'tenant_happypaws',
      tz: hpTz,
      dateStr: addDaysToDateStr(hpMonday, 1), // Tue
      startTime: '09:30',
      durationMin: 45,
      serviceId: 'svc_hp_bath_dry',
      staffId: 'stf_hp_sarah',
      status: 'CONFIRMED',
      customerName: 'Elena Rostova',
      customerPhone: '(555) 334-9012',
      petName: 'Mochi',
      petBreed: 'Shiba Inu',
      notes: 'Oatmeal shampoo requested.',
      createdBy: 'usr_hp_admin',
    });

    addBooking({
      id: 'bk_hp_103',
      tenantId: 'tenant_happypaws',
      tz: hpTz,
      dateStr: addDaysToDateStr(hpMonday, 3), // Thu
      startTime: '11:00',
      durationMin: 60,
      serviceId: 'svc_hp_puppy_train',
      staffId: 'stf_hp_mike',
      status: 'CONFIRMED',
      customerName: 'Daniel Lee',
      customerPhone: '(555) 774-2819',
      petName: 'Charlie',
      petBreed: 'Beagle',
      notes: 'Leash reactivity follow-up.',
      createdBy: 'usr_hp_admin',
    });

    addBooking({
      id: 'bk_hp_104',
      tenantId: 'tenant_happypaws',
      tz: hpTz,
      dateStr: addDaysToDateStr(hpMonday, 4), // Fri
      startTime: '14:30',
      durationMin: 90,
      serviceId: 'svc_hp_full_groom',
      staffId: 'stf_hp_john',
      status: 'CONFIRMED',
      customerName: 'Hannah Brooks',
      customerPhone: '(555) 812-3044',
      petName: 'Daisy',
      petBreed: 'Miniature Poodle',
      notes: 'Teddy bear trim.',
      createdBy: 'usr_hp_admin',
    });

    // Also ensure a booking on today if today is not already covered (e.g., if today is Fri/Sat/Sun)
    if (hpToday !== hpMonday && hpToday !== addDaysToDateStr(hpMonday, 4)) {
      const todayDow = getLocalDateTimeParts(nowIso, hpTz).dayOfWeek;
      if (todayDow !== 0 && todayDow !== 3) {
        addBooking({
          id: 'bk_hp_today',
          tenantId: 'tenant_happypaws',
          tz: hpTz,
          dateStr: hpToday,
          startTime: '10:30',
          durationMin: 45,
          serviceId: 'svc_hp_bath_dry',
          staffId: 'stf_hp_john',
          status: 'CONFIRMED',
          customerName: 'Priya Nair',
          customerPhone: '(555) 649-1182',
          petName: 'Loki',
          petBreed: 'Australian Shepherd',
          notes: 'Deshedding brush out.',
          createdBy: 'usr_hp_admin',
        });
      }
    }

    // Paws & Play bookings
    addBooking({
      id: 'bk_pp_201',
      tenantId: 'tenant_pawsplay',
      tz: ppTz,
      dateStr: ppMonday,
      startTime: '10:00',
      durationMin: 60,
      serviceId: 'svc_pp_dog_train',
      staffId: 'stf_pp_alex',
      status: 'CONFIRMED',
      customerName: 'Jordan Taylor',
      customerPhone: '(555) 902-1122',
      petName: 'Rocky',
      petBreed: 'Boxer',
      notes: 'Recall and impulse control.',
      createdBy: 'usr_pp_admin',
    });

    addBooking({
      id: 'bk_pp_202',
      tenantId: 'tenant_pawsplay',
      tz: ppTz,
      dateStr: addDaysToDateStr(ppMonday, 2), // Wed
      startTime: '14:00',
      durationMin: 30,
      serviceId: 'svc_pp_nail_trim',
      staffId: 'stf_pp_maya',
      status: 'CONFIRMED',
      customerName: 'Sophia Patel',
      customerPhone: '(555) 441-8890',
      petName: 'Coco',
      petBreed: 'French Bulldog',
      notes: 'Use quiet rotary file.',
      createdBy: 'usr_pp_admin',
    });

    if (ppToday !== ppMonday && ppToday !== addDaysToDateStr(ppMonday, 2)) {
      const ppDow = getLocalDateTimeParts(nowIso, ppTz).dayOfWeek;
      if (ppDow >= 1 && ppDow <= 5) {
        addBooking({
          id: 'bk_pp_today',
          tenantId: 'tenant_pawsplay',
          tz: ppTz,
          dateStr: ppToday,
          startTime: '11:00',
          durationMin: 60,
          serviceId: 'svc_pp_dog_train',
          staffId: 'stf_pp_alex',
          status: 'CONFIRMED',
          customerName: 'Liam Carter',
          customerPhone: '(555) 602-7731',
          petName: 'Cooper',
          petBreed: 'Labrador Retriever',
          notes: 'Loose-leash walking session.',
          createdBy: 'usr_pp_admin',
        });
      }
    }
  });

  tx();
}
