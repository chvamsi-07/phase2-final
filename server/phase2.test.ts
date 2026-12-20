import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createCampusSyncApp } from './app';
import { CampusSyncSqliteDb } from './sqliteDb';
import { validateGeminiClassificationPayload } from './geminiService';
import {
  AppLanguage,
  AuthRole,
  MessageCategory,
  PriorityLevel,
  ReminderStatus,
  SourceType,
} from '../src/types/entities';
import {
  computeDedupeKey,
  isAmbiguousGroupName,
  normalizeMessageText,
} from '../src/utils/dedupe';
import { buildDeadlineReminders, formatIsoDateIST } from '../src/utils/reminderLogic';
import { classifyMessageLocal } from '../src/utils/localClassifier';

async function startTestServer(db: CampusSyncSqliteDb, options = {}) {
  const app = createCampusSyncApp(db, options);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

async function apiJson(baseUrl: string, route: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${route}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { res, body };
}

test('Schema v3 initializes cleanly and preserves 36 seeded messages', () => {
  const db = new CampusSyncSqliteDb(':memory:');
  try {
    const snap = db.getBootstrap();
    assert.equal(snap.storage.engine, 'sqlite');
    assert.equal(snap.storage.schemaVersion, 3);
    assert.equal(snap.messages.length, 36);
    assert.ok(Array.isArray(snap.groups));
    assert.ok(Array.isArray(snap.reminders));
  } finally {
    db.close();
  }
});

test('R1: Selected group notification capture, unselected ignored, unsupported package rejected', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const srv = await startTestServer(db);
  try {
    // Save one selected group and one unselected group
    const g1 = await apiJson(srv.baseUrl, '/api/groups', {
      method: 'POST',
      body: JSON.stringify({
        id: 'grp_cse_official',
        groupName: 'CSE 3rd Year Official',
        packageName: 'com.whatsapp',
        isSelected: true,
        isAmbiguous: isAmbiguousGroupName('CSE 3rd Year Official'),
      }),
    });
    assert.equal(g1.res.status, 201);

    const g2 = await apiJson(srv.baseUrl, '/api/groups', {
      method: 'POST',
      body: JSON.stringify({
        id: 'grp_friends',
        groupName: 'Hostel Friends',
        packageName: 'com.whatsapp',
        isSelected: false,
        isAmbiguous: true,
      }),
    });
    assert.equal(g2.res.status, 201);

    // Unsupported package rejected via API
    const badPkg = await apiJson(srv.baseUrl, '/api/notifications/ingest', {
      method: 'POST',
      body: JSON.stringify({
        packageName: 'com.telegram.messenger',
        groupName: 'CSE 3rd Year Official',
        senderName: 'CR',
        messageText: 'Test message',
        receivedTimestamp: Date.now(),
      }),
    });
    assert.equal(badPkg.res.status, 400);

    // Unselected group ignored cleanly
    const unselected = await apiJson(srv.baseUrl, '/api/notifications/ingest', {
      method: 'POST',
      body: JSON.stringify({
        packageName: 'com.whatsapp',
        groupName: 'Hostel Friends',
        senderName: 'Roommate',
        messageText: 'Private weekend chat do not store',
        receivedTimestamp: Date.now(),
      }),
    });
    assert.equal(unselected.res.status, 202);
    assert.equal(unselected.body.ignored, true);
    assert.equal(unselected.body.reason, 'GROUP_NOT_SELECTED');

    // Verify private message from unselected group is NOT stored in DB
    const snapBefore = db.getBootstrap();
    assert.equal(snapBefore.messages.some((m) => m.originalMessage.includes('Private weekend chat')), false);

    // Selected group captured end-to-end
    const accepted = await apiJson(srv.baseUrl, '/api/notifications/ingest', {
      method: 'POST',
      body: JSON.stringify({
        packageName: 'com.whatsapp',
        groupName: 'CSE 3rd Year Official',
        senderName: 'Prof. Rao',
        messageText: 'DBMS assignment submission deadline is tomorrow at 5:00 PM on portal.',
        receivedTimestamp: Date.now(),
      }),
    });
    assert.equal(accepted.res.status, 201);
    assert.equal(accepted.body.ignored, false);
    assert.equal(accepted.body.duplicate, false);
    assert.equal(accepted.body.message.occurrenceCount, 1);
    assert.equal(accepted.body.message.sourceType, SourceType.WHATSAPP_NOTIFICATION);
    assert.equal(accepted.body.message.extractedTime, '17:00');
  } finally {
    await srv.close();
    db.close();
  }
});

