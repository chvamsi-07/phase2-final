import { useCallback, useEffect, useState } from 'react';
import {
  CampusSyncRepository,
  CampusSyncSnapshot,
  DEFAULT_SETTINGS,
  DEFAULT_USER,
  setInMemoryAuthToken,
} from '../db/campusSyncDb';
import {
  AcademicEventEntity,
  AiStatusResponse,
  AppLanguage,
  AppSettingsEntity,
  AuthStatusResponse,
  AuthUserPublic,
  CampusSyncBackup,
  DeadlineEntity,
  ExamEntity,
  MessageCategory,
  MessageEntity,
  ReminderEntity,
  SourceType,
  UserEntity,
  WhatsAppGroupEntity,
} from '../types/entities';
import { generateId } from '../utils/academicLogic';

export function useCampusSyncStore() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageEntity[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineEntity[]>([]);
  const [exams, setExams] = useState<ExamEntity[]>([]);
  const [events, setEvents] = useState<AcademicEventEntity[]>([]);
  const [groups, setGroups] = useState<WhatsAppGroupEntity[]>([]);
  const [reminders, setReminders] = useState<ReminderEntity[]>([]);
  const [user, setUser] = useState<UserEntity>(DEFAULT_USER);
  const [settings, setSettings] = useState<AppSettingsEntity>(DEFAULT_SETTINGS);
  const [authUser, setAuthUser] = useState<AuthUserPublic | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null);
  const [storageInfo, setStorageInfo] = useState<CampusSyncSnapshot['storage']>({
    engine: 'sqlite',
    schemaVersion: 3,
    dbFile: 'data/campus-sync.db',
  });

  const applySnapshot = useCallback((snap: CampusSyncSnapshot) => {
    setMessages(snap.messages);
    setDeadlines(snap.deadlines);
    setExams(snap.exams);
    setEvents(snap.events);
    setGroups(snap.groups ?? []);
    setReminders(snap.reminders ?? []);
    setUser(snap.user);
    setSettings(snap.settings);
    if (snap.storage) setStorageInfo(snap.storage);
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      setError(null);
      const [snap, statusRes, aiRes] = await Promise.all([
        CampusSyncRepository.initAndLoad(),
        CampusSyncRepository.getAuthStatus().catch(() => null),
        CampusSyncRepository.getAiStatus().catch(() => null),
      ]);
      applySnapshot(snap);
      if (statusRes) setAuthStatus(statusRes);
      if (aiRes) setAiStatus(aiRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach local SQLite database.');
    } finally {
      setLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkModeEnabled) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.darkModeEnabled]);

  const upsertMessage = useCallback(
    async (
      input: Omit<MessageEntity, 'id' | 'createdTimestamp' | 'updatedTimestamp'> & {
        id?: string;
        createdTimestamp?: number;
      }
    ) => {
      const now = Date.now();
      const entity: MessageEntity = {
        ...input,
        id: input.id || generateId('msg'),
        sourceType: input.id ? input.sourceType : SourceType.MANUAL,
        createdTimestamp: input.createdTimestamp ?? now,
        updatedTimestamp: now,
      };
      const saved = await CampusSyncRepository.saveMessage(entity);
      setError(null);
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === saved.id);
        return exists ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev];
      });
      return saved;
    },
    []
  );

  const updateMessage = useCallback(async (updated: MessageEntity) => {
    const entity = { ...updated, updatedTimestamp: Date.now() };
    const saved = await CampusSyncRepository.saveMessage(entity);
    setError(null);
    setMessages((prev) => prev.map((m) => (m.id === saved.id ? saved : m)));
  }, []);

  const confirmMessageCategory = useCallback(async (id: string, category: MessageCategory) => {
    const saved = await CampusSyncRepository.confirmMessageCategory(id, category);
    setError(null);
    setMessages((prev) => prev.map((m) => (m.id === saved.id ? saved : m)));
    return saved;
  }, []);

  const classifyMessage = useCallback(
    async (message: MessageEntity, mode: 'local' | 'gemini') => {
      const res = await CampusSyncRepository.classifyMessage({
        text: message.originalMessage,
        messageId: message.id,
        groupName: message.groupName,
        referenceTimestamp: message.receivedTimestamp,
        mode,
      });
      if (res.updatedMessage) {
        setMessages((prev) =>
          prev.map((m) => (m.id === res.updatedMessage!.id ? res.updatedMessage! : m))
        );
      }
      return res;
    },
    []
  );

  const deleteMessage = useCallback(async (id: string) => {
    await CampusSyncRepository.deleteMessage(id);
    setError(null);
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const saveGroup = useCallback(async (group: WhatsAppGroupEntity) => {
    const saved = await CampusSyncRepository.saveGroup(group);
    setGroups((prev) => {
      const exists = prev.some((g) => g.id === saved.id);
      return exists ? prev.map((g) => (g.id === saved.id ? saved : g)) : [saved, ...prev];
    });
    return saved;
  }, []);

  const deleteGroup = useCallback(async (id: string) => {
    await CampusSyncRepository.deleteGroup(id);
    setGroups((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const upsertDeadline = useCallback(
    async (
      input: Omit<DeadlineEntity, 'id' | 'createdTimestamp' | 'updatedTimestamp'> & {
        id?: string;
        createdTimestamp?: number;
      }
    ) => {
      const now = Date.now();
      const entity: DeadlineEntity = {
        ...input,
        id: input.id || generateId('dl'),
        sourceType: input.id ? input.sourceType : SourceType.MANUAL,
        createdTimestamp: input.createdTimestamp ?? now,
        updatedTimestamp: now,
      };
      const saved = await CampusSyncRepository.saveDeadline(entity);
      setError(null);
      setDeadlines((prev) => {
        const exists = prev.some((d) => d.id === saved.id);
        return exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev];
      });
      const remRes = await CampusSyncRepository.listReminders().catch(() => null);
      if (remRes) setReminders(remRes.reminders);
      return saved;
    },
    []
  );

  const confirmDeadlineCalendar = useCallback(
    async (payload: {
      deadlineId: string;
      title: string;
      dueDate: string;
      dueTime: string;
      subject: string;
      description: string;
      messageId: string | null;
    }) => {
      const res = await CampusSyncRepository.confirmDeadlineCalendar(payload.deadlineId, {
        title: payload.title,
        dueDate: payload.dueDate,
        dueTime: payload.dueTime,
        subject: payload.subject,
        description: payload.description,
        messageId: payload.messageId,
      });
      setDeadlines((prev) => {
        const exists = prev.some((d) => d.id === res.deadline.id);
        return exists
          ? prev.map((d) => (d.id === res.deadline.id ? res.deadline : d))
          : [res.deadline, ...prev];
      });
      setEvents((prev) => {
        const exists = prev.some((e) => e.id === res.event.id);
        return exists ? prev.map((e) => (e.id === res.event.id ? res.event : e)) : [res.event, ...prev];
      });
      if (payload.messageId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.messageId ? { ...m, associatedDeadlineId: res.deadline.id } : m
          )
        );
      }
      const remRes = await CampusSyncRepository.listReminders().catch(() => null);
      if (remRes) setReminders(remRes.reminders);
      return res;
    },
    []
  );

  const deleteDeadline = useCallback(async (id: string) => {
    await CampusSyncRepository.deleteDeadline(id);
    setError(null);
    setDeadlines((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const upsertExam = useCallback(async (input: Omit<ExamEntity, 'id'> & { id?: string }) => {
    const entity: ExamEntity = {
      ...input,
      id: input.id || generateId('exam'),
      sourceType: input.id ? input.sourceType : SourceType.MANUAL,
    };
    const saved = await CampusSyncRepository.saveExam(entity);
    setError(null);
    setExams((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
    });
    return saved;
  }, []);

  const deleteExam = useCallback(async (id: string) => {
    await CampusSyncRepository.deleteExam(id);
    setError(null);
    setExams((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const upsertEvent = useCallback(
    async (
      input: Omit<AcademicEventEntity, 'id' | 'createdTimestamp'> & {
        id?: string;
        createdTimestamp?: number;
      }
    ) => {
      const entity: AcademicEventEntity = {
        ...input,
        id: input.id || generateId('evt'),
        sourceType: input.id ? input.sourceType : SourceType.MANUAL,
        createdTimestamp: input.createdTimestamp ?? Date.now(),
      };
      const saved = await CampusSyncRepository.saveEvent(entity);
      setError(null);
      setEvents((prev) => {
        const exists = prev.some((e) => e.id === saved.id);
        return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
      });
      return saved;
    },
    []
  );

  const deleteEvent = useCallback(async (id: string) => {
    await CampusSyncRepository.deleteEvent(id);
    setError(null);
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const updateUser = useCallback(async (updated: UserEntity) => {
    const saved = await CampusSyncRepository.saveUser(updated);
    setError(null);
    setUser(saved);
  }, []);

  const updateSettings = useCallback(async (updated: AppSettingsEntity) => {
    const saved = await CampusSyncRepository.saveSettings(updated);
    setError(null);
    setSettings(saved);
  }, []);

  const loadSampleData = useCallback(async () => {
    const snap = await CampusSyncRepository.loadSampleData();
    setError(null);
    applySnapshot(snap);
  }, [applySnapshot]);

  const clearSampleData = useCallback(async () => {
    const snap = await CampusSyncRepository.clearSampleData();
    setError(null);
    applySnapshot(snap);
  }, [applySnapshot]);

  const exportBackup = useCallback(async () => {
    return CampusSyncRepository.exportBackup();
  }, []);

  const importBackup = useCallback(
    async (backup: CampusSyncBackup) => {
      const snap = await CampusSyncRepository.importBackup(backup);
      setError(null);
      applySnapshot(snap);
    },
    [applySnapshot]
  );

  // Auth actions (token stored strictly in JS memory)
  const login = useCallback(async (payload: { email: string; password: string }) => {
    const res = await CampusSyncRepository.login(payload);
    setInMemoryAuthToken(res.token);
    setAuthUser(res.user);
    const statusRes = await CampusSyncRepository.getAuthStatus().catch(() => null);
    if (statusRes) setAuthStatus(statusRes);
  }, []);

  const registerStudent = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName: string;
      preferredLanguage: AppLanguage;
    }) => {
      const res = await CampusSyncRepository.registerStudent(payload);
      setInMemoryAuthToken(res.token);
      setAuthUser(res.user);
      const statusRes = await CampusSyncRepository.getAuthStatus().catch(() => null);
      if (statusRes) setAuthStatus(statusRes);
    },
    []
  );

  const claimAdmin = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName: string;
      preferredLanguage: AppLanguage;
      adminPasscode?: string;
    }) => {
      const res = await CampusSyncRepository.claimAdmin(payload);
      setInMemoryAuthToken(res.token);
      setAuthUser(res.user);
      const statusRes = await CampusSyncRepository.getAuthStatus().catch(() => null);
      if (statusRes) setAuthStatus(statusRes);
    },
    []
  );

  const logout = useCallback(() => {
    setInMemoryAuthToken(null);
    setAuthUser(null);
  }, []);

  return {
    loading,
    error,
    clearError: () => setError(null),
    reloadAll,
    storageInfo,
    messages,
    deadlines,
    exams,
    events,
    groups,
    reminders,
    user,
    settings,
    authUser,
    authStatus,
    aiStatus,
    upsertMessage,
    updateMessage,
    confirmMessageCategory,
    classifyMessage,
    deleteMessage,
    saveGroup,
    deleteGroup,
    upsertDeadline,
    confirmDeadlineCalendar,
    deleteDeadline,
    upsertExam,
    deleteExam,
    upsertEvent,
    deleteEvent,
    updateUser,
    updateSettings,
    loadSampleData,
    clearSampleData,
    exportBackup,
    importBackup,
    login,
    registerStudent,
    claimAdmin,
    logout,
  };
}
