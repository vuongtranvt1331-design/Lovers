import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const BASE_YEAR = 2026;
export const VERSION_PREFIX = 'PPA';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const RULE_FILES = new Set([
  'game/session.js',
  'game/journal.js',
  'game/weather.js',
  'firestore.rules',
]);

const UI_FILES = new Set([
  'index.html',
  'manifest.webmanifest',
]);

function vietnamParts(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(now));
  const pick = type => parts.find(p => p.type === type)?.value ?? '';
  return {
    year: Number(pick('year') || BASE_YEAR),
    month: Number(pick('month') || 1),
    day: pick('day') || '01',
    hour: pick('hour') || '00',
    minute: pick('minute') || '00',
  };
}

export function vietnamYear(now = Date.now()) {
  return vietnamParts(now).year;
}

export function formatVersionStamp(at = Date.now()) {
  const { year, month, day, hour, minute } = vietnamParts(at);
  const mon = MONTHS[Math.max(0, Math.min(11, month - 1))];
  return `${hour}:${minute} ${day} ${mon} ${String(year).slice(-2)}`;
}

export function parseVersion(raw = '0.0.0') {
  const clean = String(raw).trim().replace(/^PPA/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(clean);
  if (!match) throw new Error('Invalid PPA version: ' + raw);
  return { x1: Number(match[1]), x2: Number(match[2]), x3: Number(match[3]) };
}

export function formatVersion({ x1, x2, x3 }, withPrefix = true) {
  const body = `${x1}.${x2}.${x3}`;
  return withPrefix ? VERSION_PREFIX + body : body;
}

export function formatVersionLabel(version, at = null) {
  const parsed = typeof version === 'string' ? parseVersion(version) : version;
  const code = formatVersion(parsed, true);
  return at ? `${code} · ${formatVersionStamp(at)}` : code;
}

export function classifyFiles(paths = []) {
  let ui = false;
  let rule = false;
  for (const raw of paths) {
    const file = String(raw).replace(/\\/g, '/').replace(/^\.\//, '');
    if (!file || file.startsWith('app/') || file.startsWith('tests/') || file.startsWith('tools/') || file === 'sw.js' || file === 'package.json') {
      continue;
    }
    if (file.startsWith('js/') || RULE_FILES.has(file)) {
      rule = true;
    } else if (file.startsWith('game/') || file.startsWith('assets/') || file.startsWith('minigames/') || UI_FILES.has(file)) {
      ui = true;
    }
  }
  return { ui, rule };
}

export function nextVersion(current, { ui = false, rule = false, now = Date.now(), forceYear = false } = {}) {
  const parsed = typeof current === 'string' ? parseVersion(current) : { ...current };
  const yearOffset = Math.max(0, vietnamYear(now) - BASE_YEAR);
  if (forceYear || yearOffset > parsed.x1) {
    return { x1: Math.max(yearOffset, parsed.x1 + 1), x2: 0, x3: 0 };
  }
  if (ui && rule) {
    return { x1: parsed.x1, x2: parsed.x2 + 1, x3: 0 };
  }
  if (ui || rule) {
    return { x1: parsed.x1, x2: parsed.x2, x3: parsed.x3 + 1 };
  }
  return parsed;
}

function changedGitFiles() {
  try {
    const out = execSync('git status --porcelain', { encoding: 'utf8' });
    return out
      .split(/\r?\n/)
      .filter(Boolean)
      .map(line => line.slice(3).trim().replace(/^.* -> /, ''));
  } catch {
    return [];
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const current = parseVersion(pkg.version || '0.0.0');
  const atIdx = args.indexOf('--at');
  const promptAt = atIdx !== -1 && args[atIdx + 1] ? args[atIdx + 1] : new Date().toISOString();
  const now = Date.parse(promptAt);
  if (!Number.isFinite(now)) throw new Error('Invalid --at timestamp: ' + promptAt);
  let next;
  const setIdx = args.indexOf('--set');
  if (setIdx !== -1 && args[setIdx + 1]) {
    next = parseVersion(args[setIdx + 1]);
  } else if (args.includes('--year')) {
    next = nextVersion(current, { forceYear: true, now });
  } else if (args.includes('--both') || args.includes('both')) {
    next = nextVersion(current, { ui: true, rule: true, now });
  } else if (args.includes('--single') || args.includes('single')) {
    next = nextVersion(current, { ui: true, rule: false, now });
  } else {
    const areas = classifyFiles(changedGitFiles());
    next = nextVersion(current, { ...areas, now });
  }
  const body = formatVersion(next, false);
  const label = formatVersionLabel(next, promptAt);
  if (args.includes('--dry-run')) {
    console.log(label);
  } else {
    pkg.version = body;
    pkg.versionTime = promptAt;
    writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
    console.log(formatVersion(current, true), '->', label);
  }
}