test('R1: 10 duplicate forwarded messages collapse to 1 record with occurrenceCount = 10', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const srv = await startTestServer(db);
  try {
    await apiJson(srv.baseUrl, '/api/groups', {
      method: 'POST',
      body: JSON.stringify({
        id: 'grp_btech',
        groupName: 'BTech Notices',
        packageName: 'com.whatsapp.w4b',
        isSelected: true,
        isAmbiguous: false,
      }),
    });

    const now = Date.now();
    const variations = [
      'Exam fee deadline is 25/12/2026 before 4:00 PM.',
      '  EXAM fee   deadline is 25/12/2026 before 4:00 PM. ',
      'exam fee deadline is 25/12/2026 before 4:00 PM.\n',
    ];
    let lastId = '';
    for (let i = 0; i < 10; i += 1) {
      const resp = await apiJson(srv.baseUrl, '/api/notifications/ingest', {
        method: 'POST',
        body: JSON.stringify({
          packageName: 'com.whatsapp.w4b',
          groupName: 'btech notices',
          senderName: `Forwarder ${i}`,
          messageText: variations[i % variations.length],
          notificationId: `notif_${i}`,
          receivedTimestamp: now + i * 1000,
        }),
      });
      if (i === 0) {
        assert.equal(resp.res.status, 201);
        assert.equal(resp.body.duplicate, false);
        lastId = resp.body.message.id;
      } else {
        assert.equal(resp.res.status, 200);
        assert.equal(resp.body.duplicate, true);
        assert.equal(resp.body.message.id, lastId);
      }
      assert.equal(resp.body.message.occurrenceCount, i + 1);
    }

    const matches = db
      .getBootstrap()
      .messages.filter((m) => m.id === lastId);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].occurrenceCount, 10);

    // Pure helper sanity
    const k1 = computeDedupeKey('CSE Group', 'Hello   World!', now, 'com.whatsapp');
    const k2 = computeDedupeKey('cse group', '  hello world! ', now, 'com.whatsapp');
    assert.equal(k1, k2);
    assert.equal(normalizeMessageText('  A\n\tB  '), 'a b');
  } finally {
    await srv.close();
    db.close();
  }
});

test('R1/R2: User-confirmed category lock prevents AI or automated overwrite', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const srv = await startTestServer(db);
  try {
    const now = Date.now();
    db.saveMessage({
      id: 'lock_test_msg',
      title: 'Holiday Notice',
      originalMessage: 'Submit exam form tomorrow at 5 PM.',
      groupName: 'CSE Notices',
      senderName: 'HOD',
      receivedTimestamp: now,
      category: MessageCategory.EXAM,
      priority: PriorityLevel.HIGH,
      isRead: false,
      isFavourite: false,
      sourceType: SourceType.MANUAL,
      notes: '',
      associatedDeadlineId: null,
      createdTimestamp: now,
      updatedTimestamp: now,
    });

    // User explicitly locks category as HOLIDAY
    const locked = await apiJson(srv.baseUrl, '/api/messages/lock_test_msg/confirm-category', {
      method: 'POST',
      body: JSON.stringify({ category: MessageCategory.HOLIDAY }),
    });
    assert.equal(locked.res.status, 200);
    assert.equal(locked.body.category, MessageCategory.HOLIDAY);
    assert.equal(locked.body.categoryConfirmedByUser, true);

    // Local automated reclassification tries to flip it back to DEADLINE/EXAM
    const reclassified = await apiJson(srv.baseUrl, '/api/ai/classify', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'local',
        messageId: 'lock_test_msg',
        text: 'Submit exam form tomorrow at 5 PM.',
        referenceTimestamp: now,
      }),
    });
    assert.equal(reclassified.res.status, 200);
    assert.equal(reclassified.body.updatedMessage.category, MessageCategory.HOLIDAY);
    assert.equal(reclassified.body.updatedMessage.categoryConfirmedByUser, true);

    // Direct saveMessage with categoryConfirmedByUser: false cannot overwrite category either
    const attemptedOverwrite = db.saveMessage({
      id: 'lock_test_msg',
      title: 'Holiday Notice',
      originalMessage: 'Submit exam form tomorrow at 5 PM.',
      groupName: 'CSE Notices',
      senderName: 'HOD',
      receivedTimestamp: now,
      category: MessageCategory.DEADLINE,
      priority: PriorityLevel.HIGH,
      isRead: true,
      isFavourite: false,
      sourceType: SourceType.MANUAL,
      notes: 'updated note',
      associatedDeadlineId: null,
      createdTimestamp: now,
      updatedTimestamp: now + 5000,
      categoryConfirmedByUser: false,
    });
    assert.equal(attemptedOverwrite.category, MessageCategory.HOLIDAY);
    assert.equal(attemptedOverwrite.categoryConfirmedByUser, true);
    assert.equal(attemptedOverwrite.notes, 'updated note');
  } finally {
    await srv.close();
    db.close();
  }
});

