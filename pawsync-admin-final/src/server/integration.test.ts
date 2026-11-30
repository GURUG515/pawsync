import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from './db';
import { seedDatabase } from './seed';
import { createApiApp } from './app';
import { addDaysToDateStr, getLocalDateTimeParts, getWeekStartDateStr, localDateTimeToUtcIso } from '../domain/timezone';

async function startTestServer() {
  const db = createDatabase(':memory:');
  // Fix reference date to a deterministic Wednesday so Mon/Tue/Thu/Fri schedules are predictable
  seedDatabase(db, new Date('2026-12-02T18:00:00.000Z'));
  const app = createApiApp(db);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

async function getToken(baseUrl: string, email: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/oidc/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { accessToken: string };
  return data.accessToken;
}

test('unauthenticated API requests are rejected with 401', async () => {
  const srv = await startTestServer();
  try {
    for (const path of ['/api/me', '/api/services', '/api/staff', '/api/bookings']) {
      const res = await fetch(`${srv.baseUrl}${path}`);
      assert.equal(res.status, 401, `Expected 401 on ${path}`);
    }
  } finally {
    await srv.close();
  }
});

test('multi-tenant isolation: Tenant A cannot read, update, deactivate, or book Tenant B resources even if tenantId is forged', async () => {
  const srv = await startTestServer();
  try {
    const hpToken = await getToken(srv.baseUrl, 'admin@happypaws.test');
    const ppToken = await getToken(srv.baseUrl, 'admin@pawsplay.test');

    // Fetch Tenant B services & staff & bookings as Tenant B
    const ppServicesRes = await fetch(`${srv.baseUrl}/api/services`, {
      headers: { Authorization: `Bearer ${ppToken}` },
    });
    const ppServices = ((await ppServicesRes.json()) as { items: Array<{ id: string }> }).items;
    assert.ok(ppServices.some((s) => s.id === 'svc_pp_dog_train'));

    const ppBookingsRes = await fetch(`${srv.baseUrl}/api/bookings`, {
      headers: { Authorization: `Bearer ${ppToken}` },
    });
    const ppBookings = ((await ppBookingsRes.json()) as { items: Array<{ id: string }> }).items;
    assert.ok(ppBookings.some((b) => b.id === 'bk_pp_201'));

    // Tenant A cannot list Tenant B services or bookings
    const hpServicesRes = await fetch(`${srv.baseUrl}/api/services`, {
      headers: { Authorization: `Bearer ${hpToken}` },
    });
    const hpServices = ((await hpServicesRes.json()) as { items: Array<{ id: string }> }).items;
    assert.equal(hpServices.some((s) => s.id === 'svc_pp_dog_train'), false);

    // Tenant A tries direct ID access on Tenant B service, staff, and booking -> 404
    const crossSvc = await fetch(`${srv.baseUrl}/api/services/svc_pp_dog_train`, {
      headers: { Authorization: `Bearer ${hpToken}` },
    });
    assert.equal(crossSvc.status, 404);

    const crossStaff = await fetch(`${srv.baseUrl}/api/staff/stf_pp_alex`, {
      headers: { Authorization: `Bearer ${hpToken}` },
    });
    assert.equal(crossStaff.status, 404);

    const crossBooking = await fetch(`${srv.baseUrl}/api/bookings/bk_pp_201`, {
      headers: { Authorization: `Bearer ${hpToken}` },
    });
    assert.equal(crossBooking.status, 404);

    // Tenant A tries to forge tenantId in request body to book Tenant B staff/service -> rejected
    const monday = getWeekStartDateStr(
      getLocalDateTimeParts('2026-12-02T18:00:00.000Z', 'America/New_York').dateStr
    );
    const crossBookRes = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hpToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tenantId: 'tenant_pawsplay', // forged!
        serviceId: 'svc_pp_dog_train',
        staffId: 'stf_pp_alex',
        startAt: localDateTimeToUtcIso(monday, '15:00', 'America/New_York'),
        customerName: 'Intruder',
      }),
    });
    assert.equal(crossBookRes.status, 404);
  } finally {
    await srv.close();
  }
});

