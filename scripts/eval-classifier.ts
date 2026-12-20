import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { classifyMessageLocal } from '../src/utils/localClassifier';
import { MessageCategory } from '../src/types/entities';

interface MessageEvalRow {
  id: string;
  split: 'dev' | 'held_out';
  language: 'en' | 'te' | 'hi' | 'te-en';
  category: MessageCategory;
  text: string;
}

interface DeadlineEvalRow {
  id: string;
  language: 'en' | 'te' | 'hi' | 'te-en';
  referenceDateIso: string; // e.g. 2026-12-14T09:00:00+05:30
  expectedDate: string | null;
  expectedTime: string | null;
  text: string;
}

const ALL_CATS: MessageCategory[] = [
  MessageCategory.DEADLINE,
  MessageCategory.ASSIGNMENT,
  MessageCategory.EXAM,
  MessageCategory.CIRCULAR,
  MessageCategory.HOLIDAY,
  MessageCategory.ANNOUNCEMENT,
];

function computeMetrics(rows: MessageEvalRow[]) {
  const confusion: Record<string, Record<string, number>> = {};
  for (const actual of ALL_CATS) {
    confusion[actual] = {};
    for (const pred of ALL_CATS) confusion[actual][pred] = 0;
  }

  let correct = 0;
  const latencies: number[] = [];

  for (const row of rows) {
    const start = performance.now();
    const out = classifyMessageLocal(row.text);
    latencies.push(performance.now() - start);
    confusion[row.category][out.category] += 1;
    if (out.category === row.category) correct += 1;
  }

  const perCategory = ALL_CATS.map((cat) => {
    const tp = confusion[cat][cat];
    const fp = ALL_CATS.reduce((acc, a) => acc + (a === cat ? 0 : confusion[a][cat]), 0);
    const fn = ALL_CATS.reduce((acc, p) => acc + (p === cat ? 0 : confusion[cat][p]), 0);
    const support = tp + fn;
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return {
      category: cat,
      support,
      precision: Number((precision * 100).toFixed(1)),
      recall: Number((recall * 100).toFixed(1)),
      f1: Number((f1 * 100).toFixed(1)),
    };
  });

  const sortedLat = [...latencies].sort((a, b) => a - b);
  const avgMs = latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length);
  const p95Ms = sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] ?? 0;

  return {
    count: rows.length,
    correct,
    accuracyPct: Number(((correct / Math.max(1, rows.length)) * 100).toFixed(1)),
    perCategory,
    avgLatencyMs: Number(avgMs.toFixed(3)),
    p95LatencyMs: Number(p95Ms.toFixed(3)),
  };
}

function main() {
  const msgPath = path.resolve(process.cwd(), 'data/eval/messages_dataset.json');
  const dlPath = path.resolve(process.cwd(), 'data/eval/deadlines_dataset.json');

  const messages = JSON.parse(fs.readFileSync(msgPath, 'utf8')) as MessageEvalRow[];
  const deadlines = JSON.parse(fs.readFileSync(dlPath, 'utf8')) as DeadlineEvalRow[];

  const dev = messages.filter((m) => m.split === 'dev');
  const heldOut = messages.filter((m) => m.split === 'held_out');
  const teEn = messages.filter((m) => m.language === 'te-en');

  const overallMetrics = computeMetrics(messages);
  const devMetrics = computeMetrics(dev);
  const heldOutMetrics = computeMetrics(heldOut);
  const teEnMetrics = computeMetrics(teEn);

  let dateMatch = 0;
  let timeMatch = 0;
  let bothMatch = 0;
  let noInventedTimeOk = 0;
  let noTimeTotal = 0;
  const dlFailures: Array<{ id: string; expectedDate: string | null; gotDate: string | null; expectedTime: string | null; gotTime: string | null; text: string }> = [];

  for (const row of deadlines) {
    const refMs = Date.parse(row.referenceDateIso);
    const out = classifyMessageLocal(row.text, refMs);
    const dOk = out.deadline.date === row.expectedDate;
    const tOk = out.deadline.time === row.expectedTime;
    if (dOk) dateMatch += 1;
    if (tOk) timeMatch += 1;
    if (dOk && tOk) bothMatch += 1;
    if (row.expectedTime === null) {
      noTimeTotal += 1;
      if (out.deadline.time === null) noInventedTimeOk += 1;
    }
    if (!dOk || !tOk) {
      dlFailures.push({
        id: row.id,
        expectedDate: row.expectedDate,
        gotDate: out.deadline.date,
        expectedTime: row.expectedTime,
        gotTime: out.deadline.time,
        text: row.text,
      });
    }
  }

  const report = {
    executedAt: new Date().toISOString(),
    engine: 'local-deterministic-classifier',
    classification: {
      overall: overallMetrics,
      dev: { count: devMetrics.count, accuracyPct: devMetrics.accuracyPct },
      heldOut: { count: heldOutMetrics.count, accuracyPct: heldOutMetrics.accuracyPct, perCategory: heldOutMetrics.perCategory },
      teluguEnglishMixed: { count: teEnMetrics.count, accuracyPct: teEnMetrics.accuracyPct },
    },
    deadlineExtraction: {
      count: deadlines.length,
      dateAccuracyPct: Number(((dateMatch / Math.max(1, deadlines.length)) * 100).toFixed(1)),
      timeAccuracyPct: Number(((timeMatch / Math.max(1, deadlines.length)) * 100).toFixed(1)),
      exactMatchPct: Number(((bothMatch / Math.max(1, deadlines.length)) * 100).toFixed(1)),
      noInventedTimeAccuracyPct: Number(((noInventedTimeOk / Math.max(1, noTimeTotal)) * 100).toFixed(1)),
      failures: dlFailures,
    },
  };

  console.log(JSON.stringify(report, null, 2));

  const outPath = path.resolve(process.cwd(), 'data/eval/latest_report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
}

main();