test('R2: Gemini structured output validator never invents missing time and rejects bad dates', () => {
  const validNoTime = validateGeminiClassificationPayload(
    {
      category: 'ASSIGNMENT',
      title: 'OS Assignment 3',
      summary: 'Submit OS assignment on Friday.',
      subject: 'Operating Systems',
      deadline: { date: '2026-12-25', time: null, timezone: 'Asia/Kolkata' },
      confidence: 0.91,
      requiresConfirmation: true,
      language: 'en',
    },
    'Submit OS assignment on Friday.'
  );
  assert.equal(validNoTime.category, MessageCategory.ASSIGNMENT);
  assert.equal(validNoTime.deadline.date, '2026-12-25');
  assert.equal(validNoTime.deadline.time, null);
  assert.equal(validNoTime.language, AppLanguage.EN);

  const badDateTime = validateGeminiClassificationPayload(
    {
      category: 'DEADLINE',
      title: 'Bad Date Test',
      summary: 'Test',
      subject: null,
      deadline: { date: '2026-02-31', time: '25:99', timezone: 'Asia/Kolkata' },
      confidence: 1.5,
      requiresConfirmation: false,
      language: 'en',
    },
    'Submit soon'
  );
  assert.equal(badDateTime.deadline.date, null);
  assert.equal(badDateTime.deadline.time, null);
  assert.equal(badDateTime.confidence, 1);

  // Local classifier also leaves time null when not stated
  const localNoTime = classifyMessageLocal('Submit DBMS assignment tomorrow.', Date.UTC(2026, 11, 19, 4, 0, 0));
  assert.equal(localNoTime.deadline.date, '2026-12-20');
  assert.equal(localNoTime.deadline.time, null);
});