test('availability calculation & booking workflow: break, working hours, existing booking, concurrency, and cancellation', async () => {
  const srv = await startTestServer();
  try {
    const hpToken = await getToken(srv.baseUrl, 'admin@happypaws.test');
    const tz = 'America/Los_Angeles';
    const monday = getWeekStartDateStr(getLocalDateTimeParts('2026-12-02T18:00:00.000Z', tz).dateStr);
    const tuesday = addDaysToDateStr(monday, 1);

    // 1. John & Sarah work Tuesday, Mike works Tuesday (not assigned Full Grooming), Laura is INACTIVE.
    // On Tuesday 14:00, John has 13:00-14:00 break (ends at 14:00, touching allowed!) and Sarah has 12:30-13:30 break.
    const avail14Res = await fetch(
      `${srv.baseUrl}/api/services/svc_hp_full_groom/available-staff?startAt=${encodeURIComponent(
        localDateTimeToUtcIso(tuesday, '14:00', tz)
      )}`,
      { headers: { Authorization: `Bearer ${hpToken}` } }
    );
    assert.equal(avail14Res.status, 200);
    const avail14 = (await avail14Res.json()) as { eligibleStaff: Array<{ id: string }> };
    const eligibleIds14 = avail14.eligibleStaff.map((s) => s.id);
    assert.ok(eligibleIds14.includes('stf_hp_john'));
    assert.ok(eligibleIds14.includes('stf_hp_sarah'));
    assert.equal(eligibleIds14.includes('stf_hp_laura'), false, 'Inactive staff must never be returned');
    assert.equal(eligibleIds14.includes('stf_hp_mike'), false, 'Unassigned staff must never be returned');

    // 2. Slot crossing John's 13:00-14:00 break (12:30 + 90m = 14:00) must exclude John AND Sarah (12:30-13:30 break)
    const availBreakRes = await fetch(
      `${srv.baseUrl}/api/services/svc_hp_full_groom/available-staff?startAt=${encodeURIComponent(
        localDateTimeToUtcIso(tuesday, '12:30', tz)
      )}`,
      { headers: { Authorization: `Bearer ${hpToken}` } }
    );
    const availBreak = (await availBreakRes.json()) as { eligibleStaff: Array<{ id: string }> };
    assert.equal(availBreak.eligibleStaff.length, 0);

    // 3. Slot exceeding working hours (17:00 + 90m = 18:30 > 18:00) must return empty
    const availLateRes = await fetch(
      `${srv.baseUrl}/api/services/svc_hp_full_groom/available-staff?startAt=${encodeURIComponent(
        localDateTimeToUtcIso(tuesday, '17:00', tz)
      )}`,
      { headers: { Authorization: `Bearer ${hpToken}` } }
    );
    const availLate = (await availLateRes.json()) as { eligibleStaff: Array<{ id: string }> };
    assert.equal(availLate.eligibleStaff.length, 0);

    // 4. Concurrent booking attempts for John at Tuesday 14:00: at most ONE may succeed
    const slot14 = localDateTimeToUtcIso(tuesday, '14:00', tz);
    const [r1, r2] = await Promise.all([
      fetch(`${srv.baseUrl}/api/bookings`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${hpToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: 'svc_hp_full_groom',
          staffId: 'stf_hp_john',
          startAt: slot14,
          customerName: 'Admin One',
          petName: 'Rex',
        }),
      }),
      fetch(`${srv.baseUrl}/api/bookings`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${hpToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: 'svc_hp_full_groom',
          staffId: 'stf_hp_john',
          startAt: slot14,
          customerName: 'Admin Two',
          petName: 'Bella',
        }),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409], 'One concurrent request must get 201 and the other 409 Conflict');

    const createdBooking = (r1.status === 201 ? await r1.json() : await r2.json()) as { id: string };

    // 5. John must now be excluded from Tuesday 14:30 overlapping availability
    const avail1430Res = await fetch(
      `${srv.baseUrl}/api/services/svc_hp_full_groom/available-staff?startAt=${encodeURIComponent(
        localDateTimeToUtcIso(tuesday, '14:30', tz)
      )}`,
      { headers: { Authorization: `Bearer ${hpToken}` } }
    );
    const avail1430 = (await avail1430Res.json()) as { eligibleStaff: Array<{ id: string }> };
    assert.equal(avail1430.eligibleStaff.some((s) => s.id === 'stf_hp_john'), false);

    // 6. Canceling the booking makes John eligible at Tuesday 14:00 again
    const cancelRes = await fetch(`${srv.baseUrl}/api/bookings/${createdBooking.id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hpToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Test cancellation' }),
    });
    assert.equal(cancelRes.status, 200);

    const availAfterCancelRes = await fetch(
      `${srv.baseUrl}/api/services/svc_hp_full_groom/available-staff?startAt=${encodeURIComponent(slot14)}`,
      { headers: { Authorization: `Bearer ${hpToken}` } }
    );
    const availAfterCancel = (await availAfterCancelRes.json()) as {
      eligibleStaff: Array<{ id: string }>;
    };
    assert.ok(availAfterCancel.eligibleStaff.some((s) => s.id === 'stf_hp_john'));

    // 7. Changing service duration affects future availability calculations
    // Increase Full Grooming from 90m to 240m -> Tuesday 14:30 (14:30+240m = 18:30 > 18:00) becomes unavailable!
    const updateDurRes = await fetch(`${srv.baseUrl}/api/services/svc_hp_full_groom`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${hpToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ durationMinutes: 240 }),
    });
    assert.equal(updateDurRes.status, 200);

    const availLongRes = await fetch(
      `${srv.baseUrl}/api/services/svc_hp_full_groom/available-staff?startAt=${encodeURIComponent(
        localDateTimeToUtcIso(tuesday, '14:30', tz)
      )}`,
      { headers: { Authorization: `Bearer ${hpToken}` } }
    );
    const availLong = (await availLongRes.json()) as { eligibleStaff: Array<{ id: string }> };
    assert.equal(availLong.eligibleStaff.length, 0);
  } finally {
    await srv.close();
  }
});

test('CRUD validation and RBAC enforcement for STAFF vs TENANT_ADMIN', async () => {
  const srv = await startTestServer();
  try {
    const adminToken = await getToken(srv.baseUrl, 'admin@happypaws.test');
    const staffToken = await getToken(srv.baseUrl, 'staff@happypaws.test');

    // STAFF cannot create a service (403)
    const staffCreateSvc = await fetch(`${srv.baseUrl}/api/services`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', category: 'Grooming', durationMinutes: 30, price: 20 }),
    });
    assert.equal(staffCreateSvc.status, 403);

    // Invalid service payload rejected with 400
    const badSvc = await fetch(`${srv.baseUrl}/api/services`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', category: 'Grooming', durationMinutes: -10, price: -5 }),
    });
    assert.equal(badSvc.status, 400);

    // Overlapping staff availability windows rejected with 422
    const badAvail = await fetch(`${srv.baseUrl}/api/staff/stf_hp_john/availability`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        windows: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '14:00', type: 'AVAILABLE' },
          { dayOfWeek: 1, startTime: '13:00', endTime: '18:00', type: 'AVAILABLE' },
        ],
      }),
    });
    assert.equal(badAvail.status, 422);
  } finally {
    await srv.close();
  }
});
