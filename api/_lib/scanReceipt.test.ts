import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { ScanResult } from '../../src/state/scan.js';
import { handleScan, MAX_IMAGE_BASE64_CHARS, MODEL, type CreateMessage } from './scanReceipt.js';

const RECEIPT: ScanResult = {
  readable: true,
  items: [{ name: 'Burger', quantity: 1, lineTotal: '16.00' }],
  taxes: ['2.08'],
  serviceCharge: '',
  discounts: [],
  tip: '',
  subtotal: '16.00',
  total: '18.08',
};

/** A fake Claude reply carrying `text` (thinking block first, like the real API). */
function reply(text: string, stop: Anthropic.Beta.BetaStopReason = 'end_turn'): Anthropic.Beta.BetaMessage {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: MODEL,
    content: [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text, citations: null },
    ],
    stop_reason: stop,
    stop_sequence: null,
    usage: { input_tokens: 2500, output_tokens: 900 },
  } as unknown as Anthropic.Beta.BetaMessage;
}

function request(body: unknown, headers: Record<string, string> = {}, method = 'POST'): Request {
  return new Request('https://divvyit.example/api/scan', {
    method,
    headers: { origin: 'https://divvyit.example', host: 'divvyit.example', 'content-type': 'application/json', ...headers },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

const upload = { image: 'aGVsbG8=', mediaType: 'image/jpeg' };

async function scan(req: Request, createMessage: CreateMessage = async () => reply(JSON.stringify(RECEIPT))) {
  const log = vi.fn();
  const fake = vi.fn(createMessage);
  const res = await handleScan(req, { createMessage: () => fake, log });
  return { res, body: (await res.json()) as unknown, fake, log };
}

describe('handleScan', () => {
  it('returns the scan result for a valid upload', async () => {
    const { res, body } = await scan(request(upload));
    expect(res.status).toBe(200);
    expect(body).toEqual(RECEIPT);
  });

  it('sends the image to Claude with the expected settings', async () => {
    const { fake } = await scan(request(upload));
    const params = fake.mock.calls[0]![0];
    expect(params.model).toBe('claude-haiku-5-5');
    expect(params.output_config?.effort).toBe('low');
    expect(params.output_config?.format?.type).toBe('json_schema');
    expect(params.fallbacks).toBeUndefined(); // Haiku 5.5 has no server-side fallback
    const content = params.messages[0]!.content as Anthropic.Beta.BetaContentBlockParam[];
    expect(content[0]).toEqual({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: 'aGVsbG8=' },
    });
  });

  it('logs only the outcome and token counts, never the receipt', async () => {
    const { log } = await scan(request(upload));
    const entry = log.mock.calls[0]![0] as Record<string, unknown>;
    expect(entry).toMatchObject({ outcome: 'ok', items: 1, inputTokens: 2500, outputTokens: 900 });
    expect(JSON.stringify(entry)).not.toContain('Burger');
    expect(JSON.stringify(entry)).not.toContain('aGVsbG8=');
  });

  it('rejects calls from other sites before calling Claude', async () => {
    const { res, fake } = await scan(request(upload, { origin: 'https://evil.example' }));
    expect(res.status).toBe(403);
    expect(fake).not.toHaveBeenCalled();
  });

  it('rejects other methods', async () => {
    const { res } = await scan(request(undefined, {}, 'GET'));
    expect(res.status).toBe(405);
  });

  it.each([
    ['not JSON', 'nope'],
    ['no image', { mediaType: 'image/jpeg' }],
    ['unsupported type', { image: 'aGVsbG8=', mediaType: 'image/gif' }],
    ['not base64', { image: 'hello world!', mediaType: 'image/jpeg' }],
  ])('rejects a bad upload (%s) without calling Claude', async (_label, body) => {
    const { res, fake } = await scan(request(body));
    expect(res.status).toBe(400);
    expect(fake).not.toHaveBeenCalled();
  });

  it('rejects an image that is too large', async () => {
    const { res, fake } = await scan(request({ image: 'A'.repeat(MAX_IMAGE_BASE64_CHARS + 4), mediaType: 'image/jpeg' }));
    expect(res.status).toBe(413);
    expect(fake).not.toHaveBeenCalled();
  });

  it('reports an unreadable photo', async () => {
    const { res, body } = await scan(request(upload), async () =>
      reply(JSON.stringify({ ...RECEIPT, readable: false, items: [] })),
    );
    expect(res.status).toBe(422);
    expect(body).toEqual({ error: 'unreadable' });
  });

  it('treats a refusal as unreadable', async () => {
    const { res } = await scan(request(upload), async () => reply('', 'refusal'));
    expect(res.status).toBe(422);
  });

  it('fails cleanly on a cut-off or malformed reply', async () => {
    expect((await scan(request(upload), async () => reply('{"readable":', 'max_tokens'))).res.status).toBe(502);
    expect((await scan(request(upload), async () => reply('{"readable": true}'))).res.status).toBe(502);
  });

  it('reports "busy" when Claude is rate limited', async () => {
    const { res, body } = await scan(request(upload), async () => {
      throw new Anthropic.RateLimitError(429, undefined, 'rate limited', new Headers());
    });
    expect(res.status).toBe(503);
    expect(body).toEqual({ error: 'busy' });
  });

  it('reports "not-configured" when the account is out of credit', async () => {
    const { res, body, log } = await scan(request(upload), async () => {
      throw new Anthropic.BadRequestError(400, undefined, 'Your credit balance is too low', new Headers());
    });
    expect(res.status).toBe(500);
    expect(body).toEqual({ error: 'not-configured' });
    expect(log.mock.calls[0]![0]).toMatchObject({ outcome: 'not-configured', status: 400 });
  });

  it('reports "not-configured" when the API key is missing', async () => {
    const res = await handleScan(request(upload), {
      createMessage: () => {
        throw new Error('ANTHROPIC_API_KEY missing');
      },
      log: () => {},
    });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'not-configured' });
  });
});
