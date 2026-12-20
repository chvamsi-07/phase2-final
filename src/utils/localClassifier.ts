import {
  AppLanguage,
  MessageCategory,
  StructuredClassificationOutput,
} from '../types/entities';

const DEFAULT_TZ = 'Asia/Kolkata';

const TELUGU_RE = /[\u0C00-\u0C7F]/;
const HINDI_RE = /[\u0900-\u097F]/;

const MONTHS_MAP: Record<string, number> = {
  jan: 1, january: 1, 'జనవరి': 1, 'जनवरी': 1,
  feb: 2, february: 2, 'ఫిబ్రవరి': 2, 'फरवरी': 2,
  mar: 3, march: 3, 'మార్చి': 3, 'मार्च': 3,
  apr: 4, april: 4, 'ఏప్రిల్': 4, 'अप्रैल': 4,
  may: 5, 'మే': 5, 'मई': 5,
  jun: 6, june: 6, 'జూన్': 6, 'जून': 6,
  jul: 7, july: 7, 'జులై': 7, 'జూలై': 7, 'जुलाई': 7,
  aug: 8, august: 8, 'ఆగస్టు': 8, 'ఆగస్ట్': 8, 'अगस्त': 8,
  sep: 9, sept: 9, september: 9, 'సెప్టెంబర్': 9, 'सितंबर': 9, 'सितम्बर': 9,
  oct: 10, october: 10, 'అక్టోబర్': 10, 'अक्टूबर': 10,
  nov: 11, november: 11, 'నవంబర్': 11, 'नवंबर': 11, 'नवम्बर': 11,
  dec: 12, december: 12, 'డిసెంబర్': 12, 'दिसंबर': 12, 'दिसम्बर': 12,
};

const WEEKDAYS_MAP: Array<{ terms: string[]; dow: number }> = [
  { terms: ['sunday', 'sun', 'ఆదివారం', 'रविवार'], dow: 0 },
  { terms: ['monday', 'mon', 'సోమవారం', 'सोमवार'], dow: 1 },
  { terms: ['tuesday', 'tue', 'మంగళవారం', 'मंगलवार'], dow: 2 },
  { terms: ['wednesday', 'wed', 'బుధవారం', 'बुधवार'], dow: 3 },
  { terms: ['thursday', 'thu', 'గురువారం', 'गुरुवार'], dow: 4 },
  { terms: ['friday', 'fri', 'శుక్రవారం', 'शुक्रवार'], dow: 5 },
  { terms: ['saturday', 'sat', 'శనివారం', 'शनिवार'], dow: 6 },
];

const SUBJECT_PATTERNS: Array<{ re: RegExp; subject: string }> = [
  { re: /\b(dbms|database\s+management)\b/i, subject: 'DBMS' },
  { re: /\b(operating\s+systems?|os\s+lab|os\s+mid|os\s+exam)\b/i, subject: 'Operating Systems' },
  { re: /\b(computer\s+networks?|cn\s+lab|cn\s+exam)\b/i, subject: 'Computer Networks' },
  { re: /\b(machine\s+learning|ml\s+lab|ml\s+assignment)\b/i, subject: 'Machine Learning' },
  { re: /\b(data\s+structures?|dsa)\b/i, subject: 'Data Structures' },
  { re: /\b(software\s+engineering|se\s+project)\b/i, subject: 'Software Engineering' },
  { re: /\b(artificial\s+intelligence|ai\s+lab)\b/i, subject: 'Artificial Intelligence' },
  { re: /\b(compiler\s+design|cd\s+exam)\b/i, subject: 'Compiler Design' },
  { re: /\b(discrete\s+math|mathematics|maths?)\b/i, subject: 'Mathematics' },
  { re: /\b(physics|chemistry)\b/i, subject: 'Applied Sciences' },
  { re: /\b(java|python|web\s+tech|react)\b/i, subject: 'Programming' },
];

export function detectTextLanguage(text: string): AppLanguage {
  if (TELUGU_RE.test(text)) return AppLanguage.TE;
  if (HINDI_RE.test(text)) return AppLanguage.HI;
  return AppLanguage.EN;
}

