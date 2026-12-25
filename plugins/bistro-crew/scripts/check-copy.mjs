// Mechanical checks for one campaign folder. Usage: node check-copy.mjs <campaign-folder>
// Exit codes: 0 = passed, 1 = problems found, 2 = wrong usage.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHANNELS = JSON.parse(readFileSync(new URL('./channels.json', import.meta.url), 'utf8'));
const PLACEHOLDER = /\[(?:\.{2,}|…)\]/;
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

const problems = [];
const report = (file, message) => problems.push(`${file}: ${message}`);

// Returns null and reports a problem when the file is missing.
const readMarkdown = (path, label) => {
  if (!existsSync(path)) {
    report(label, 'file is missing');
    return null;
  }
  return readFileSync(path, 'utf8')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '');
};

const stripEmphasis = (text) => text.replace(/[*`]/g, '');
const countChars = (text) => [...segmenter.segment(stripEmphasis(text).trim())].length;

// Makes text comparable across line wraps, emphasis, curly quotes, and accent encodings (NFC or NFD).
const normalize = (text) =>
  stripEmphasis(text).normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

const unquote = (text) => normalize(text).replace(/^"(.*)"$/, '$1').trim();

const parseSections = (text) => {
  const sections = [];
  const outside = [];
  for (const line of text.split('\n')) {
    const heading = line.match(/^##\s+(.+?)\s*#*$/);
    if (heading) sections.push({ name: normalize(heading[1]), lines: [] });
    else if (sections.length > 0) sections.at(-1).lines.push(line);
    else if (line.trim() && !/^#\s/.test(line)) outside.push(line);
  }
  return {
    outside,
    sections: sections.map(({ name, lines }) => ({ name, body: lines.join('\n').trim() })),
  };
};

const splitRow = (line) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, '|').trim());

// Returns one { columns, rows } per Markdown table, with lowercase column names.
const parseTables = (text) => {
  const lines = text.split('\n');
  const tables = [];
  for (let i = 0; i + 1 < lines.length; i += 1) {
    if (!lines[i].includes('|') || !/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1])) continue;
    const columns = splitRow(lines[i]).map((name) => normalize(name).toLowerCase());
    const rows = [];
    for (i += 2; i < lines.length && lines[i].includes('|'); i += 1) {
      const cells = splitRow(lines[i]);
      rows.push(Object.fromEntries(columns.map((name, index) => [name, cells[index] ?? ''])));
    }
    tables.push({ columns, rows });
  }
  return tables;
};

const checkPlaceholders = (label, text) => {
  text.split('\n').forEach((line) => {
    if (PLACEHOLDER.test(line)) report(label, `placeholder left in "${line.trim()}"`);
  });
};

const readChannels = (brief) => {
  const value = brief.match(/^[ \t]*(?:[-*][ \t]+)?\**Channels\**:\**[ \t]*(.+)$/im)?.[1];
  const names = (value ?? '')
    .split(',')
    .map((name) => normalize(name).toLowerCase().replace(/\.md$/, ''))
    .filter(Boolean);
  if (names.length === 0) report('brief.md', 'no "Channels:" line with at least one channel');
  return [...new Set(names)].filter((name) => {
    if (Object.hasOwn(CHANNELS, name)) return true;
    report('brief.md', `unknown channel "${name}" (known: ${Object.keys(CHANNELS).join(', ')})`);
    return false;
  });
};

const readBannedPhrases = (brand) => {
  const section = parseSections(brand).sections.find(({ name }) => name.toLowerCase() === 'banned phrases');
  if (!section) {
    report('BRAND.md', 'no "## Banned phrases" section');
    return [];
  }
  return [...section.body.matchAll(/^\s*[-*+]\s+(.+)$/gm)].map((match) => unquote(match[1])).filter(Boolean);
};

const checkBannedPhrases = (label, text, phrases) => {
  const copy = normalize(text);
  for (const phrase of phrases) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(copy)) {
      report(label, `banned phrase "${phrase}"`);
    }
  }
};

const checkSections = (label, text, rules) => {
  const { outside, sections } = parseSections(text);
  if (outside.length > 0) report(label, `text outside a section: "${outside[0].trim()}"`);

  const known = new Map(Object.keys(rules.sections).map((name) => [name.toLowerCase(), name]));
  for (const { name } of sections) {
    if (!known.has(name.toLowerCase())) report(label, `unexpected section "${name}"`);
  }

  for (const [name, limits] of Object.entries(rules.sections)) {
    const matches = sections.filter((section) => section.name.toLowerCase() === name.toLowerCase());
    if (matches.length > 1) report(label, `section "${name}" appears ${matches.length} times`);
    const body = matches[0]?.body;
    if (!body) {
      report(label, `section "${name}" is missing or empty`);
      continue;
    }
    const chars = countChars(body);
    if (limits.maxChars && chars > limits.maxChars) {
      report(label, `section "${name}" has ${chars} characters, limit ${limits.maxChars}`);
    }
    if (limits.minItems || limits.maxItems) {
      const items = body.match(/^(?:[-*+]|\d+[.)])\s+\S/gm)?.length ?? 0;
      if (items < limits.minItems || items > limits.maxItems) {
        report(label, `section "${name}" has ${items} list items, expected ${limits.minItems} to ${limits.maxItems}`);
      }
    }
  }

  const copy = sections.map(({ body }) => body).join('\n\n');
  const total = countChars(copy);
  if (rules.maxChars && total > rules.maxChars) report(label, `whole text has ${total} characters, limit ${rules.maxChars}`);
  return normalize(copy);
};

const readProduct = (product) => {
  const entries = new Map();
  for (const { columns, rows } of parseTables(product)) {
    if (!columns.includes('id')) continue;
    for (const row of rows) {
      const id = normalize(row.id).toUpperCase();
      if (!id) continue;
      if (entries.has(id)) report('PRODUCT.md', `ID ${id} is used more than once`);
      entries.set(id, {
        confirmed: normalize(row.confirmed ?? '').toLowerCase() === 'yes',
        isFeature: columns.includes('feature') || columns.includes('status') || id.startsWith('F'),
        status: normalize(row.status ?? '').toLowerCase(),
      });
    }
  }
  if (entries.size === 0) report('PRODUCT.md', 'no table with an ID column and at least one row');
  return entries;
};

// Adds user phrases (Q1, Q2, ...) from ICP.md. Other prefixes would skip the Confirmed check.
const addUserPhrases = (icp, entries) => {
  for (const { columns, rows } of parseTables(icp)) {
    if (!columns.includes('id') || !columns.includes('phrase')) continue;
    for (const row of rows) {
      const id = normalize(row.id).toUpperCase();
      if (!/^Q\d+$/.test(id)) report('ICP.md', `phrase ID "${id}" must look like Q1`);
      else if (entries.has(id)) report('ICP.md', `ID ${id} is used more than once`);
      else if (row.phrase && !PLACEHOLDER.test(row.phrase)) entries.set(id, { confirmed: true, isFeature: false, status: '' });
    }
  }
};

const checkClaimId = (id, text, entries) => {
  const entry = entries.get(id);
  if (!entry) return report('claims.md', `unknown ID ${id} for "${text}"`);
  if (!entry.confirmed) report('claims.md', `${id} is not confirmed in PRODUCT.md, used for "${text}"`);
  if (entry.isFeature && !['live', 'beta'].includes(entry.status)) {
    report('claims.md', `${id} has status "${entry.status || 'none'}", not live or beta, used for "${text}"`);
  }
};

const checkClaims = (claims, copies, entries) => {
  const required = ['channel file', 'exact text', 'id'];
  const tables = parseTables(claims).filter(({ columns }) => required.every((name) => columns.includes(name)));
  if (tables.length === 0) return report('claims.md', 'no table with the columns Channel file, Exact text, and ID');

  for (const row of tables.flatMap(({ rows }) => rows)) {
    const file = normalize(row['channel file']);
    const text = unquote(row['exact text']);
    const ids = normalize(row.id).toUpperCase().split(',').map((id) => id.trim()).filter(Boolean);

    if (!text) report('claims.md', `a row for "${file}" has no exact text`);
    else if (!copies.has(file)) report('claims.md', `"${file}" is not a channel file in this campaign`);
    else if (copies.get(file) !== null && !copies.get(file).includes(text)) {
      report('claims.md', `text not found in ${file}: "${text}"`);
    }
    if (ids.length === 0) report('claims.md', `no ID for "${text}"`);
    if (entries) ids.forEach((id) => checkClaimId(id, text, entries));
  }
};

const checkCampaign = (campaign) => {
  const marketing = resolve(campaign, '..', '..');
  const brief = readMarkdown(join(campaign, 'brief.md'), 'brief.md');
  const claims = readMarkdown(join(campaign, 'claims.md'), 'claims.md');
  const product = readMarkdown(join(marketing, 'PRODUCT.md'), 'PRODUCT.md');
  const icp = readMarkdown(join(marketing, 'ICP.md'), 'ICP.md');
  const brand = readMarkdown(join(marketing, 'BRAND.md'), 'BRAND.md');

  const channels = brief === null ? [] : readChannels(brief);
  const phrases = brand === null ? [] : readBannedPhrases(brand);
  const entries = product === null ? null : readProduct(product);
  if (icp !== null && entries !== null) addUserPhrases(icp, entries);
  if (brief !== null) checkPlaceholders('brief.md', brief);

  const copies = new Map();
  for (const channel of channels) {
    const file = `${channel}.md`;
    const text = readMarkdown(join(campaign, file), file);
    copies.set(file, null);
    if (text === null) continue;
    checkPlaceholders(file, text);
    checkBannedPhrases(file, text, phrases);
    copies.set(file, checkSections(file, text, CHANNELS[channel]));
  }

  // A leftover channel file would otherwise look checked when it was not.
  for (const channel of Object.keys(CHANNELS)) {
    if (brief !== null && !channels.includes(channel) && existsSync(join(campaign, `${channel}.md`))) {
      report(`${channel}.md`, 'file exists but the channel is not in the brief');
    }
  }

  if (claims !== null) {
    checkPlaceholders('claims.md', claims);
    checkClaims(claims, copies, entries);
  }
  return channels;
};

const args = process.argv.slice(2);
if (args.length !== 1 || !statSync(args[0], { throwIfNoEntry: false })?.isDirectory()) {
  console.error('Usage: node check-copy.mjs <campaign-folder>');
  process.exitCode = 2;
} else {
  const channels = checkCampaign(resolve(args[0]));
  if (problems.length > 0) {
    console.log(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`OK: ${channels.join(', ')}`);
  }
}
