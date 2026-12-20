import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarMonthGrid,
  buildIcsEventContent,
  computeDashboardStats,
  daysRemaining,
  filterAndSortDeadlines,
  filterAndSortMessages,
  getDeadlineStatus,
  getGreetingByHour,
} from './academicLogic';
import {
  AppLanguage,
  DeadlineEntity,
  EventType,
  ExamEntity,
  ExamType,
  MessageCategory,
  MessageEntity,
  PriorityLevel,
  SourceType,
} from '../types/entities';

const FIXED_NOW = new Date(2026, 11, 18, 10, 30, 0); // Dec 18, 2026

function makeMsg(overrides: Partial<MessageEntity>): MessageEntity {
  return {
    id: 'm1',
    title: 'Sample',
    originalMessage: 'Body text',
    groupName: 'CSE-A',
    senderName: 'Faculty',
    receivedTimestamp: 1000,
    category: MessageCategory.ANNOUNCEMENT,
    priority: PriorityLevel.MEDIUM,
    isRead: false,
    isFavourite: false,
    sourceType: SourceType.SAMPLE,
    notes: '',
    associatedDeadlineId: null,
    createdTimestamp: 1000,
    updatedTimestamp: 1000,
    ...overrides,
  };
}

function makeDeadline(overrides: Partial<DeadlineEntity>): DeadlineEntity {
  return {
    id: 'd1',
    title: 'Report',
    description: 'Submit PDF',
    subject: 'OS',
    groupName: 'CSE-A',
    dueDate: '2026-12-20',
    dueTime: '17:00',
    priority: PriorityLevel.HIGH,
    isCompleted: false,
    associatedMessageId: null,
    sourceType: SourceType.MANUAL,
    createdTimestamp: 1000,
    updatedTimestamp: 1000,
    ...overrides,
  };
}

test('daysRemaining computes overdue, today, tomorrow, and future accurately', () => {
  assert.equal(daysRemaining('2026-12-16', FIXED_NOW), -2);
  assert.equal(daysRemaining('2026-12-18', FIXED_NOW), 0);
  assert.equal(daysRemaining('2026-12-19', FIXED_NOW), 1);
  assert.equal(daysRemaining('2026-12-25', FIXED_NOW), 7);
});

test('getDeadlineStatus maps dates and completion properly', () => {
  assert.equal(getDeadlineStatus(makeDeadline({ dueDate: '2026-12-17' }), FIXED_NOW), 'OVERDUE');
  assert.equal(getDeadlineStatus(makeDeadline({ dueDate: '2026-12-18' }), FIXED_NOW), 'DUE_TODAY');
  assert.equal(getDeadlineStatus(makeDeadline({ dueDate: '2026-12-19' }), FIXED_NOW), 'DUE_TOMORROW');
  assert.equal(getDeadlineStatus(makeDeadline({ dueDate: '2026-12-24' }), FIXED_NOW), 'UPCOMING');
  assert.equal(
    getDeadlineStatus(makeDeadline({ dueDate: '2026-12-17', isCompleted: true }), FIXED_NOW),
    'COMPLETED'
  );
});

test('filterAndSortMessages supports category, search, unread, fav, and priority sorting', () => {
  const list: MessageEntity[] = [
    makeMsg({
      id: '1',
      title: 'Fest registration',
      category: MessageCategory.ANNOUNCEMENT,
      priority: PriorityLevel.LOW,
      receivedTimestamp: 300,
      isRead: true,
    }),
    makeMsg({
      id: '2',
      title: 'Project report due',
      category: MessageCategory.DEADLINE,
      priority: PriorityLevel.HIGH,
      receivedTimestamp: 100,
      isFavourite: true,
      groupName: 'CSE Final Year',
    }),
    makeMsg({
      id: '3',
      title: 'Telugu assignment',
      originalMessage: 'Unit 3 assignment repu submit cheyandi',
      category: MessageCategory.ASSIGNMENT,
      priority: PriorityLevel.MEDIUM,
      receivedTimestamp: 200,
    }),
  ];

  assert.deepEqual(
    filterAndSortMessages(list, {
      categories: [],
      searchQuery: '',
      unreadOnly: false,
      favouritesOnly: false,
      sortOrder: 'PRIORITY',
    }).map((m) => m.id),
    ['2', '3', '1']
  );

  assert.deepEqual(
    filterAndSortMessages(list, {
      categories: [MessageCategory.DEADLINE, MessageCategory.ASSIGNMENT],
      searchQuery: 'repu',
      unreadOnly: true,
      favouritesOnly: false,
      sortOrder: 'NEWEST',
    }).map((m) => m.id),
    ['3']
  );

  assert.deepEqual(
    filterAndSortMessages(list, {
      categories: [],
      searchQuery: 'cse final',
      unreadOnly: false,
      favouritesOnly: true,
      sortOrder: 'OLDEST',
    }).map((m) => m.id),
    ['2']
  );
});

