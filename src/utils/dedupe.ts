/**
 * Pure message normalization and duplicate-detection helpers for WhatsApp notification capture.
 * Uses group identity + normalized message content + configurable time window so repeated
 * forwards collapse to one logical record without merging distinct announcements.
 */

export const DEFAULT_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

export function normalizeGroupIdentity(groupName: string, packageName = 'com.whatsapp'): string {
  const pkg = packageName.trim().toLowerCase() || 'com.whatsapp';
  const cleanedGroup = groupName
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s*\(\d+\s+messages?\)\s*$/i, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${pkg}::${cleanedGroup}`;
}

export function normalizeMessageText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    // Strip common WhatsApp forward markers and invisible chars
    .replace(/^\s*(forwarded|forwarded many times)\s*[:\-]?\s*/i, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Keep letters (including Telugu/Hindi Unicode blocks), digits, and spaces
    .replace(/[^\p{L}\p{N}\s:./-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic 64-bit FNV-1a hex digest (cross-platform browser + Node without async subtle crypto).
 */
export function stableHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

export function computeDedupeKey(
  groupName: string,
  originalMessage: string,
  receivedTimestamp: number,
  packageName = 'com.whatsapp',
  windowMs: number = DEFAULT_DEDUPE_WINDOW_MS
): string {
  const safeWindow = windowMs > 0 ? windowMs : DEFAULT_DEDUPE_WINDOW_MS;
  const timeBucket = Math.floor(receivedTimestamp / safeWindow);
  const groupId = normalizeGroupIdentity(groupName, packageName);
  const normText = normalizeMessageText(originalMessage);
  return `dd_${stableHashHex(`${groupId}|${normText}|${timeBucket}`)}`;
}

export function isAmbiguousGroupName(groupName: string): boolean {
  const trimmed = groupName.trim();
  if (trimmed.length < 3) return true;
  const generic = [
    /^group$/i,
    /^chat$/i,
    /^friends$/i,
    /^family$/i,
    /^general$/i,
    /^home$/i,
    /^official$/i,
    /^updates$/i,
    /^messages?$/i,
  ];
  return generic.some((re) => re.test(trimmed));
}

export function isSupportedWhatsAppPackage(packageName: string): boolean {
  return packageName === 'com.whatsapp' || packageName === 'com.whatsapp.w4b';
}
