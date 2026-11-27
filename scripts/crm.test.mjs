import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
try {
  loadEnvFile(new URL('../apps/api/.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const require = createRequire(
    new URL('../apps/api/package.json', import.meta.url),
  ),
  { Pool } = require('pg'),
  { hash } = require('bcryptjs');
const base = 'http://127.0.0.1:4000/api';
test('CRM inquiry continuity, privacy, assignment, stages, tasks, appointments, conflicts and reports', async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL }),
    suffix = randomUUID().replaceAll('-', ''),
    staffIds = [],
    leadIds = [],
    reasonIds = [];
  const password = randomUUID() + ' CRM fixture passphrase',
    email = 'crm-' + suffix + '@example.com',
    phone = '+92 300 1234567';
  const call = async (path, session = {}, method = 'GET', body, extra = {}) => {
    const result = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        origin: 'http://localhost:3000',
        ...(session.cookie ? { cookie: session.cookie } : {}),
        ...(session.csrf ? { 'x-csrf-token': session.csrf } : {}),
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return {
      status: result.status,
      body: await result.json(),
      cookie: result.headers.get('set-cookie'),
    };
  };
  const ok = async (
    path,
    session,
    method = 'GET',
    body,
    expected = method === 'GET' || method === 'PATCH' ? 200 : 201,
  ) => {
    const result = await call(path, session, method, body);
    assert.equal(result.status, expected, JSON.stringify(result.body));
    return result.body;
  };
  const crm = (path) => '/admin/crm/' + path;
  const get = async (id, session) =>
    (await ok(crm('leads/' + id), session)).lead;
  try {
    const sessions = {};
    for (const [key, role] of [
      ['admin', 'ADMIN'],
      ['super', 'SUPER_ADMIN'],
      ['a', 'SALES_AGENT'],
      ['b', 'SALES_AGENT'],
      ['pm', 'PROJECT_MANAGER'],
    ]) {
      const username = 'crm_' + key + '_' + suffix;
      const row = (
        await pool.query(
          'INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id',
          [username, 'CRM ' + key, await hash(password, 12), role],
        )
      ).rows[0];
      staffIds.push(row.id);
      const auth = await call('/auth/login', {}, 'POST', {
        username,
        password,
      });
      assert.equal(auth.status, 201);
      sessions[key] = {
        id: row.id,
        cookie: auth.cookie.split(';')[0],
        csrf: auth.body.csrfToken,
      };
      assert.ok(auth.body.csrfToken);
    }
    const { admin, a, b, pm } = sessions;
    assert.equal((await call(crm('leads'))).status, 401);
    assert.equal((await call(crm('reports'), a)).status, 403);
    assert.equal((await call(crm('reports'), pm)).status, 403);
    const project = (
        await pool.query(
          "SELECT id,slug FROM apex.developments WHERE slug='apex-grand-mall'",
        )
      ).rows[0],
      otherProject = (
        await pool.query(
          "SELECT id,slug FROM apex.developments WHERE slug='apex-heights-residences'",
        )
      ).rows[0];
    const payload = {
      requestKey: randomUUID(),
      name: 'CRM customer ' + suffix,
      email,
      phone,
      interest: 'APEX property',
      message: 'Original private inquiry ' + suffix,
      projectSlug: project.slug,
      consent: true,
      website: '',
    };
    const received = await ok('/inquiries', {}, 'POST', payload);
    leadIds.push(received.reference);
    assert.equal(
      (await ok('/inquiries', {}, 'POST', payload)).reference,
      received.reference,
    );
    const leadId = received.reference;
    let lead = await get(leadId, admin);
    assert.equal(lead.id, received.reference);
    assert.equal(lead.lead_status, 'NEW');
    assert.equal(lead.phone, phone);
    assert.equal(lead.source, 'public-website');
    assert.equal(lead.consent, true);
    assert.equal(lead.original_submission.message, payload.message);
    assert.equal(
      (
        await pool.query('SELECT 1 FROM apex.crm_activities WHERE lead_id=$1', [
          leadId,
        ])
      ).rowCount,
      1,
    );
    assert.equal((await call(crm('leads/' + leadId), a)).status, 404);
    const futureDay = new Date(Date.now() + 5 * 86400000)
      .toISOString()
      .slice(0, 10);
    const visitPayload = {
      ...payload,
      requestKey: randomUUID(),
      name: 'CRM visit ' + suffix,
      email: 'visit-' + email,
      visitDate: futureDay,
    };
    const requested = await ok('/appointments', {}, 'POST', visitPayload);
    leadIds.push(requested.reference);
    await ok('/appointments', {}, 'POST', visitPayload);
    const visit = (
      await pool.query(
        'SELECT * FROM apex.crm_appointments WHERE request_id=$1',
        [requested.reference],
      )
    ).rows;
    assert.equal(visit.length, 1);
    assert.equal(visit[0].id, requested.reference);
    assert.equal(visit[0].status, 'REQUESTED');
    assert.equal(visit[0].starts_at, null);
    const invalidInterval = await pool.connect();
    try {
      await invalidInterval.query('BEGIN');
      await assert.rejects(
        () =>
          invalidInterval.query(
            "UPDATE apex.crm_appointments SET starts_at=now()+interval '1 day',ends_at=NULL WHERE id=$1",
            [visit[0].id],
          ),
        (error) => error.code === '23514',
      );
    } finally {
      await invalidInterval.query('ROLLBACK');
      invalidInterval.release();
    }
    assert.equal(
      (
        await call(
          crm('appointments/' + visit[0].id + '/state'),
          admin,
          'POST',
          { version: 1, status: 'CONFIRMED', notes: '' },
        )
      ).status,
      409,
    );
    const optionData = await ok(crm('options'), admin);
    const reason = await ok(crm('loss-reasons'), admin, 'POST', {
      name: 'Fixture reason ' + suffix,
      active: true,
    });
    reasonIds.push(reason.id);
    assert.equal(
      (
        await call(crm('settings'), a, 'PATCH', {
          version: optionData.settings.version,
          timeZone: 'Asia/Karachi',
          retentionDays: null,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call(crm('settings'), admin, 'PATCH', {
          version: optionData.settings.version,
          timeZone: 'Invalid/Timezone',
          retentionDays: null,
        })
      ).status,
      400,
    );
    await ok(crm('leads/' + leadId + '/assignment'), admin, 'POST', {
      version: lead.version,
      staffId: a.id,
    });
    lead = await get(leadId, a);
    const searched = await call(crm('leads'), a, 'GET', undefined, {
      'x-crm-search': encodeURIComponent(phone),
    });
    assert.equal(searched.status, 200);
    assert.equal(searched.body.total, 1);
    assert.equal((await call(crm('leads/' + leadId), b)).status, 404);
    assert.equal(
      (
        await call(crm('leads/' + leadId + '/activities'), b, 'POST', {
          kind: 'note',
          body: 'unauthorized',
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await call(crm('leads/' + leadId + '/assignment'), a, 'POST', {
          version: lead.version,
          staffId: b.id,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call(crm('leads/' + leadId + '/stage'), a, 'POST', {
          version: lead.version,
          status: 'WON',
          lossReasonId: null,
          note: '',
        })
      ).status,
      409,
    );
    const edit = {
      name: 'Updated CRM ' + suffix,
      email: 'edited-' + email,
      phone,
      projectId: project.id,
      unitId: null,
      source: 'public-website',
      priority: 'HIGH',
      requirements: 'Customer qualification requirements',
      version: lead.version,
    };
    assert.equal(
      (
        await call(crm('leads/' + leadId), a, 'PATCH', {
          ...edit,
          assigned_staff_id: b.id,
        })
      ).status,
      400,
    );
    const race = await Promise.all([
      call(crm('leads/' + leadId), a, 'PATCH', edit),
      call(crm('leads/' + leadId), a, 'PATCH', { ...edit, priority: 'URGENT' }),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    lead = await get(leadId, a);
    assert.equal(lead.original_submission.name, payload.name);
    assert.equal(
      (await ok('/inquiries', {}, 'POST', payload)).reference,
      leadId,
    );
    const immutable = await pool.connect();
    try {
      await immutable.query('BEGIN');
      await assert.rejects(
        () =>
          immutable.query(
            "UPDATE apex.customer_submissions SET original_submission='{}' WHERE id=$1",
            [leadId],
          ),
        (error) => error.code === '23514',
      );
    } finally {
      await immutable.query('ROLLBACK');
      immutable.release();
    }
    const stage = async (status, note = '', lossReasonId = null) => {
      const current = await get(leadId, a);
      return ok(crm('leads/' + leadId + '/stage'), a, 'POST', {
        version: current.version,
        status,
        note,
        lossReasonId,
      });
    };
    await stage('CONTACTED');
    await stage('QUALIFIED');
    await stage('VISIT_SCHEDULED');
    await stage('NEGOTIATION');
    assert.equal(
      (
        await call(crm('leads/' + leadId + '/stage'), a, 'POST', {
          version: (await get(leadId, a)).version,
          status: 'LOST',
          lossReasonId: null,
          note: '',
        })
      ).status,
      400,
    );
    await stage('LOST', 'Requirements changed', reason.id);
    assert.equal((await get(leadId, a)).loss_reason_id, reason.id);
    await stage('CONTACTED', 'Customer reopened the conversation');
    await stage('QUALIFIED');
    await stage('NEGOTIATION');
    await stage('WON');
    await ok(crm('leads/' + leadId + '/activities'), a, 'POST', {
      kind: 'call',
      body: 'A call was manually recorded; no call was placed by this application.',
    });
    const task = await ok(crm('leads/' + leadId + '/followups'), a, 'POST', {
      title: 'Discuss requirements',
      dueAt: new Date(Date.now() + 86400000).toISOString(),
    });
    assert.equal(task.assigned_staff_id, a.id);
    assert.equal(
      (
        await call(crm('leads/' + leadId + '/followups'), a, 'POST', {
          title: 'Past task',
          dueAt: new Date(Date.now() - 1000).toISOString(),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call(crm('followups/' + task.id + '/state'), b, 'POST', {
          version: 1,
          status: 'COMPLETED',
          note: '',
        })
      ).status,
      404,
    );
    const rescheduledTask = await ok(
      crm('followups/' + task.id + '/reschedule'),
      a,
      'POST',
      {
        version: task.version,
        title: 'Rescheduled requirements discussion',
        dueAt: new Date(Date.now() + 2 * 86400000).toISOString(),
      },
    );
    assert.equal(rescheduledTask.version, task.version + 1);
    await ok(crm('followups/' + task.id + '/state'), a, 'POST', {
      version: rescheduledTask.version,
      status: 'COMPLETED',
      note: 'Recorded follow-up completed',
    });
    assert.equal(
      (
        await call(crm('followups/' + task.id + '/state'), a, 'POST', {
          version: task.version,
          status: 'COMPLETED',
          note: '',
        })
      ).status,
      409,
    );
    // Separate owned leads exercise all-or-nothing bulk updates.
    const manual = {
      requestKey: randomUUID(),
      name: 'Manual CRM ' + suffix,
      email: null,
      phone: '+92 300 7654321',
      projectId: project.id,
      unitId: null,
      source: 'phone',
      priority: 'NORMAL',
      requirements: 'Fixture only',
      consent: true,
      consentProvenance:
        'Customer consent recorded during fixture verification',
    };
    const first = await ok(crm('leads'), a, 'POST', manual);
    leadIds.push(first.id);
    assert.equal((await ok(crm('leads'), a, 'POST', manual)).id, first.id);
    const second = await ok(crm('leads'), a, 'POST', {
      ...manual,
      requestKey: randomUUID(),
      name: 'Second CRM ' + suffix,
    });
    leadIds.push(second.id);
    await ok(crm('leads/' + first.id + '/stage'), a, 'POST', {
      version: 1,
      status: 'CONTACTED',
      lossReasonId: null,
      note: '',
    });
    const beforeA = await get(first.id, a),
      beforeB = await get(second.id, a);
    assert.equal(
      (
        await call(crm('leads/bulk'), a, 'POST', {
          items: [
            { id: first.id, version: beforeA.version },
            { id: second.id, version: beforeB.version },
          ],
          status: 'QUALIFIED',
          priority: 'URGENT',
          lossReasonId: null,
        })
      ).status,
      409,
    );
    assert.equal((await get(first.id, a)).version, beforeA.version);
    assert.equal((await get(first.id, a)).priority, beforeA.priority);
    assert.equal((await get(second.id, a)).version, beforeB.version);
    const booked1 = await ok(crm('appointments'), a, 'POST', {
        leadId: first.id,
        notes: 'Scheduling fixture',
      }),
      booked2 = await ok(crm('appointments'), a, 'POST', {
        leadId: second.id,
        notes: 'Scheduling fixture',
      });
    const starts = new Date(Date.now() + 10 * 86400000),
      ends = new Date(starts.getTime() + 3600000),
      schedule = {
        version: 1,
        staffId: a.id,
        startsAt: starts.toISOString(),
        endsAt: ends.toISOString(),
        notes: 'Fixture booking',
      };
    assert.equal(
      (
        await call(crm('appointments/' + booked1.id + '/schedule'), a, 'POST', {
          ...schedule,
          staffId: b.id,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call(crm('appointments/' + booked1.id + '/schedule'), a, 'POST', {
          ...schedule,
          startsAt: '2030-01-01T10:00',
        })
      ).status,
      400,
    );
    const bookingRace = await Promise.all([
      call(
        crm('appointments/' + booked1.id + '/schedule'),
        admin,
        'POST',
        schedule,
      ),
      call(
        crm('appointments/' + booked2.id + '/schedule'),
        admin,
        'POST',
        schedule,
      ),
    ]);
    assert.deepEqual(bookingRace.map((r) => r.status).sort(), [201, 409]);
    const booked = bookingRace.find((r) => r.status === 201).body;
    const failed = booked.id === booked1.id ? booked2 : booked1;
    assert.equal(
      (
        await pool.query(
          'SELECT status,version FROM apex.crm_appointments WHERE id=$1',
          [failed.id],
        )
      ).rows[0].version,
      1,
    );
    const confirmed = await ok(
      crm('appointments/' + booked.id + '/state'),
      a,
      'POST',
      {
        version: booked.version,
        status: 'CONFIRMED',
        notes: 'Staff explicitly confirmed',
      },
    );
    assert.equal(confirmed.status, 'CONFIRMED');
    assert.equal(
      (
        await call(crm('appointments/' + booked.id + '/state'), a, 'POST', {
          version: confirmed.version,
          status: 'COMPLETED',
          notes: '',
        })
      ).status,
      409,
    );
    const rescheduled = await ok(
      crm('appointments/' + booked.id + '/schedule'),
      a,
      'POST',
      {
        ...schedule,
        version: confirmed.version,
        startsAt: new Date(starts.getTime() + 86400000).toISOString(),
        endsAt: new Date(ends.getTime() + 86400000).toISOString(),
      },
    );
    assert.equal(rescheduled.status, 'SCHEDULED');
    const reconfirmed = await ok(
      crm('appointments/' + booked.id + '/state'),
      a,
      'POST',
      {
        version: rescheduled.version,
        status: 'CONFIRMED',
        notes: 'Reconfirmed',
      },
    );
    await pool.query(
      "UPDATE apex.crm_appointments SET starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour' WHERE id=$1",
      [booked.id],
    );
    assert.equal(
      (
        await ok(crm('appointments/' + booked.id + '/state'), a, 'POST', {
          version: reconfirmed.version,
          status: 'COMPLETED',
          notes: 'Visit completed',
        })
      ).status,
      'COMPLETED',
    );
    const scheduledRequest = await ok(
      crm('appointments/' + visit[0].id + '/schedule'),
      admin,
      'POST',
      schedule,
    );
    const cancelled = await ok(
      crm('appointments/' + visit[0].id + '/state'),
      a,
      'POST',
      {
        version: scheduledRequest.version,
        status: 'CANCELLED',
        notes: 'Cancelled with customer',
      },
    );
    assert.equal(cancelled.status, 'CANCELLED');
    assert.equal(
      (
        await call(
          crm('appointments/' + visit[0].id + '/schedule'),
          admin,
          'POST',
          { ...schedule, version: cancelled.version },
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await pool.query(
          'SELECT visit_date FROM apex.customer_submissions WHERE id=$1',
          [requested.reference],
        )
      ).rows[0].visit_date,
      futureDay,
    );
    await ok('/admin/projects/' + project.id + '/assignments', admin, 'POST', {
      staffId: pm.id,
      assigned: true,
    });
    assert.equal((await call(crm('leads/' + leadId), pm)).status, 200);
    assert.equal(
      (
        await call(crm('leads/' + leadId + '/activities'), pm, 'POST', {
          kind: 'note',
          body: 'Not allowed',
        })
      ).status,
      403,
    );
    const outside = await ok('/inquiries', {}, 'POST', {
      ...payload,
      requestKey: randomUUID(),
      projectSlug: otherProject.slug,
    });
    leadIds.push(outside.reference);
    assert.equal(
      (await call(crm('leads/' + outside.reference), pm)).status,
      404,
    );
    await ok('/admin/projects/' + project.id + '/assignments', admin, 'POST', {
      staffId: pm.id,
      assigned: false,
    });
    assert.equal((await call(crm('leads/' + leadId), pm)).status, 404);
    const pending = await ok(
      crm('leads/' + first.id + '/followups'),
      a,
      'POST',
      {
        title: 'Ownership transfer follow-up',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
      },
    );
    const currentFirst = await get(first.id, admin);
    await ok(crm('leads/' + first.id + '/assignment'), admin, 'POST', {
      version: currentFirst.version,
      staffId: b.id,
    });
    assert.equal((await call(crm('leads/' + first.id), a)).status, 404);
    assert.equal((await get(first.id, b)).assigned_staff_id, b.id);
    const moved = (
      await pool.query('SELECT * FROM apex.crm_tasks WHERE id=$1', [pending.id])
    ).rows[0];
    assert.equal(moved.assigned_staff_id, b.id);
    assert.equal(moved.version, 2);
    const notifications = await ok(crm('notifications'), b);
    assert.ok(
      notifications.some(
        (n) => n.lead_id === first.id && n.kind === 'lead.assigned',
      ),
    );
    const notice = notifications.find(
      (n) => n.lead_id === first.id && n.kind === 'lead.assigned',
    );
    assert.equal(
      (await call(crm('notifications/' + notice.id + '/read'), a, 'POST', {}))
        .status,
      404,
    );
    await ok(crm('notifications/' + notice.id + '/read'), b, 'POST', {});
    await pool.query(
      "INSERT INTO apex.crm_tasks(lead_id,assigned_staff_id,title,due_at) VALUES($1,$2,'Overdue fixture',now()-interval '1 hour')",
      [second.id, a.id],
    );
    const summary = await ok(crm('summary'), a);
    const expected = (
      await pool.query(
        'SELECT count(*)::int AS total FROM apex.customer_submissions WHERE assigned_staff_id=$1',
        [a.id],
      )
    ).rows[0].total;
    assert.equal(summary.totals.total, expected);
    assert.ok(summary.totals.overdue_follow_up >= 1);
    const report = await ok(crm('reports?projectId=' + project.id), admin);
    const total = (
      await pool.query(
        'SELECT count(*)::int AS total FROM apex.customer_submissions WHERE project_id=$1',
        [project.id],
      )
    ).rows[0].total;
    assert.equal(report.totals.total, total);
    assert.equal(
      report.stages.reduce((sum, s) => sum + s.value, 0),
      total,
    );
    assert.ok(report.appointmentCompletions.some((row) => row.value >= 1));
    assert.ok(report.followUps.some((row) => row.label === 'COMPLETED'));
    assert.equal(
      (
        await ok(
          crm('reports?from=2100-01-01T00:00:00Z&to=2101-01-01T00:00:00Z'),
          admin,
        )
      ).totals.total,
      0,
    );
    const audits = (
      await pool.query(
        'SELECT metadata FROM apex.security_audit WHERE actor_id=ANY($1::uuid[])',
        [staffIds],
      )
    ).rows;
    assert.ok(audits.length > 10);
    assert.ok(
      audits.every(
        (row) =>
          !JSON.stringify(row.metadata).includes(email) &&
          !JSON.stringify(row.metadata).includes(payload.message) &&
          !JSON.stringify(row.metadata).includes(password),
      ),
    );
    const snapshot = await ok(crm('leads/' + leadId), a);
    assert.ok(snapshot.activities.some((a) => a.kind === 'call'));
    assert.ok(snapshot.activities.some((a) => a.kind === 'lead.stage_changed'));
    assert.ok(!JSON.stringify(snapshot).includes('password_hash'));
    assert.ok(!JSON.stringify(snapshot).includes('token_hash'));
  } finally {
    await pool.query(
      'DELETE FROM apex.customer_submissions WHERE id=ANY($1::uuid[])',
      [leadIds],
    );
    await pool.query(
      'DELETE FROM apex.project_assignments WHERE staff_id=ANY($1::uuid[])',
      [staffIds],
    );
    await pool.query(
      'DELETE FROM apex.crm_notifications WHERE recipient_id=ANY($1::uuid[])',
      [staffIds],
    );
    await pool.query(
      'DELETE FROM apex.staff_sessions WHERE staff_id=ANY($1::uuid[])',
      [staffIds],
    );
    await pool.query(
      'DELETE FROM apex.security_audit WHERE actor_id=ANY($1::uuid[]) OR subject_id=ANY($1::uuid[])',
      [staffIds],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=ANY($1::uuid[])', [
      staffIds,
    ]);
    await pool.query(
      'DELETE FROM apex.crm_loss_reasons WHERE id=ANY($1::uuid[])',
      [reasonIds],
    );
    await pool.end();
  }
});
