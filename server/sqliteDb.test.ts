import test from 'node:test';
import assert from 'node:assert/strict';
import { CampusSyncSqliteDb } from './sqliteDb';
import {
  validateBackup,
  validateDeadline,
  validateMessage,
} from './validation';
import {
  MessageCategory,
  PriorityLevel,
  SourceType,
} from '../src/types/entities';

test('SQLite database initializes and seeds 36 sample messages once', () => {
  const db = new CampusSyncSqliteDb(':memory:');
  try {
    const snap = db.getBootstrap();
    assert.equal(snap.storage.engine, 'sqlite');
    assert.equal(snap.messages.length, 36);
    assert.ok(snap.deadlines.length >= 6);
    assert.ok(snap.exams.length >= 5);
    assert.ok(snap.events.length >= 5);
    assert.equal(snap.user.studentName, 'Vamsi Krishna');
  } finally {
    db.close();
  }
});

test('SQLite CRUD persists manual messages and clearSampleData preserves them', () => {
  const db = new CampusSyncSqliteDb(':memory:');
  try {
    const now = Date.now();
    db.saveMessage({
      id: 'manual_test_1',
      title: 'Manual Lab Notice',
      originalMessage: 'Submit lab manual before noon.',
      groupName: 'CSE Lab',
      senderName: 'Faculty',
      receivedTimestamp: now,
      category: MessageCategory.DEADLINE,
      priority: PriorityLevel.HIGH,
      isRead: false,
      isFavourite: true,
      sourceType: SourceType.MANUAL,
      notes: 'Bring record',
      associatedDeadlineId: null,
      createdTimestamp: now,
      updatedTimestamp: now,
    });

    assert.equal(db.getBootstrap().messages.length, 37);

    db.clearSampleData();
    const afterClear = db.getBootstrap();
    assert.equal(afterClear.messages.length, 1);
    assert.equal(afterClear.messages[0].id, 'manual_test_1');
    assert.equal(afterClear.messages[0].isFavourite, true);

    db.loadSampleData();
    const afterReload = db.getBootstrap();
    assert.equal(afterReload.messages.length, 37);

    const deleted = db.deleteMessage('manual_test_1');
    assert.equal(deleted, true);
    assert.equal(db.getBootstrap().messages.length, 36);
  } finally {
    db.close();
  }
});

test('SQLite backup export and import restores full state atomically', () => {
  const source = new CampusSyncSqliteDb(':memory:');
  const target = new CampusSyncSqliteDb(':memory:');
  try {
    source.clearSampleData();
    const now = Date.now();
    source.saveMessage({
      id: 'bk_msg_1',
      title: 'Backup Check',
      originalMessage: 'Verify restore works.',
      groupName: 'Study Group',
      senderName: 'Me',
      receivedTimestamp: now,
      category: MessageCategory.ANNOUNCEMENT,
      priority: PriorityLevel.LOW,
      isRead: true,
      isFavourite: false,
      sourceType: SourceType.MANUAL,
      notes: '',
      associatedDeadlineId: null,
      createdTimestamp: now,
      updatedTimestamp: now,
    });

    const backup = source.exportBackup();
    const validated = validateBackup(backup);
    assert.equal(validated.ok, true);
    if (validated.ok) {
      target.importBackup(validated.data);
    }
    const restored = target.getBootstrap();
    assert.equal(restored.messages.length, 1);
    assert.equal(restored.messages[0].title, 'Backup Check');
  } finally {
    source.close();
    target.close();
  }
});

test('Validation rejects bad IDs, invalid enums, and malformed dates', () => {
  const badMsg = validateMessage({
    id: 'bad/id; DROP TABLE messages;--',
    title: 'Hello',
    originalMessage: 'Body',
    category: 'NOT_A_CATEGORY',
    priority: PriorityLevel.HIGH,
  });
  assert.equal(badMsg.ok, false);

  const badCategory = validateMessage({
    id: 'valid_1',
    title: 'Hello',
    originalMessage: 'Body',
    category: 'INVALID',
    priority: PriorityLevel.HIGH,
  });
  assert.equal(badCategory.ok, false);

  const badDeadline = validateDeadline({
    id: 'dl_1',
    title: 'Submit',
    dueDate: '2026/12/20',
    priority: PriorityLevel.HIGH,
  });
  assert.equal(badDeadline.ok, false);
});
