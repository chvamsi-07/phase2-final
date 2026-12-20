import express, { NextFunction, Request, Response } from 'express';
import {
  AuthenticatedRequest,
  extractBearerToken,
  hashPassword,
  isAdminPasscodeConfigured,
  optionalAuth,
  requireAuth,
  requireRole,
  signAuthToken,
  verifyAdminPasscode,
  verifyAuthToken,
  verifyPassword,
} from './auth';
import { classifyMessageWithGemini, getGeminiStatus } from './geminiService';
import { createSlidingWindowRateLimiter } from './rateLimit';
import { CampusSyncSqliteDb } from './sqliteDb';
import {
  validateAiClassifyRequest,
  validateAuthLogin,
  validateAuthRegister,
  validateBackup,
  validateConfirmCalendarRequest,
  validateDeadline,
  validateEvent,
  validateExam,
  validateIdParam,
  validateMessage,
  validateNotificationIngest,
  validateSettings,
  validateUser,
  validateWhatsAppGroup,
} from './validation';
import { AuthRole, MessageCategory } from '../src/types/entities';
import { classifyMessageLocal } from '../src/utils/localClassifier';
import { buildDailyDigest, formatIsoDateIST } from '../src/utils/reminderLogic';

export interface CampusSyncServerOptions {
  authRateLimitMax?: number;
  mutationRateLimitMax?: number;
  aiRateLimitMax?: number;
  adminRateLimitMax?: number;
  rateLimitWindowMs?: number;
}

const VALID_CATEGORIES = new Set<string>(Object.values(MessageCategory));

