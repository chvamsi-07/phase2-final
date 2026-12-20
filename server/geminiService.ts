import { GoogleGenAI } from '@google/genai';
import {
  AiStatusResponse,
  AppLanguage,
  MessageCategory,
  StructuredClassificationOutput,
} from '../src/types/entities';
import { detectTextLanguage } from '../src/utils/localClassifier';

const GEMINI_MODEL = 'gemini-helium';
const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const VALID_CATEGORIES = new Set<string>(Object.values(MessageCategory));
const VALID_LANGUAGES = new Set<string>(Object.values(AppLanguage));
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const CLASSIFICATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: ['DEADLINE', 'ANNOUNCEMENT', 'HOLIDAY', 'CIRCULAR', 'ASSIGNMENT', 'EXAM'],
    },
    title: { type: 'string' },
    summary: { type: 'string' },
    subject: { type: ['string', 'null'] },
    deadline: {
      type: 'object',
      properties: {
        date: { type: ['string', 'null'] },
        time: { type: ['string', 'null'] },
        timezone: { type: 'string' },
      },
      required: ['date', 'time', 'timezone'],
      additionalProperties: false,
    },
    confidence: { type: 'number' },
    requiresConfirmation: { type: 'boolean' },
    language: { type: 'string', enum: ['en', 'te', 'hi'] },
  },
  required: ['category', 'title', 'summary', 'subject', 'deadline', 'confidence', 'requiresConfirmation', 'language'],
  additionalProperties: false,
};

export function getGeminiStatus(): AiStatusResponse {
  return {
    configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    model: GEMINI_MODEL,
    provider: 'gemini-interactions',
    statelessStoreFalse: true,
  };
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRealIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

export function validateGeminiClassificationPayload(
  raw: unknown,
  fallbackText: string
): StructuredClassificationOutput {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Gemini returned a non-object structured classification payload.');
  }
  const obj = raw as Record<string, unknown>;
  const category =
    typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category)
      ? (obj.category as MessageCategory)
      : MessageCategory.ANNOUNCEMENT;

  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 180)
      : fallbackText.trim().slice(0, 68);

  const summary =
    typeof obj.summary === 'string' && obj.summary.trim().length > 0
      ? obj.summary.trim().slice(0, 400)
      : fallbackText.trim().slice(0, 160);

  const subject =
    typeof obj.subject === 'string' && obj.subject.trim().length > 0
      ? obj.subject.trim().slice(0, 120)
      : null;

  const deadlineObj =
    typeof obj.deadline === 'object' && obj.deadline !== null && !Array.isArray(obj.deadline)
      ? (obj.deadline as Record<string, unknown>)
      : {};

  const rawDate = typeof deadlineObj.date === 'string' ? deadlineObj.date.trim() : null;
  const date = rawDate && isRealIsoDate(rawDate) ? rawDate : null;

  const rawTime = typeof deadlineObj.time === 'string' ? deadlineObj.time.trim() : null;
  const time = rawTime && TIME_RE.test(rawTime) ? rawTime : null;

  const timezone =
    typeof deadlineObj.timezone === 'string' && deadlineObj.timezone.trim().length > 0
      ? deadlineObj.timezone.trim().slice(0, 64)
      : DEFAULT_TIMEZONE;

  const confidenceNum =
    typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
      ? Math.min(1, Math.max(0, obj.confidence))
      : 0.6;

  const language =
    typeof obj.language === 'string' && VALID_LANGUAGES.has(obj.language)
      ? (obj.language as AppLanguage)
      : detectTextLanguage(fallbackText);

  const requiresConfirmation =
    typeof obj.requiresConfirmation === 'boolean'
      ? obj.requiresConfirmation
      : confidenceNum < 0.8 || date !== null;

  return {
    category,
    title,
    summary,
    subject,
    deadline: {
      date,
      time,
      timezone,
    },
    confidence: Number(confidenceNum.toFixed(2)),
    requiresConfirmation,
    language,
  };
}

export async function classifyMessageWithGemini(
  text: string,
  referenceTimestamp: number = Date.now(),
  groupName = ''
): Promise<{ result: StructuredClassificationOutput; latencyMs: number; model: string }> {
  const ai = getClient();
  const refIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEFAULT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).format(new Date(referenceTimestamp));

  const systemInstruction = [
    'You are an academic message classifier for Campus Sync.',
    'Classify the student message into exactly one category: DEADLINE, ANNOUNCEMENT, HOLIDAY, CIRCULAR, ASSIGNMENT, or EXAM.',
    'Support English, Telugu, Hindi, and Telugu-English / Hindi-English mixed messages.',
    'Preserve the original language in title/summary or write a concise faithful title in the message language.',
    'Extract deadline.date in YYYY-MM-DD using timezone Asia/Kolkata relative to the reference date when a relative date (like tomorrow or Friday) is explicitly stated.',
    'CRITICAL: Return deadline.time as null if no time is explicitly stated in the message. NEVER invent a time.',
    'Return deadline.date as null if no date is stated.',
    'Set requiresConfirmation to true whenever confidence < 0.8 or a deadline/exam date is extracted.',
  ].join(' ');

  const prompt = `Reference date (Asia/Kolkata): ${refIso}\nGroup: ${groupName || 'Unknown'}\nMessage:\n${text.slice(0, 4000)}`;

  const start = Date.now();
  const GEMINI_TIMEOUT_MS = 45_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const interaction = await Promise.race([
    ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CLASSIFICATION_JSON_SCHEMA,
      },
    }),
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('Gemini classification timed out. Please try Quick local classify or retry.')),
        GEMINI_TIMEOUT_MS
      );
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
  const latencyMs = Date.now() - start;

  const outputText = interaction.output_text;
  if (!outputText || outputText.trim().length === 0) {
    throw new Error('Gemini returned an empty response.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw new Error('Gemini returned invalid JSON for classification.');
  }

  const result = validateGeminiClassificationPayload(parsed, text);
  return { result, latencyMs, model: GEMINI_MODEL };
}