test('R3: Calendar confirmation prevents duplicates, schedules 24h & 1h reminders, and handles past/completed/deleted', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const srv = await startTestServer(db);
  try {
    // Choose a date far enough in the future (7 days ahead in IST)
    const futureDate = formatIsoDateIST(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const first = await apiJson(srv.baseUrl, '/api/deadlines/dl_confirm_1/confirm-calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'AI Mini Project Demo',
        dueDate: futureDate,
        dueTime: '14:00',
        subject: 'Artificial Intelligence',
        description: 'Bring working repo and slides.',
        messageId: null,
      }),
    });
    assert.equal(first.res.status, 201);
    assert.equal(first.body.duplicatePrevented, false);
    assert.equal(first.body.deadline.confirmedByUser, true);
    const eventId = first.body.event.id;
    assert.ok(eventId);
    assert.equal(first.body.reminders.length, 2);
    assert.ok(first.body.reminders.every((r: { status: string }) => r.status === ReminderStatus.SCHEDULED));

    // Confirming same deadline again must prevent duplicate calendar event
    const second = await apiJson(srv.baseUrl, '/api/deadlines/dl_confirm_1/confirm-calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'AI Mini Project Demo',
        dueDate: futureDate,
        dueTime: '15:00',
        subject: 'Artificial Intelligence',
        description: 'Updated time.',
        messageId: null,
      }),
    });
    assert.equal(second.res.status, 200);
    assert.equal(second.body.duplicatePrevented, true);
    assert.equal(second.body.event.id, eventId);
    assert.equal(
      db.getBootstrap().events.filter((e) => e.id === eventId).length,
      1
    );

    // Pure reminder builder marks past and completed deadlines properly
    const pastReminders = buildDeadlineReminders(
      {
        id: 'dl_past',
        title: 'Old Task',
        description: '',
        subject: 'CS',
        groupName: '',
        dueDate: '2020-01-01',
        dueTime: '09:00',
        priority: PriorityLevel.LOW,
        isCompleted: false,
        associatedMessageId: null,
        sourceType: SourceType.MANUAL,
        createdTimestamp: 0,
        updatedTimestamp: 0,
      },
      Date.now(),
      true
    );
    assert.ok(pastReminders.every((r) => r.status === ReminderStatus.SKIPPED_PAST));

    const completedReminders = buildDeadlineReminders(
      {
        id: 'dl_done',
        title: 'Done Task',
        description: '',
        subject: 'CS',
        groupName: '',
        dueDate: futureDate,
        dueTime: '14:00',
        priority: PriorityLevel.LOW,
        isCompleted: true,
        associatedMessageId: null,
        sourceType: SourceType.MANUAL,
        createdTimestamp: 0,
        updatedTimestamp: 0,
      },
      Date.now(),
      true
    );
    assert.ok(completedReminders.every((r) => r.status === ReminderStatus.COMPLETED));

    // Deleting deadline cancels its scheduled reminders
    const delRes = await apiJson(srv.baseUrl, '/api/deadlines/dl_confirm_1', { method: 'DELETE' });
    assert.equal(delRes.res.status, 200);
    const remainingReminders = db
      .listReminders()
      .filter((r) => r.deadlineId === 'dl_confirm_1');
    assert.ok(remainingReminders.every((r) => r.status === ReminderStatus.CANCELLED));

    // Daily digest endpoint works
    const digest = await apiJson(srv.baseUrl, '/api/digest/today');
    assert.equal(digest.res.status, 200);
    assert.equal(typeof digest.body.date, 'string');
    assert.ok(Array.isArray(digest.body.deadlines));
  } finally {
    await srv.close();
    db.close();
  }
});

