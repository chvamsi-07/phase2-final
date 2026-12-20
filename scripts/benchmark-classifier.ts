import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { classifyMessageLocal } from '../src/utils/localClassifier';

interface MessageEvalRow {
  id: string;
  text: string;
}

function main() {
  const msgPath = path.resolve(process.cwd(), 'data/eval/messages_dataset.json');
  const dataset = JSON.parse(fs.readFileSync(msgPath, 'utf8')) as MessageEvalRow[];

  // Warm-up JIT
  for (let i = 0; i < 40; i += 1) {
    classifyMessageLocal(dataset[i % dataset.length].text);
  }

  const samples: number[] = [];
  const rounds = 5;
  for (let r = 0; r < rounds; r += 1) {
    for (const row of dataset) {
      const t0 = performance.now();
      classifyMessageLocal(row.text);
      samples.push(performance.now() - t0);
    }
  }

  samples.sort((a, b) => a - b);
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const median = samples[Math.floor(samples.length * 0.5)] ?? 0;
  const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] ?? 0;
  const max = samples[samples.length - 1] ?? 0;

  const summary = {
    executedAt: new Date().toISOString(),
    iterations: samples.length,
    datasetSize: dataset.length,
    targetMs: 200,
    avgMs: Number(avg.toFixed(4)),
    medianMs: Number(median.toFixed(4)),
    p95Ms: Number(p95.toFixed(4)),
    maxMs: Number(max.toFixed(4)),
    meetsTarget: p95 < 200,
  };

  console.log(JSON.stringify(summary, null, 2));
}

main();
