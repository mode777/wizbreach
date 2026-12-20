/** Pure asset-budget evaluator for the GDD §9.2/§10.6 limits. */

export const AUDIO_BUDGET_BYTES = 800 * 1024;
export const COMBINED_BUDGET_BYTES = 1.25 * 1024 * 1024;

export const AUDIO_EXTENSIONS = [
  '.wav',
  '.mp3',
  '.ogg',
  '.oga',
  '.opus',
  '.m4a',
  '.aac',
  '.flac',
  '.weba',
] as const;

export const ART_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.avif',
  '.gif',
  '.svg',
  '.ico',
  '.atlas',
] as const;

export interface AssetFileSize {
  readonly path: string;
  readonly bytes: number;
}

export interface AssetBudgetBreakdown {
  readonly audioBytes: number;
  readonly artBytes: number;
  readonly otherBytes: number;
  readonly combinedBytes: number;
  readonly audioFiles: readonly AssetFileSize[];
  readonly artFiles: readonly AssetFileSize[];
}

export interface AssetBudgetResult extends AssetBudgetBreakdown {
  readonly audioLimitBytes: number;
  readonly combinedLimitBytes: number;
  readonly audioOverBudget: boolean;
  readonly combinedOverBudget: boolean;
  readonly ok: boolean;
  readonly overByBytes: number;
}

function extensionOf(path: string): string {
  const clean = path.split(/[?#]/)[0] ?? path;
  const index = clean.lastIndexOf('.');
  return index >= 0 ? clean.slice(index).toLowerCase() : '';
}

function isExtensionIn(
  extension: string,
  extensions: readonly string[],
): boolean {
  return extensions.includes(extension);
}

function normalizeBytes(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.ceil(value);
}

/** Categorize emitted files and calculate audio/art/combined byte totals. */
export function calculateAssetBudget(
  files: readonly AssetFileSize[],
): AssetBudgetBreakdown {
  let audioBytes = 0;
  let artBytes = 0;
  let otherBytes = 0;
  const audioFiles: AssetFileSize[] = [];
  const artFiles: AssetFileSize[] = [];
  for (const file of files) {
    const bytes = normalizeBytes(file.bytes);
    const extension = extensionOf(file.path);
    if (isExtensionIn(extension, AUDIO_EXTENSIONS)) {
      audioBytes += bytes;
      audioFiles.push({ path: file.path, bytes });
    } else if (isExtensionIn(extension, ART_EXTENSIONS)) {
      artBytes += bytes;
      artFiles.push({ path: file.path, bytes });
    } else {
      otherBytes += bytes;
    }
  }
  return {
    audioBytes,
    artBytes,
    otherBytes,
    combinedBytes: audioBytes + artBytes,
    audioFiles,
    artFiles,
  };
}

/** Evaluate whether emitted assets fit the 800 KB audio / 1.25 MB budget. */
export function evaluateAssetBudget(
  filesOrBreakdown:
    | readonly AssetFileSize[]
    | AssetBudgetBreakdown,
  limits: {
    readonly audioBytes?: number;
    readonly combinedBytes?: number;
  } = {},
): AssetBudgetResult {
  const breakdown = Array.isArray(filesOrBreakdown)
    ? calculateAssetBudget(filesOrBreakdown)
    : (filesOrBreakdown as AssetBudgetBreakdown);
  const audioLimitBytes = limits.audioBytes ?? AUDIO_BUDGET_BYTES;
  const combinedLimitBytes = limits.combinedBytes ?? COMBINED_BUDGET_BYTES;
  const audioOverBudget = breakdown.audioBytes > audioLimitBytes;
  const combinedOverBudget = breakdown.combinedBytes > combinedLimitBytes;
  const overByBytes = Math.max(
    audioOverBudget ? breakdown.audioBytes - audioLimitBytes : 0,
    combinedOverBudget
      ? breakdown.combinedBytes - combinedLimitBytes
      : 0,
  );
  return {
    ...breakdown,
    audioLimitBytes,
    combinedLimitBytes,
    audioOverBudget,
    combinedOverBudget,
    ok: !audioOverBudget && !combinedOverBudget,
    overByBytes,
  };
}

export const computeAssetBudget = calculateAssetBudget;
export const checkAssetBudget = evaluateAssetBudget;
export const AUDIO_LIMIT_BYTES = AUDIO_BUDGET_BYTES;
export const COMBINED_LIMIT_BYTES = COMBINED_BUDGET_BYTES;

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}