test('filterAndSortDeadlines filters overdue and sorts pending before completed', () => {
  const list = [
    makeDeadline({ id: 'overdue', dueDate: '2026-12-16', isCompleted: false }),
    makeDeadline({ id: 'done', dueDate: '2026-12-15', isCompleted: true }),
    makeDeadline({ id: 'soon', dueDate: '2026-12-19', isCompleted: false }),
  ];

  assert.deepEqual(
    filterAndSortDeadlines(list, 'OVERDUE', '', FIXED_NOW).map((d) => d.id),
    ['overdue']
  );
  assert.deepEqual(
    filterAndSortDeadlines(list, 'ALL', '', FIXED_NOW).map((d) => d.id),
    ['overdue', 'soon', 'done']
  );
});

test('computeDashboardStats tallies live counts accurately', () => {
  const msgs = [
    makeMsg({ id: '1', category: MessageCategory.ASSIGNMENT, isRead: false }),
    makeMsg({ id: '2', category: MessageCategory.ASSIGNMENT, isRead: true }),
    makeMsg({ id: '3', category: MessageCategory.CIRCULAR, isRead: false }),
  ];
  const deadlines = [
    makeDeadline({ id: 'd1', dueDate: '2026-12-17', isCompleted: false }),
    makeDeadline({ id: 'd2', dueDate: '2026-12-20', isCompleted: false }),
    makeDeadline({ id: 'd3', dueDate: '2026-12-21', isCompleted: true }),
  ];
  const exams: ExamEntity[] = [
    {
      id: 'e1',
      title: 'DBMS Internal',
      subject: 'DBMS',
      examDate: '2026-12-22',
      startTime: '09:30',
      endTime: '11:30',
      examType: ExamType.INTERNAL,
      venue: 'Block B',
      instructions: '',
      groupName: 'CSE-A',
      isCompleted: false,
      sourceType: SourceType.SAMPLE,
    },
    {
      id: 'e2',
      title: 'Past Quiz',
      subject: 'CN',
      examDate: '2026-12-10',
      startTime: '10:00',
      endTime: '11:00',
      examType: ExamType.INTERNAL,
      venue: 'Room 101',
      instructions: '',
      groupName: 'CSE-A',
      isCompleted: true,
      sourceType: SourceType.SAMPLE,
    },
  ];

  const stats = computeDashboardStats(msgs, deadlines, exams, FIXED_NOW);
  assert.deepEqual(stats, {
    pendingDeadlines: 2,
    overdueDeadlines: 1,
    upcomingExams: 1,
    assignmentsCount: 2,
    unreadMessages: 2,
    totalMessages: 3,
  });
});

test('buildCalendarMonthGrid returns 42 aligned cells for December 2026', () => {
  const grid = buildCalendarMonthGrid(2026, 11);
  assert.equal(grid.length, 42);
  const decCells = grid.filter((c) => c.inCurrentMonth);
  assert.equal(decCells.length, 31);
  assert.equal(decCells[0].dateKey, '2026-12-01');
  assert.equal(decCells[30].dateKey, '2026-12-31');
});

test('buildIcsEventContent emits valid VCALENDAR payload', () => {
  const ics = buildIcsEventContent({
    id: 'evt_1',
    title: 'DBMS Exam',
    description: 'Carry hall ticket, ID card',
    eventType: EventType.EXAM,
    startDate: '2026-12-22',
    endDate: '2026-12-22',
    sourceMessageId: null,
    sourceType: SourceType.MANUAL,
    createdTimestamp: 1000,
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261222/);
  assert.match(ics, /DTEND;VALUE=DATE:20261223/);
  assert.match(ics, /SUMMARY:DBMS Exam/);
  assert.match(ics, /Carry hall ticket\\, ID card/);
});

test('getGreetingByHour localizes correctly', () => {
  assert.equal(getGreetingByHour(9, AppLanguage.EN), 'Good morning');
  assert.equal(getGreetingByHour(14, AppLanguage.EN), 'Good afternoon');
  assert.equal(getGreetingByHour(19, AppLanguage.EN), 'Good evening');
  assert.equal(getGreetingByHour(9, AppLanguage.TE), 'శుభోదయం');
  assert.equal(getGreetingByHour(19, AppLanguage.HI), 'शुभ संध्या');
});
