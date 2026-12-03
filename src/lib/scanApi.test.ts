import { describe, expect, it, vi } from 'vitest';
import type { ScanResult } from '../state/scan';
import { fitWithin } from './image';
import { requestScan, ScanFailure, scanFailureMessage, type ScanFailureReason } from './scanApi';

const upload = { image: 'aGVsbG8=', mediaType: 'image/jpeg' as const };
const result: ScanResult = {
  readable: true,
  items: [{ name: 'Gelato', quantity: 1, lineTotal: '6.00' }],
  taxes: [],
  serviceCharge: '',
  discounts: [],
  tip: '',
  subtotal: '',
  total: '',
};

const respond = (status: number, body: unknown) =>
  vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

async function reasonFor(fetchImpl: typeof fetch): Promise<ScanFailureReason | 'no error'> {
  try {
    await requestScan(upload, undefined, fetchImpl);
    return 'no error';
  } catch (error) {
    if (error instanceof ScanFailure) return error.reason;
    throw error;
  }
}

describe('requestScan', () => {
  it('posts the photo as JSON and returns the result', async () => {
    const fetchImpl = respond(200, result);
    await expect(requestScan(upload, undefined, fetchImpl)).resolves.toEqual(result);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/scan');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(upload);
  });

  it.each([
    [422, { error: 'unreadable' }, 'unreadable'],
    [413, { error: 'too-large' }, 'too-large'],
    [503, { error: 'busy' }, 'busy'],
    [429, '<html>Too Many Requests</html>', 'rate-limited'],
    [500, { error: 'not-configured' }, 'unavailable'],
    [502, { error: 'failed' }, 'failed'],
    [500, '<html>Internal error</html>', 'failed'],
    [200, { nope: true }, 'failed'],
  ] as const)('maps HTTP %i %j to "%s"', async (status, body, reason) => {
    expect(await reasonFor(respond(status, body))).toBe(reason);
  });

  it('reports "offline" when the request never gets through', async () => {
    expect(await reasonFor(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))).toBe('offline');
  });

  it('lets a cancel through as an AbortError, not a scan failure', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn(async () => Promise.reject(new DOMException('Aborted', 'AbortError')));
    await expect(requestScan(upload, controller.signal, fetchImpl)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('has a message for every reason', () => {
    const reasons: ScanFailureReason[] = [
      'offline',
      'unreadable',
      'too-large',
      'busy',
      'rate-limited',
      'unavailable',
      'failed',
    ];
    for (const reason of reasons) expect(scanFailureMessage(reason)).toMatch(/\w/);
  });
});

describe('fitWithin', () => {
  it('shrinks the long side to the limit and keeps the shape', () => {
    expect(fitWithin(1080, 1933, 1600)).toEqual({ width: 894, height: 1600 });
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
  });

  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});
