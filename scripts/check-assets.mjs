#!/usr/bin/env node
/* global console */
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

/**
 * Asset budget audit (GDD §9.2/§10.6): emitted local audio <= 800 KB and
 * emitted art + audio <= 1.25 MB. Run after `npm run build`; defaults to
 * auditing `dist/` and falls back to source audio assets when `dist/` has not
 * been built yet.
 */

const AUDIO_BUDGET_BYTES = 800 * 1024;
const COMBINED_BUDGET_BYTES = 1.25 * 1024 * 1024;
const AUDIO_EXTENSIONS = new Set([
  '.wav',
  '.mp3',
  '.ogg',
  '.oga',
  '.opus',
  '.m4a',
  '.aac',
  '.flac',
  '.weba',
]);
const ART_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.avif',
  '.gif',
  '.svg',
  '.ico',
  '.atlas',
]);

function extensionOf(filePath) {
  return path.extname(filePath.split(/[?#]/)[0] ?? filePath).toLowerCase();
}

function walk(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, base, out);
    } else if (entry.isFile()) {
      out.push({
        path: path.relative(base, full).split(path.sep).join('/'),
        bytes: statSync(full).size,
      });
    }
  }
  return out;
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function evaluate(files) {
  let audioBytes = 0;
  let artBytes = 0;
  const audioFiles = [];
  const artFiles = [];
  for (const file of files) {
    const ext = extensionOf(file.path);
    if (AUDIO_EXTENSIONS.has(ext)) {
      audioBytes += file.bytes;
      audioFiles.push(file);
    } else if (ART_EXTENSIONS.has(ext)) {
      artBytes += file.bytes;
      artFiles.push(file);
    }
  }
  const combinedBytes = audioBytes + artBytes;
  return {
    audioBytes,
    artBytes,
    combinedBytes,
    audioFiles,
    artFiles,
    audioOverBudget: audioBytes > AUDIO_BUDGET_BYTES,
    combinedOverBudget: combinedBytes > COMBINED_BUDGET_BYTES,
    ok:
      audioBytes <= AUDIO_BUDGET_BYTES &&
      combinedBytes <= COMBINED_BUDGET_BYTES,
  };
}

const args = process.argv.slice(2);
let target = 'dist';
let explicit = false;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--dir' || arg === '-d') {
    target = args[index + 1] ?? 'dist';
    index += 1;
    explicit = true;
  } else if (!arg.startsWith('-')) {
    target = arg;
    explicit = true;
  }
}

const root = process.cwd();
let resolved = path.resolve(root, target);
let fallback = false;
if (!existsSync(resolved)) {
  if (!explicit) {
    const sourceAudio = path.resolve(root, 'src/audio/assets');
    if (existsSync(sourceAudio)) {
      resolved = sourceAudio;
      fallback = true;
      console.log(
        'dist/ not found; auditing local source audio assets instead. Run npm run build to audit emitted assets.',
      );
    } else {
      console.error(`Asset directory not found: ${resolved}`);
      process.exit(1);
    }
  } else {
    console.error(`Asset directory not found: ${resolved}`);
    process.exit(1);
  }
}

const files = walk(resolved);
const result = evaluate(files);
console.log(
  `${fallback ? 'Source audio' : path.relative(root, resolved) || '.'}: ${files.length} file(s)`,
);
console.log(`Audio: ${formatBytes(result.audioBytes)} / 800 KB`);
console.log(
  `Art + audio: ${formatBytes(result.combinedBytes)} / 1.25 MB`,
);
for (const file of result.audioFiles) {
  console.log(`  audio ${file.path} ${formatBytes(file.bytes)}`);
}
for (const file of result.artFiles) {
  console.log(`  art   ${file.path} ${formatBytes(file.bytes)}`);
}
if (!result.ok) {
  if (result.audioOverBudget) {
    console.error(
      `Audio budget exceeded by ${formatBytes(result.audioBytes - AUDIO_BUDGET_BYTES)}.`,
    );
  }
  if (result.combinedOverBudget) {
    console.error(
      `Art+audio budget exceeded by ${formatBytes(result.combinedBytes - COMBINED_BUDGET_BYTES)}.`,
    );
  }
  process.exit(1);
}
console.log('Asset budgets OK.');
