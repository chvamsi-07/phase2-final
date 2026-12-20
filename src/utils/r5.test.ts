import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AppLanguage } from '../types/entities';
import {
  detectTextLanguage,
  resolveSpeechLanguage,
  splitTextForSpeech,
} from './tts';
import { validateSettings } from '../../server/validation';
import { CampusSyncSqliteDb } from '../../server/sqliteDb';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [ck, cv] of flattenKeys(v as Record<string, unknown>, full)) {
        out.set(ck, cv);
      }
    } else {
      out.set(full, String(v ?? ''));
    }
  }
  return out;
}

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{\{\s*\w+\s*\}\}/g) || [];
  return [...new Set(matches.map((m) => m.replace(/\s+/g, '')))].sort();
}

test('en.json, te.json, and hi.json have identical keys, non-empty values, and matching placeholders', () => {
  const localesDir = path.resolve(process.cwd(), 'src/locales');
  const en = flattenKeys(JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8')));
  const te = flattenKeys(JSON.parse(fs.readFileSync(path.join(localesDir, 'te.json'), 'utf8')));
  const hi = flattenKeys(JSON.parse(fs.readFileSync(path.join(localesDir, 'hi.json'), 'utf8')));

  const enKeys = [...en.keys()].sort();
  const teKeys = [...te.keys()].sort();
  const hiKeys = [...hi.keys()].sort();

  assert.deepEqual(teKeys, enKeys, 'Telugu locale keys must match English keys');
  assert.deepEqual(hiKeys, enKeys, 'Hindi locale keys must match English keys');

  for (const key of enKeys) {
    assert.ok(en.get(key)!.trim().length > 0, `Empty en value for ${key}`);
    assert.ok(te.get(key)!.trim().length > 0, `Empty te value for ${key}`);
    assert.ok(hi.get(key)!.trim().length > 0, `Empty hi value for ${key}`);

    const enPh = extractPlaceholders(en.get(key)!);
    assert.deepEqual(
      extractPlaceholders(te.get(key)!),
      enPh,
      `Placeholder mismatch in te.json for ${key}`
    );
    assert.deepEqual(
      extractPlaceholders(hi.get(key)!),
      enPh,
      `Placeholder mismatch in hi.json for ${key}`
    );
  }
});

test('detectTextLanguage identifies English, Telugu, Hindi, and mixed scripts', () => {
  assert.equal(detectTextLanguage('Midterm exam starts at 9:30 AM tomorrow.'), AppLanguage.EN);
  assert.equal(detectTextLanguage('రేపు ఉదయం పరీక్ష ప్రారంభమవుతుంది.'), AppLanguage.TE);
  assert.equal(detectTextLanguage('कल सुबह परीक्षा शुरू होगी।'), AppLanguage.HI);
  // Mixed Telugu-English college notice should route to Telugu voice
  assert.equal(detectTextLanguage('CSE 3rd year students రేపు lab record submit చేయండి.'), AppLanguage.TE);
  // Mixed Hindi-English notice should route to Hindi voice
  assert.equal(detectTextLanguage('DBMS assignment कल शाम 5 बजे तक जमा करें।'), AppLanguage.HI);
  // Empty string defaults to English
  assert.equal(detectTextLanguage(''), AppLanguage.EN);
});

test('resolveSpeechLanguage respects explicit speech language overrides', () => {
  assert.equal(resolveSpeechLanguage('Hello world', AppLanguage.TE, AppLanguage.EN), AppLanguage.TE);
  assert.equal(resolveSpeechLanguage('రేపు పరీక్ష', AppLanguage.EN, AppLanguage.TE), AppLanguage.EN);
  assert.equal(resolveSpeechLanguage('कल परीक्षा', 'AUTO', AppLanguage.EN), AppLanguage.HI);
});

test('splitTextForSpeech chunks long text cleanly without dropping words', () => {
  const longText = [
    'Attention students, the DBMS lab record evaluation has been rescheduled to Friday afternoon in Lab 302.',
    'Please bring your signed observation notebook, printed SQL query outputs, and college ID card.',
    'Late submissions after 4:00 PM will not be accepted by the external examiner under any circumstances.',
    'Contact your class representative immediately if you have a clash with the seminar session.',
  ].join(' ');

  const chunks = splitTextForSpeech(longText, 120);
  assert.ok(chunks.length >= 3, 'Expected long message to be split into multiple chunks');
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 120, `Chunk exceeded maxLen: ${chunk.length}`);
  }
  assert.equal(chunks.join(' '), longText);
});

test('splitTextForSpeech handles Devanagari danda and Telugu sentences', () => {
  const hiText = 'सभी छात्रों को सूचित किया जाता है। कल सुबह नौ बजे कक्षा लगेगी। कृपया समय पर उपस्थित रहें। असाइनमेंट जमा करना अनिवार्य है।';
  const chunks = splitTextForSpeech(hiText, 60);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.join(' '), hiText);

  const singleLongToken = 'A'.repeat(250);
  const tokenChunks = splitTextForSpeech(singleLongToken, 100);
  assert.equal(tokenChunks.length, 3);
  assert.equal(tokenChunks.join(''), singleLongToken);
});

test('validateSettings accepts AUTO, en, te, hi and defaults invalid values to AUTO', () => {
  for (const valid of ['AUTO', 'en', 'te', 'hi']) {
    const res = validateSettings({
      id: 'default_settings',
      preferredLanguage: 'te',
      preferredSpeechLanguage: valid,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.preferredSpeechLanguage, valid);
    }
  }

  const invalid = validateSettings({
    id: 'default_settings',
    preferredLanguage: 'hi',
    preferredSpeechLanguage: 'fr-FR',
  });
  assert.equal(invalid.ok, true);
  if (invalid.ok) {
    assert.equal(invalid.data.preferredSpeechLanguage, 'AUTO');
    assert.equal(invalid.data.preferredLanguage, AppLanguage.HI);
  }
});

test('SQLite settings persist preferredLanguage, preferredSpeechLanguage, and onboardingCompleted', () => {
  const db = new CampusSyncSqliteDb(':memory:');
  try {
    const initial = db.getBootstrap();
    assert.equal(initial.settings.preferredLanguage, AppLanguage.EN);
    assert.equal(initial.settings.preferredSpeechLanguage, 'AUTO');

    db.saveSettings({
      ...initial.settings,
      preferredLanguage: AppLanguage.TE,
      preferredSpeechLanguage: AppLanguage.TE,
      onboardingCompleted: false,
      voiceOutputEnabled: true,
    });

    const updated = db.getBootstrap();
    assert.equal(updated.settings.preferredLanguage, AppLanguage.TE);
    assert.equal(updated.settings.preferredSpeechLanguage, AppLanguage.TE);
    assert.equal(updated.settings.onboardingCompleted, false);
  } finally {
    db.close();
  }
});