test('R4: Auth hashing, first-run admin claim, 401/403 RBAC, tampered tokens, and non-sensitive audit logs', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const prevPasscode = process.env.ADMIN_PASSCODE;
  delete process.env.ADMIN_PASSCODE;
  const srv = await startTestServer(db, { authRateLimitMax: 50 });
  try {
    // Unauthenticated access to protected endpoints returns 401
    const noAuthAudit = await apiJson(srv.baseUrl, '/api/audit');
    assert.equal(noAuthAudit.res.status, 401);
    const noAuthMe = await apiJson(srv.baseUrl, '/api/auth/me');
    assert.equal(noAuthMe.res.status, 401);

    // Tampered token returns 401
    const tampered = await apiJson(srv.baseUrl, '/api/auth/me', {
      headers: { Authorization: 'Bearer fake.tampered.token' },
    });
    assert.equal(tampered.res.status, 401);

    // Register student
    const studentPass = 'StudentSecret!123';
    const regStudent = await apiJson(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'student1@college.edu',
        password: studentPass,
        displayName: 'Ravi Kumar',
      }),
    });
    assert.equal(regStudent.res.status, 201);
    assert.equal(regStudent.body.user.role, AuthRole.STUDENT);
    assert.equal('passwordHash' in regStudent.body.user, false);
    const studentToken = regStudent.body.token as string;

    // Stored hash uses scrypt$ prefix
    const storedStudent = db.getAuthUserWithHashByEmail('student1@college.edu');
    assert.ok(storedStudent?.passwordHash.startsWith('scrypt$'));
    assert.equal(storedStudent?.passwordHash.includes(studentPass), false);

    // Student cannot access admin endpoints (403)
    const studentAudit = await apiJson(srv.baseUrl, '/api/audit', {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(studentAudit.res.status, 403);
    const studentUsers = await apiJson(srv.baseUrl, '/api/admin/users', {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(studentUsers.res.status, 403);

    // Claim first admin succeeds once
    const adminPass = 'AdminSecret!456';
    const claim1 = await apiJson(srv.baseUrl, '/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@college.edu',
        password: adminPass,
        displayName: 'Campus Admin',
      }),
    });
    assert.equal(claim1.res.status, 201);
    assert.equal(claim1.body.user.role, AuthRole.ADMIN);
    const adminToken = claim1.body.token as string;

    // Second admin claim is rejected (403)
    const claim2 = await apiJson(srv.baseUrl, '/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({
        email: 'attacker@college.edu',
        password: 'AttackerPassword!789',
        displayName: 'Attacker',
      }),
    });
    assert.equal(claim2.res.status, 403);

    // Create a private message and verify audit log never records its body or passwords
    const privateText = 'SUPER_PRIVATE_MEDICAL_LEAVE_EXPLANATION_9988';
    await apiJson(srv.baseUrl, '/api/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        id: 'priv_msg_audit_check',
        title: 'Leave request',
        originalMessage: privateText,
        groupName: 'Personal entry',
        senderName: 'Ravi',
        category: MessageCategory.ANNOUNCEMENT,
        priority: PriorityLevel.MEDIUM,
        sourceType: SourceType.MANUAL,
      }),
    });

    // Admin can read audit logs and users
    const adminAudit = await apiJson(srv.baseUrl, '/api/audit', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminAudit.res.status, 200);
    assert.ok(adminAudit.body.logs.length >= 4);

    const serializedLogs = JSON.stringify(adminAudit.body.logs);
    assert.equal(serializedLogs.includes(privateText), false);
    assert.equal(serializedLogs.includes(studentPass), false);
    assert.equal(serializedLogs.includes(adminPass), false);
    assert.ok(adminAudit.body.logs.some((l: { result: string }) => l.result === 'DENIED'));

    const adminUsers = await apiJson(srv.baseUrl, '/api/admin/users', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminUsers.res.status, 200);
    assert.equal(adminUsers.body.users.length, 2);
  } finally {
    if (prevPasscode !== undefined) process.env.ADMIN_PASSCODE = prevPasscode;
    await srv.close();
    db.close();
  }
});

test('R4: Sliding-window rate limiter enforces HTTP 429 with Retry-After', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const srv = await startTestServer(db, { authRateLimitMax: 3, rateLimitWindowMs: 60_000 });
  try {
    for (let i = 0; i < 3; i += 1) {
      const attempt = await apiJson(srv.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'nobody@college.edu', password: 'wrongpassword' }),
      });
      assert.equal(attempt.res.status, 401);
    }
    const blocked = await apiJson(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nobody@college.edu', password: 'wrongpassword' }),
    });
    assert.equal(blocked.res.status, 429);
    assert.ok(blocked.res.headers.get('retry-after'));
  } finally {
    await srv.close();
    db.close();
  }
});

test('R5: Phase-2 locale files exist and contain required new translation sections', () => {
  const localesDir = path.resolve(process.cwd(), 'src/locales');
  for (const lang of ['en', 'te', 'hi']) {
    const json = JSON.parse(fs.readFileSync(path.join(localesDir, `${lang}.json`), 'utf8'));
    for (const section of ['modals', 'calendarConfirm', 'auth', 'whatsapp', 'admin', 'phase2']) {
      assert.ok(json[section] && typeof json[section] === 'object', `Missing ${section} in ${lang}.json`);
    }
  }
});

test('API unknown routes always return application/json instead of HTML fallback', async () => {
  const db = new CampusSyncSqliteDb(':memory:');
  const srv = await startTestServer(db);
  try {
    const res = await fetch(`${srv.baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    assert.ok((res.headers.get('content-type') || '').includes('application/json'));
    const body = (await res.json()) as { error?: string };
    assert.ok(body.error);
  } finally {
    await srv.close();
    db.close();
  }
});
