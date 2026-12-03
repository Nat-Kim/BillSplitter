// Browser side of receipt scanning: send the shrunk photo to /api/scan (api/scan.ts)
// and turn every failure into one of a few reasons the UI can explain.
import type { ScanResult } from '../state/scan';
import type { ImageUpload } from './image';

export type ScanFailureReason =
  | 'offline'
  | 'unreadable'
  | 'too-large'
  | 'busy'
  | 'rate-limited'
  | 'unavailable'
  | 'failed';

export class ScanFailure extends Error {
  constructor(readonly reason: ScanFailureReason) {
    super(`Scan failed: ${reason}`);
    this.name = 'ScanFailure';
  }
}

/** Server error code (see api/_lib/scanReceipt.ts) → what we tell the user. */
const REASONS: Record<string, ScanFailureReason> = {
  unreadable: 'unreadable',
  'too-large': 'too-large',
  busy: 'busy',
  'not-configured': 'unavailable',
};

/** Ask the scanner to read the photo. Rejects with ScanFailure, or an AbortError if cancelled. */
export async function requestScan(
  upload: ImageUpload,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<ScanResult> {
  let response: Response;
  try {
    response = await fetchImpl('/api/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(upload),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ScanFailure('offline');
  }

  // Vercel Firewall's rate-limit rule on /api/scan answers 429 before our function runs.
  if (response.status === 429) throw new ScanFailure('rate-limited');

  const body: unknown = await response.json().catch(() => null);
  if (response.ok && isObject(body) && Array.isArray(body.items)) return body as unknown as ScanResult;

  const code = isObject(body) && typeof body.error === 'string' ? body.error : '';
  throw new ScanFailure(REASONS[code] ?? 'failed');
}

export function scanFailureMessage(reason: ScanFailureReason): string {
  switch (reason) {
    case 'offline':
      return "Couldn't reach the scanner. Check your connection and try again.";
    case 'unreadable':
      return "Couldn't read that receipt. Try a flat, well-lit photo of the whole receipt.";
    case 'too-large':
      return 'That photo is too large. Try a different one.';
    case 'busy':
      return 'The scanner is busy. Try again in a minute.';
    case 'rate-limited':
      return 'Too many scans in a row. Wait a few minutes and try again, or enter the bill by hand.';
    case 'unavailable':
      return "Scanning isn't available right now. You can still enter the bill by hand.";
    case 'failed':
      return 'Something went wrong reading the receipt. Try again, or enter it by hand.';
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