function getDatePartsIST(refMs: number): { year: number; month: number; day: number; dow: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DEFAULT_TZ,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(new Date(refMs));
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 2026);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1);
  const wk = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const dowMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { year, month, day, dow: dowMap[wk] ?? 1 };
}

function formatYmd(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const test = new Date(Date.UTC(year, month - 1, day));
  if (
    test.getUTCFullYear() !== year ||
    test.getUTCMonth() + 1 !== month ||
    test.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDaysYmd(base: { year: number; month: number; day: number }, days: number): string {
  const d = new Date(Date.UTC(base.year, base.month - 1, base.day + days));
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function resolveMonthYear(ref: { year: number; month: number; day: number }, month: number, day: number, explicitYear?: number): string | null {
  let year = explicitYear ?? ref.year;
  if (!explicitYear) {
    // Roll over to next year only if month is well in the past (> 1 month earlier)
    if (month < ref.month - 1) {
      year += 1;
    } else if (month === ref.month && day < ref.day - 15) {
      year += 1;
    }
  }
  return formatYmd(year, month, day);
}

/**
 * Extracts explicit calendar date (YYYY-MM-DD) without guessing unrelated numbers.
 */
export function extractDeadlineDate(text: string, refTimestamp: number = Date.now()): string | null {
  const ref = getDatePartsIST(refTimestamp);
  const lower = text.toLowerCase();

  // 1. ISO date: 2026-12-25
  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch) {
    const res = formatYmd(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (res) return res;
  }

  // 2. Numeric DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/.exec(text);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    const res = formatYmd(year, month, day);
    if (res) return res;
  }

  // 3. Relative keywords (EN, TE, HI)
  if (/\b(day after tomorrow)\b/i.test(lower) || text.includes('ఎల్లుండి') || text.includes('परसों')) {
    return addDaysYmd(ref, 2);
  }
  if (/\b(tomorrow|tmrw)\b/i.test(lower) || text.includes('రేపు') || text.includes('कल')) {
    return addDaysYmd(ref, 1);
  }
  if (/\b(today|tonight|eod)\b/i.test(lower) || text.includes('ఈరోజు') || text.includes('ఈ రోజు') || text.includes('आज')) {
    return addDaysYmd(ref, 0);
  }

  // 4. Month name + Day (EN, TE, HI) in either order
  const monthNamesSorted = Object.keys(MONTHS_MAP).sort((a, b) => b.length - a.length);
  const escapedMonths = monthNamesSorted.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

  // Day first: "20 December 2026" / "20th Dec" / "12 జనవరి"
  const dayMonthRe = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${escapedMonths})(?:[,\\s]+(\\d{4}))?`, 'i');
  const dm = dayMonthRe.exec(text);
  if (dm) {
    const day = Number(dm[1]);
    const month = MONTHS_MAP[dm[2].toLowerCase()] ?? MONTHS_MAP[dm[2]];
    const yr = dm[3] ? Number(dm[3]) : undefined;
    if (month) {
      const res = resolveMonthYear(ref, month, day, yr);
      if (res) return res;
    }
  }

  // Month first: "December 20, 2026" / "Jan 12" / "జనవరి 12" / "जनवरी 12"
  const monthDayRe = new RegExp(`(${escapedMonths})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:[,\\s]+(\\d{4}))?`, 'i');
  const md = monthDayRe.exec(text);
  if (md) {
    const month = MONTHS_MAP[md[1].toLowerCase()] ?? MONTHS_MAP[md[1]];
    const day = Number(md[2]);
    const yr = md[3] ? Number(md[3]) : undefined;
    if (month) {
      const res = resolveMonthYear(ref, month, day, yr);
      if (res) return res;
    }
  }

  // 5. Numeric DD/MM (without year) only when near date-preposition words
  const dmShort = /\b(?:on|by|before|due|until|from|date[:\s]+)\s*(\d{1,2})[/-](\d{1,2})\b/i.exec(text);
  if (dmShort) {
    const day = Number(dmShort[1]);
    const month = Number(dmShort[2]);
    const res = resolveMonthYear(ref, month, day);
    if (res) return res;
  }

  // 6. Weekday names (EN, TE, HI)
  for (const entry of WEEKDAYS_MAP) {
    for (const term of entry.terms) {
      const isAscii = /^[a-z]+$/i.test(term);
      const found = isAscii
        ? new RegExp(`\\b${term}\\b`, 'i').test(lower)
        : text.includes(term);
      if (found) {
        let delta = (entry.dow - ref.dow + 7) % 7;
        const isNext =
          lower.includes(`next ${term}`) ||
          text.includes(`వచ్చే ${term}`) ||
          text.includes(`अगले ${term}`);
        if (delta === 0 || isNext) {
          delta = delta === 0 ? 7 : delta + 7;
        }
        return addDaysYmd(ref, delta);
      }
    }
  }

  return null;
}

/**
 * Extracts explicit time (HH:MM 24h) or returns null. NEVER invents a time when absent!
 */
export function extractDeadlineTime(text: string): string | null {
  const lower = text.toLowerCase();

  // Special named anchors (only if unambiguous)
  if (/\bmidnight\b/i.test(lower) || text.includes('అర్ధరాత్రి') || text.includes('आधी रात')) {
    return '23:59';
  }
  if (/\bnoon\b/i.test(lower) || text.includes('మధ్యాహ్నం 12') || text.includes('दोपहर 12')) {
    return '12:00';
  }

  // English 12-hour with optional minutes: "5 PM", "5:30 pm", "11:59 p.m.", "9 AM"
  const ampmMatch = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i.exec(text);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const min = ampmMatch[2] ? Number(ampmMatch[2]) : 0;
    const isPm = ampmMatch[3].toLowerCase().startsWith('p');
    if (hour >= 1 && hour <= 12 && min >= 0 && min <= 59) {
      if (isPm && hour !== 12) hour += 12;
      if (!isPm && hour === 12) hour = 0;
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }

  // Telugu time phrases: "సాయంత్రం 5 గంటలలోపు", "ఉదయం 9:30 గంటలకు", "రాత్రి 11 గంటలకు"
  const teMatch = /(ఉదయం|మధ్యాహ్నం|సాయంత్రం|రాత్రి)\s*(\d{1,2})(?::(\d{2}))?\s*(?:గంటల|గం\.?)?/.exec(text);
  if (teMatch) {
    const period = teMatch[1];
    let hour = Number(teMatch[2]);
    const min = teMatch[3] ? Number(teMatch[3]) : 0;
    if (hour >= 1 && hour <= 12 && min >= 0 && min <= 59) {
      if ((period === 'సాయంత్రం' || period === 'రాత్రి') && hour < 12) hour += 12;
      if (period === 'మధ్యాహ్నం' && hour < 11) hour += 12;
      if (period === 'ఉదయం' && hour === 12) hour = 0;
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }

  // Hindi time phrases: "शाम 5 बजे", "सुबह 9:30 बजे", "रात 11 बजे", "दोपहर 2 बजे"
  const hiMatch = /(सुबह|दोपहर|शाम|रात)\s*(\d{1,2})(?::(\d{2}))?\s*(?:बजे)?/.exec(text);
  if (hiMatch) {
    const period = hiMatch[1];
    let hour = Number(hiMatch[2]);
    const min = hiMatch[3] ? Number(hiMatch[3]) : 0;
    if (hour >= 1 && hour <= 12 && min >= 0 && min <= 59) {
      if ((period === 'शाम' || period === 'रात') && hour < 12) hour += 12;
      if (period === 'दोपहर' && hour < 11) hour += 12;
      if (period === 'सुबह' && hour === 12) hour = 0;
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }

  // Explicit 24-hour clock: "17:00", "09:30", "23:59" (avoid ratios or verse numbers via context)
  const h24Match = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (h24Match) {
    const hour = Number(h24Match[1]);
    const min = Number(h24Match[2]);
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  return null;
}

export function extractSubject(text: string): string | null {
  for (const p of SUBJECT_PATTERNS) {
    if (p.re.test(text)) return p.subject;
  }
  return null;
}

interface RuleScore {
  category: MessageCategory;
  score: number;
}

function scoreCategory(text: string): RuleScore[] {
  const lower = text.toLowerCase();

  const rules: Record<MessageCategory, Array<{ pattern: RegExp | string; weight: number }>> = {
    [MessageCategory.HOLIDAY]: [
      { pattern: /\b(holiday|holidays|closed|remains closed|declared holiday|vacation|festival break|no classes|campus closed)\b/i, weight: 5 },
      { pattern: /\b(pongal|sankranti|ugadi|diwali|dussehra|christmas|republic day|independence day|gandhi jayanti|holi|eid|ramzan)\b/i, weight: 4 },
      { pattern: 'సెలవు', weight: 6 },
      { pattern: 'సెలవులు', weight: 6 },
      { pattern: 'మూసివేయబడుతుంది', weight: 5 },
      { pattern: 'తరగతులు ఉండవు', weight: 5 },
      { pattern: 'छुट्टी', weight: 6 },
      { pattern: 'अवकाश', weight: 6 },
      { pattern: 'बंद रहेगा', weight: 5 },
      { pattern: 'कक्षाएं नहीं', weight: 5 },
    ],
    [MessageCategory.EXAM]: [
      { pattern: /\b(exam|exams|examination|midterm|mid-term|mid term|mid-1|mid-2|mid 1|mid 2|internal test|semester exam|hall ticket|seating plan|invigilation|viva|practical exam|lab external|revaluation|time table|timetable|supplementary)\b/i, weight: 5 },
      { pattern: /\b(quiz|class test|unit test|admit card|exam hall|block [a-z])\b/i, weight: 3.5 },
      { pattern: 'పరీక్ష', weight: 6 },
      { pattern: 'పరీక్షలు', weight: 6 },
      { pattern: 'మిడ్', weight: 4.5 },
      { pattern: 'హాల్ టికెట్', weight: 6 },
      { pattern: 'వైవా', weight: 5 },
      { pattern: 'టైమ్ టేబుల్', weight: 4 },
      { pattern: 'परीक्षा', weight: 6 },
      { pattern: 'परीक्षाएं', weight: 6 },
      { pattern: 'मिडटर्म', weight: 5 },
      { pattern: 'एडमिट कार्ड', weight: 6 },
      { pattern: 'हॉल टिकट', weight: 6 },
      { pattern: 'प्रैक्टिकल परीक्षा', weight: 6 },
    ],
    [MessageCategory.ASSIGNMENT]: [
      { pattern: /\b(assignment|homework|lab record|record book|problem set|worksheet|case study|project report|mini project|report submission|upload pdf|submit pdf|google classroom|lab manual|exercises|questions|task)\b/i, weight: 5 },
      { pattern: /\b(write|solve|implement|prepare|upload|record)\b/i, weight: 1.5 },
      { pattern: 'అసైన్‌మెంట్', weight: 6 },
      { pattern: 'అసైన్మెంట్', weight: 6 },
      { pattern: 'హోంవర్క్', weight: 5 },
      { pattern: 'ల్యాబ్ రికార్డ్', weight: 6 },
      { pattern: 'ప్రాజెక్ట్ రిపోర్ట్', weight: 5 },
      { pattern: 'అప్‌లోడ్', weight: 3 },
      { pattern: 'असाइनमेंट', weight: 6 },
      { pattern: 'होमवर्क', weight: 5 },
      { pattern: 'लैब रिकॉर्ड', weight: 6 },
      { pattern: 'प्रोजेक्ट रिपोर्ट', weight: 5 },
    ],
    [MessageCategory.DEADLINE]: [
      { pattern: /\b(deadline|last date|final date|due date|due by|registration closes|portal closes|form closes|application closes|submission closes|closes on|closes tomorrow|closes today|fee payment|application fee|tuition fee|exam fee|must be paid before|scholarship form|apply before|submit before|submit by|extend(?:ed)? till|last day|closes tonight|late fee|fine|mandatory registration)\b/i, weight: 5.5 },
      { pattern: /\b(submit|register|pay|paid|form|portal|due|before|by|tonight|eod|closes)\b/i, weight: 1.6 },
      { pattern: 'చివరి తేదీ', weight: 6 },
      { pattern: 'గడువు', weight: 6 },
      { pattern: 'ఫీజు', weight: 4.5 },
      { pattern: 'సమర్పించండి', weight: 4 },
      { pattern: 'రిజిస్ట్రేషన్', weight: 3.5 },
      { pattern: 'అప్లై', weight: 3 },
      { pattern: 'అంతిమ తేదీ', weight: 6 },
      { pattern: 'अंतिम तिथि', weight: 6 },
      { pattern: 'आखिरी तारीख', weight: 6 },
      { pattern: 'समय सीमा', weight: 6 },
      { pattern: 'शुल्क', weight: 4 },
      { pattern: 'जमा करें', weight: 3.5 },
      { pattern: 'फीस', weight: 4.5 },
    ],
    [MessageCategory.CIRCULAR]: [
      { pattern: /\b(circular|official notice|memo|memorandum|office order|academic council|principal|registrar|dean|controller of examinations|ref:|guidelines|policy|dress code|id card mandatory|anti-ragging|code of conduct|revised regulations|attendance shortage|detention|notice no|notification)\b/i, weight: 5 },
      { pattern: /\b(hereby informed|mandatory|strictly|compliance|all students are informed|department notice)\b/i, weight: 3.5 },
      { pattern: 'సర్క్యులర్', weight: 6 },
      { pattern: 'అధికారిక ప్రకటన', weight: 6 },
      { pattern: 'మెమో', weight: 5 },
      { pattern: 'నిబంధనలు', weight: 4.5 },
      { pattern: 'ప్రిన్సిపాల్', weight: 4 },
      { pattern: 'నోటీసు', weight: 4.5 },
      { pattern: 'परिपत्र', weight: 6 },
      { pattern: 'सर्कुलर', weight: 6 },
      { pattern: 'आधिकारिक सूचना', weight: 6 },
      { pattern: 'प्रिंसिपल', weight: 4 },
      { pattern: 'नियम', weight: 3.5 },
      { pattern: 'कार्यालय आदेश', weight: 6 },
    ],
    [MessageCategory.ANNOUNCEMENT]: [
      { pattern: /\b(announcement|seminar|workshop|guest lecture|webinar|hackathon|club meeting|placement drive|orientation|cultural fest|tech fest|sports meet|auditorium|room shifted|class cancelled|class rescheduled|wifi|bus route|library hours|welcome|congratulations|join us|volunteer|alumni|talk)\b/i, weight: 4.2 },
      { pattern: 'సెమినార్', weight: 5 },
      { pattern: 'వర్క్‌షాప్', weight: 5 },
      { pattern: 'ప్రకటన', weight: 4.5 },
      { pattern: 'సమావేశం', weight: 4 },
      { pattern: 'ప్లేస్‌మెంట్', weight: 4.5 },
      { pattern: 'క్లాస్ రద్దు', weight: 4.5 },
      { pattern: 'सेमिनार', weight: 5 },
      { pattern: 'वर्कशॉप', weight: 5 },
      { pattern: 'कार्यशाला', weight: 5 },
      { pattern: 'घोषणा', weight: 4.5 },
      { pattern: 'बैठक', weight: 4 },
      { pattern: 'प्लेसमेंट', weight: 4.5 },
    ],
  };

  const scores: RuleScore[] = (Object.keys(rules) as MessageCategory[]).map((category) => {
    let score = 0;
    for (const rule of rules[category]) {
      if (typeof rule.pattern === 'string') {
        if (text.includes(rule.pattern)) score += rule.weight;
      } else {
        if (rule.pattern.test(lower)) score += rule.weight;
      }
    }
    return { category, score };
  });

  // Tie-breakers for nuanced academic phrasing
  const byCat = Object.fromEntries(scores.map((s) => [s.category, s.score])) as Record<MessageCategory, number>;

  // Holiday announcement ("Notice: college closed tomorrow for Ugadi") → HOLIDAY wins over CIRCULAR
  if (byCat[MessageCategory.HOLIDAY] >= 5 && byCat[MessageCategory.CIRCULAR] > 0) {
    byCat[MessageCategory.HOLIDAY] += 2;
  }
  // Assignment with deadline ("Assignment 3 submit by Friday 5 PM") → ASSIGNMENT wins when assignment word present
  if (byCat[MessageCategory.ASSIGNMENT] >= 5 && byCat[MessageCategory.DEADLINE] > 0) {
    byCat[MessageCategory.ASSIGNMENT] += 1.5;
  }
  // Exam timetable circular / hall ticket notice → EXAM wins when exam explicitly mentioned
  if (byCat[MessageCategory.EXAM] >= 5 && byCat[MessageCategory.CIRCULAR] > 0 && !/revised regulations|code of conduct|attendance shortage/i.test(lower)) {
    byCat[MessageCategory.EXAM] += 1.5;
  }
  // Fee/portal registration deadline notice → DEADLINE wins over CIRCULAR
  if (/\b(exam fee|tuition fee|late fee|registration closes|last date to apply|last date for)\b/i.test(lower) || text.includes('ఫీజు చెల్లింపు') || text.includes('చివరి తేదీ') || text.includes('अंतिम तिथि')) {
    byCat[MessageCategory.DEADLINE] += 3;
  }

  return (Object.keys(byCat) as MessageCategory[])
    .map((category) => ({ category, score: byCat[category] }))
    .sort((a, b) => b.score - a.score);
}

function deriveTitle(text: string, category: MessageCategory, subject: string | null): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const firstClause = cleaned.split(/[.!?\n]/)[0]?.trim() || cleaned;
  if (firstClause.length <= 68 && firstClause.length >= 6) {
    return firstClause;
  }
  if (firstClause.length > 68) {
    return `${firstClause.slice(0, 65).trim()}…`;
  }
  const labelMap: Record<MessageCategory, string> = {
    [MessageCategory.DEADLINE]: 'Deadline',
    [MessageCategory.ASSIGNMENT]: 'Assignment',
    [MessageCategory.EXAM]: 'Exam',
    [MessageCategory.CIRCULAR]: 'Circular',
    [MessageCategory.HOLIDAY]: 'Holiday',
    [MessageCategory.ANNOUNCEMENT]: 'Announcement',
  };
  return subject ? `${subject} ${labelMap[category]}` : `${labelMap[category]} Update`;
}

function deriveSummary(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 160) return cleaned;
  return `${cleaned.slice(0, 157).trim()}…`;
}

/**
 * Fast, deterministic on-device classifier and deadline extractor (< 1ms typical).
 * Never invents missing times and flags low-confidence outputs for user confirmation.
 */
export function classifyMessageLocal(
  text: string,
  refTimestamp: number = Date.now()
): StructuredClassificationOutput {
  const safeText = text.trim();
  const language = detectTextLanguage(safeText);
  const scored = scoreCategory(safeText);
  const top = scored[0];
  const second = scored[1];

  const category = top && top.score > 0 ? top.category : MessageCategory.ANNOUNCEMENT;
  const margin = top && second ? top.score - second.score : 0;

  let confidence = 0.45;
  if (top && top.score > 0) {
    const raw = 0.5 + Math.min(0.42, top.score * 0.06) + Math.min(0.08, margin * 0.02);
    confidence = Number(Math.min(0.97, Math.max(0.45, raw)).toFixed(2));
  }

  const deadlineDate = extractDeadlineDate(safeText, refTimestamp);
  const deadlineTime = extractDeadlineTime(safeText);
  const subject = extractSubject(safeText);

  const requiresConfirmation =
    confidence < 0.78 ||
    (deadlineDate !== null &&
      (category === MessageCategory.DEADLINE ||
        category === MessageCategory.ASSIGNMENT ||
        category === MessageCategory.EXAM));

  return {
    category,
    title: deriveTitle(safeText, category, subject),
    summary: deriveSummary(safeText),
    subject,
    deadline: {
      date: deadlineDate,
      time: deadlineTime,
      timezone: DEFAULT_TZ,
    },
    confidence,
    requiresConfirmation,
    language,
  };
}