export function createCampusSyncApp(db: CampusSyncSqliteDb, options: CampusSyncServerOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  const windowMs = options.rateLimitWindowMs ?? 60_000;
  const authLimiter = createSlidingWindowRateLimiter({
    keyPrefix: 'auth',
    windowMs,
    max: options.authRateLimitMax ?? 25,
    message: 'Too many authentication attempts. Please try again shortly.',
  });
  const mutationLimiter = createSlidingWindowRateLimiter({
    keyPrefix: 'mutate',
    windowMs,
    max: options.mutationRateLimitMax ?? 120,
    message: 'Too many update requests. Please try again shortly.',
  });
  const aiLimiter = createSlidingWindowRateLimiter({
    keyPrefix: 'ai',
    windowMs,
    max: options.aiRateLimitMax ?? 30,
    message: 'AI classification rate limit reached. Please wait a moment.',
  });
  const adminLimiter = createSlidingWindowRateLimiter({
    keyPrefix: 'admin',
    windowMs,
    max: options.adminRateLimitMax ?? 40,
    message: 'Admin endpoint rate limit reached. Please wait a moment.',
  });

  // Reject tampered Authorization headers cleanly across API routes
  app.use('/api', (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyAuthToken(token);
      if (!payload) {
        return res.status(401).json({ error: 'Invalid or expired session token.' });
      }
      req.authUser = payload;
    }
    return next();
  });

  // Health & status (exempt from rate limits)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, engine: 'sqlite', dbFile: db.displayPath });
  });

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    res.json(getGeminiStatus());
  });

  // Auth routes
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    res.json(db.getAuthStatus(isAdminPasscodeConfigured()));
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser ? db.getAuthUserById(req.authUser.sub) : null;
    if (!user) return res.status(401).json({ error: 'Account not found.' });
    return res.json({ user });
  });

  app.post('/api/auth/register', authLimiter, async (req: Request, res: Response) => {
    const parsed = validateAuthRegister(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const existing = db.getAuthUserWithHashByEmail(parsed.data.email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    try {
      const passwordHash = await hashPassword(parsed.data.password);
      const user = db.createAuthUser({
        email: parsed.data.email,
        displayName: parsed.data.displayName || 'Student',
        role: AuthRole.STUDENT,
        passwordHash,
        preferredLanguage: parsed.data.preferredLanguage,
      });
      const token = signAuthToken(user);
      db.recordAuditLog({
        userId: user.id,
        role: user.role,
        action: 'AUTH_REGISTER_STUDENT',
        recordId: user.id,
        result: 'SUCCESS',
      });
      return res.status(201).json({ user, token });
    } catch {
      return res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/claim-admin', authLimiter, async (req: Request, res: Response) => {
    const parsed = validateAuthRegister(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const passcodeRequired = isAdminPasscodeConfigured();
    if (passcodeRequired) {
      if (!parsed.data.adminPasscode || !verifyAdminPasscode(parsed.data.adminPasscode)) {
        db.recordAuditLog({
          userId: 'anonymous',
          role: 'anonymous',
          action: 'AUTH_CLAIM_ADMIN',
          result: 'DENIED',
          metadata: { reason: 'invalid_passcode' },
        });
        return res.status(403).json({ error: 'Invalid admin setup passcode.' });
      }
    } else {
      const status = db.getAuthStatus(false);
      if (status.hasAdmin) {
        db.recordAuditLog({
          userId: 'anonymous',
          role: 'anonymous',
          action: 'AUTH_CLAIM_ADMIN',
          result: 'DENIED',
          metadata: { reason: 'already_claimed' },
        });
        return res.status(403).json({ error: 'An admin account already exists. Please sign in.' });
      }
    }

    const existing = db.getAuthUserWithHashByEmail(parsed.data.email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    try {
      const passwordHash = await hashPassword(parsed.data.password);
      const user = db.createAuthUser({
        email: parsed.data.email,
        displayName: parsed.data.displayName || 'Admin',
        role: AuthRole.ADMIN,
        passwordHash,
        preferredLanguage: parsed.data.preferredLanguage,
      });
      const token = signAuthToken(user);
      db.recordAuditLog({
        userId: user.id,
        role: user.role,
        action: 'AUTH_CLAIM_ADMIN',
        recordId: user.id,
        result: 'SUCCESS',
      });
      return res.status(201).json({ user, token });
    } catch {
      return res.status(500).json({ error: 'Failed to create admin account.' });
    }
  });

  app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    const parsed = validateAuthLogin(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const record = db.getAuthUserWithHashByEmail(parsed.data.email);
    if (!record) {
      db.recordAuditLog({
        userId: 'anonymous',
        role: 'anonymous',
        action: 'AUTH_LOGIN',
        result: 'DENIED',
        metadata: { reason: 'invalid_credentials' },
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const ok = await verifyPassword(parsed.data.password, record.passwordHash);
    if (!ok) {
      db.recordAuditLog({
        userId: record.user.id,
        role: record.user.role,
        action: 'AUTH_LOGIN',
        recordId: record.user.id,
        result: 'DENIED',
        metadata: { reason: 'invalid_credentials' },
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signAuthToken(record.user);
    db.recordAuditLog({
      userId: record.user.id,
      role: record.user.role,
      action: 'AUTH_LOGIN',
      recordId: record.user.id,
      result: 'SUCCESS',
    });
    return res.json({ user: record.user, token });
  });

  // Bootstrap & local single-user state
  app.get('/api/bootstrap', optionalAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json(db.getBootstrap());
  });

  // Messages
  app.post('/api/messages', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateMessage(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const saved = db.saveMessage({
      ...parsed.data,
      ownerUserId: req.authUser?.sub ?? parsed.data.ownerUserId ?? null,
    });
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'MESSAGE_CREATE',
      recordId: saved.id,
      result: 'SUCCESS',
      metadata: { category: saved.category, sourceType: saved.sourceType },
    });
    return res.status(201).json(saved);
  });

  app.put('/api/messages/:id', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const parsed = validateMessage(req.body, idRes.data);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const saved = db.saveMessage(parsed.data);
    return res.json(saved);
  });

  app.post('/api/messages/:id/confirm-category', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const category = typeof req.body?.category === 'string' ? req.body.category : '';
    if (!VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid message category.' });
    }
    const updated = db.confirmMessageCategory(idRes.data, category as MessageCategory);
    if (!updated) return res.status(404).json({ error: 'Message not found.' });
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'MESSAGE_CATEGORY_CONFIRM',
      recordId: updated.id,
      result: 'SUCCESS',
      metadata: { category: updated.category, locked: true },
    });
    return res.json(updated);
  });

  app.delete('/api/messages/:id', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const deleted = db.deleteMessage(idRes.data);
    if (!deleted) return res.status(404).json({ error: 'Message not found.' });
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'MESSAGE_DELETE',
      recordId: idRes.data,
      result: 'SUCCESS',
    });
    return res.json({ deleted: true });
  });

  // WhatsApp Groups & Notification Ingestion
  app.get('/api/groups', (_req: Request, res: Response) => {
    res.json({ groups: db.listGroups() });
  });

  app.post('/api/groups', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateWhatsAppGroup(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const saved = db.saveGroup(parsed.data);
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'GROUP_SAVE',
      recordId: saved.id,
      result: 'SUCCESS',
      metadata: { isSelected: saved.isSelected, packageName: saved.packageName },
    });
    return res.status(201).json(saved);
  });

  app.put('/api/groups/:id', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const parsed = validateWhatsAppGroup(req.body, idRes.data);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const saved = db.saveGroup(parsed.data);
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'GROUP_TOGGLE',
      recordId: saved.id,
      result: 'SUCCESS',
      metadata: { isSelected: saved.isSelected },
    });
    return res.json(saved);
  });

  app.delete('/api/groups/:id', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const deleted = db.deleteGroup(idRes.data);
    if (!deleted) return res.status(404).json({ error: 'Group not found.' });
    return res.json({ deleted: true });
  });

  app.post('/api/notifications/ingest', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateNotificationIngest(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const result = db.ingestNotificationMessage({
      ...parsed.data,
      ownerUserId: req.authUser?.sub ?? null,
    });
    if (!result.ignored && result.message) {
      db.recordAuditLog({
        userId: req.authUser?.sub ?? 'notification_bridge',
        role: req.authUser?.role ?? 'student',
        action: result.duplicate ? 'NOTIFICATION_DEDUPE' : 'NOTIFICATION_INGEST',
        recordId: result.message.id,
        result: 'SUCCESS',
        metadata: {
          packageName: parsed.data.packageName,
          occurrenceCount: result.message.occurrenceCount ?? 1,
          duplicate: result.duplicate,
        },
      });
    }
    return res.status(result.ignored ? 202 : result.duplicate ? 200 : 201).json(result);
  });

  // Hybrid Classification (Local fast path + Gemini server-side enrichment)
  app.post('/api/ai/classify', aiLimiter, optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateAiClassifyRequest(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const useLocalOnly = req.body?.mode === 'local';
    if (useLocalOnly) {
      const start = performance.now();
      const result = classifyMessageLocal(parsed.data.text, parsed.data.referenceTimestamp);
      const latencyMs = Math.max(0, Math.round((performance.now() - start) * 100) / 100);
      const updatedMessage = parsed.data.messageId
        ? db.applyAiClassificationToMessage(parsed.data.messageId, result, 'LOCAL', Math.round(latencyMs))
        : null;
      return res.json({ engine: 'LOCAL', result, latencyMs, updatedMessage });
    }

    const status = getGeminiStatus();
    if (!status.configured) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Local classification remains available.',
        configured: false,
      });
    }

    try {
      const { result, latencyMs, model } = await classifyMessageWithGemini(
        parsed.data.text,
        parsed.data.referenceTimestamp,
        parsed.data.groupName
      );
      const updatedMessage = parsed.data.messageId
        ? db.applyAiClassificationToMessage(parsed.data.messageId, result, 'GEMINI', latencyMs)
        : null;

      db.recordAuditLog({
        userId: req.authUser?.sub ?? 'local_student',
        role: req.authUser?.role ?? 'student',
        action: 'AI_CLASSIFY_GEMINI',
        recordId: parsed.data.messageId ?? null,
        result: 'SUCCESS',
        metadata: { category: result.category, confidence: result.confidence, latencyMs, model },
      });

      return res.json({ engine: 'GEMINI', model, result, latencyMs, updatedMessage });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini classification failed.';
      db.recordAuditLog({
        userId: req.authUser?.sub ?? 'local_student',
        role: req.authUser?.role ?? 'student',
        action: 'AI_CLASSIFY_GEMINI',
        recordId: parsed.data.messageId ?? null,
        result: 'ERROR',
        metadata: { reason: message.slice(0, 100) },
      });
      const statusCode = /timed out/i.test(message) ? 504 : 502;
      return res.status(statusCode).json({ error: message });
    }
  });

  app.get('/api/classifications', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const messageId = typeof req.query.messageId === 'string' && validateIdParam(req.query.messageId).ok
      ? req.query.messageId
      : undefined;
    res.json({ results: db.listClassificationResults(messageId) });
  });

  // Deadlines, Calendar Confirmation & Reminders
  app.post('/api/deadlines', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateDeadline(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const saved = db.saveDeadline({
      ...parsed.data,
      ownerUserId: req.authUser?.sub ?? parsed.data.ownerUserId ?? null,
    });
    return res.status(201).json(saved);
  });

  app.put('/api/deadlines/:id', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const parsed = validateDeadline(req.body, idRes.data);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    return res.json(db.saveDeadline(parsed.data));
  });

  app.post('/api/deadlines/:id/confirm-calendar', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const parsed = validateConfirmCalendarRequest(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const out = db.confirmDeadlineCalendarEvent(idRes.data, {
      ...parsed.data,
      ownerUserId: req.authUser?.sub ?? null,
    });
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'CALENDAR_CONFIRM_DEADLINE',
      recordId: idRes.data,
      result: 'SUCCESS',
      metadata: {
        calendarEventId: out.event.id,
        duplicatePrevented: out.duplicatePrevented,
        dueDate: out.deadline.dueDate,
      },
    });
    return res.status(out.duplicatePrevented ? 200 : 201).json(out);
  });

  app.delete('/api/deadlines/:id', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const deleted = db.deleteDeadline(idRes.data);
    if (!deleted) return res.status(404).json({ error: 'Deadline not found.' });
    return res.json({ deleted: true });
  });

  app.get('/api/reminders', (_req: Request, res: Response) => {
    res.json({ reminders: db.listReminders() });
  });

  app.get('/api/digest/today', (_req: Request, res: Response) => {
    const snap = db.getBootstrap();
    const dateIso = formatIsoDateIST();
    res.json(buildDailyDigest(snap.deadlines, snap.exams, snap.events, snap.messages, dateIso));
  });

  // Exams
  app.post('/api/exams', mutationLimiter, (req: Request, res: Response) => {
    const parsed = validateExam(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    return res.status(201).json(db.saveExam(parsed.data));
  });

  app.put('/api/exams/:id', mutationLimiter, (req: Request, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const parsed = validateExam(req.body, idRes.data);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    return res.json(db.saveExam(parsed.data));
  });

  app.delete('/api/exams/:id', mutationLimiter, (req: Request, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const deleted = db.deleteExam(idRes.data);
    if (!deleted) return res.status(404).json({ error: 'Exam not found.' });
    return res.json({ deleted: true });
  });

  // Calendar Events
  app.post('/api/events', mutationLimiter, (req: Request, res: Response) => {
    const parsed = validateEvent(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    return res.status(201).json(db.saveEvent(parsed.data));
  });

  app.put('/api/events/:id', mutationLimiter, (req: Request, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const parsed = validateEvent(req.body, idRes.data);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    return res.json(db.saveEvent(parsed.data));
  });

  app.delete('/api/events/:id', mutationLimiter, (req: Request, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const deleted = db.deleteEvent(idRes.data);
    if (!deleted) return res.status(404).json({ error: 'Event not found.' });
    return res.json({ deleted: true });
  });

  // User & Settings
  app.put('/api/user', mutationLimiter, (req: Request, res: Response) => {
    const parsed = validateUser(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    return res.json(db.saveUser(parsed.data));
  });

  app.put('/api/settings', mutationLimiter, optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateSettings(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const saved = db.saveSettings(parsed.data);
    db.recordAuditLog({
      userId: req.authUser?.sub ?? 'local_student',
      role: req.authUser?.role ?? 'student',
      action: 'SETTINGS_UPDATE',
      recordId: saved.id,
      result: 'SUCCESS',
      metadata: {
        preferredLanguage: saved.preferredLanguage,
        notificationsEnabled: saved.notificationsEnabled,
        dailyDigestEnabled: saved.dailyDigestEnabled,
      },
    });
    return res.json(saved);
  });

  // Sample data lifecycle
  app.post('/api/sample/load', mutationLimiter, (_req: Request, res: Response) => {
    db.loadSampleData();
    return res.json(db.getBootstrap());
  });

  app.post('/api/sample/clear', mutationLimiter, (_req: Request, res: Response) => {
    db.clearSampleData();
    return res.json(db.getBootstrap());
  });

  // JSON Backup export/import
  app.get('/api/backup', (_req: Request, res: Response) => {
    return res.json(db.exportBackup());
  });

  app.post('/api/backup', mutationLimiter, (req: Request, res: Response) => {
    const parsed = validateBackup(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    db.importBackup(parsed.data);
    return res.json(db.getBootstrap());
  });

  // Admin-only RBAC endpoints (strict 401 unauthenticated / 403 student)
  const recordAdminDenial = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      db.recordAuditLog({
        userId: 'anonymous',
        role: 'anonymous',
        action: `ADMIN_DENIED_${req.method}`,
        result: 'DENIED',
        metadata: { path: req.path },
      });
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.authUser.role !== AuthRole.ADMIN) {
      db.recordAuditLog({
        userId: req.authUser.sub,
        role: req.authUser.role,
        action: `ADMIN_FORBIDDEN_${req.method}`,
        result: 'DENIED',
        metadata: { path: req.path },
      });
      return res.status(403).json({ error: 'Admin role required.' });
    }
    return next();
  };

  app.get('/api/audit', adminLimiter, recordAdminDenial, (req: AuthenticatedRequest, res: Response) => {
    const limit = Number.parseInt(String(req.query.limit || '100'), 10);
    return res.json({ logs: db.listAuditLogs(Number.isFinite(limit) ? limit : 100) });
  });

  app.get('/api/admin/users', adminLimiter, requireAuth, requireRole(AuthRole.ADMIN), (_req: Request, res: Response) => {
    return res.json({ users: db.listAuthUsersPublic() });
  });

  app.patch('/api/admin/users/:id/role', adminLimiter, requireAuth, requireRole(AuthRole.ADMIN), (req: AuthenticatedRequest, res: Response) => {
    const idRes = validateIdParam(req.params.id);
    if (!idRes.ok) return res.status(400).json({ error: idRes.error });
    const role = req.body?.role === AuthRole.ADMIN ? AuthRole.ADMIN : req.body?.role === AuthRole.STUDENT ? AuthRole.STUDENT : null;
    if (!role) return res.status(400).json({ error: 'Role must be "student" or "admin".' });
    const updated = db.updateAuthUserRole(idRes.data, role);
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    db.recordAuditLog({
      userId: req.authUser!.sub,
      role: req.authUser!.role,
      action: 'ADMIN_ROLE_CHANGE',
      recordId: updated.id,
      result: 'SUCCESS',
      metadata: { newRole: role },
    });
    return res.json({ user: updated });
  });

  app.get('/api/admin/stats', adminLimiter, requireAuth, requireRole(AuthRole.ADMIN), (_req: Request, res: Response) => {
    const snap = db.getBootstrap();
    return res.json({
      messagesCount: snap.messages.length,
      whatsappMessagesCount: snap.messages.filter((m) => m.sourceType === 'WHATSAPP_NOTIFICATION').length,
      deadlinesCount: snap.deadlines.length,
      examsCount: snap.exams.length,
      eventsCount: snap.events.length,
      selectedGroupsCount: snap.groups.filter((g) => g.isSelected).length,
      totalGroupsCount: snap.groups.length,
      scheduledRemindersCount: snap.reminders.filter((r) => r.status === 'SCHEDULED').length,
      authUsersCount: db.listAuthUsersPublic().length,
      auditLogCount: db.listAuditLogs(500).length,
      aiStatus: getGeminiStatus(),
      schemaVersion: snap.storage.schemaVersion,
    });
  });

  // Reject unknown API endpoints with JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  return app;
}
