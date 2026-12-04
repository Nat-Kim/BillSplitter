// Server side of receipt scanning: check the upload, ask Claude to read the receipt,
// return a ScanResult (see src/state/scan.ts). Runs on Vercel (api/scan.ts) and in
// the Vite dev server (vite.config.ts). The photo is never stored or logged.
import Anthropic from '@anthropic-ai/sdk';
import type { ScanResult } from '../../src/state/scan.js';

export const MODEL = 'claude-opus-5-5';
/** ~1.5 MB of image after base64. The client shrinks photos to ~200–500 KB first. */
export const MAX_IMAGE_BASE64_CHARS = 2_000_000;
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

/** Error codes the client turns into messages. */
export type ScanErrorCode =
  | 'method-not-allowed'
  | 'forbidden'
  | 'bad-request'
  | 'too-large'
  | 'unreadable'
  | 'busy'
  | 'not-configured'
  | 'failed';

const STATUS: Record<ScanErrorCode, number> = {
  'method-not-allowed': 405,
  forbidden: 403,
  'bad-request': 400,
  'too-large': 413,
  unreadable: 422,
  busy: 503,
  'not-configured': 500,
  failed: 502,
};

const SYSTEM_PROMPT = `You read photos of restaurant and bar receipts for a bill-splitting app. Transcribe the receipt into the JSON format you are given. The person will check your result against the paper receipt, so copy what is printed rather than guessing.

Money: write every amount as printed but in plain form, digits with a dot before the cents ("1234.56", "7", "0.50"): no currency symbol, no thousands separators. If the receipt uses a comma for decimals ("12,50"), write "12.50".

items: one entry per ordered line, in the order printed. "quantity" is the number of units on that line (1 if none is shown) and "lineTotal" is the price for the whole line. Modifiers or add-ons printed under an item with their own price are separate items; ones without a price belong to the item above and can be left out. Keep item names short and readable (expand obvious abbreviations only when sure).

Not items: subtotal, total, balance due, tax lines, service charges, tips, discounts, payment, change, and loyalty-point lines.

taxes: one entry per tax line (e.g. GST and PST separately). If tax is only shown as included in prices, use [].
serviceCharge: a service charge, auto-gratuity or delivery/admin fee added by the restaurant; "" if none.
discounts: discounts, comps, coupons and voids that reduce the bill, as positive amounts.
tip: a tip actually added to this bill, printed or handwritten (e.g. a "Tip" line or an amount written in the tip box); "" if none. Suggested-tip guides ("18% = 12.50, 20% = 13.90") and an empty tip line are not a tip.
subtotal and total: as printed; "" if not shown.

readable: false if the image is not a receipt, or too blurry, dark or cut off to read the prices; then leave the lists empty and the amounts "".`;

/** JSON Schema for structured output. Must match ScanResult. */
const SCAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['readable', 'items', 'taxes', 'serviceCharge', 'discounts', 'tip', 'subtotal', 'total'],
  properties: {
    readable: { type: 'boolean' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'quantity', 'lineTotal'],
        properties: {
          name: { type: 'string' },
          quantity: { type: 'integer' },
          lineTotal: { type: 'string' },
        },
      },
    },
    taxes: { type: 'array', items: { type: 'string' } },
    serviceCharge: { type: 'string' },
    discounts: { type: 'array', items: { type: 'string' } },
    tip: { type: 'string' },
    subtotal: { type: 'string' },
    total: { type: 'string' },
  },
} as const;

/** The one SDK call we use, so tests can pass a fake. */
export type CreateMessage = (
  params: Anthropic.Beta.MessageCreateParamsNonStreaming,
) => Promise<Anthropic.Beta.BetaMessage>;

export interface ScanDeps {
  /** Lazily created so a missing API key becomes a clean 'not-configured' error. */
  createMessage: () => CreateMessage;
  log?: (entry: Record<string, unknown>) => void;
}

/** Handle POST /api/scan. Body: { image: base64 string, mediaType: "image/jpeg" | ... } */
export async function handleScan(request: Request, deps: ScanDeps): Promise<Response> {
  const started = Date.now();
  const log = deps.log ?? ((entry) => console.log(JSON.stringify({ scan: entry })));
  const fail = (code: ScanErrorCode, extra: Record<string, unknown> = {}) => {
    log({ outcome: code, ms: Date.now() - started, ...extra });
    return json({ error: code }, STATUS[code]);
  };

  if (request.method !== 'POST') return fail('method-not-allowed');
  if (!isSameOrigin(request)) return fail('forbidden');

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('bad-request');
  }
  const upload = readUpload(body);
  if (upload === 'too-large') return fail('too-large');
  if (!upload) return fail('bad-request');

  let createMessage: CreateMessage;
  try {
    createMessage = deps.createMessage();
  } catch {
    return fail('not-configured');
  }

  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await createMessage({
      model: MODEL,
      max_tokens: 16000,
      // If the model ever declines, the API retries on a suitable fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCAN_SCHEMA } },
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: upload.mediaType, data: upload.image } },
            { type: 'text', text: 'Read this receipt.' },
          ],
        },
      ],
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.InternalServerError) {
      return fail('busy', { status: error.status });
    }
    if (
      error instanceof Anthropic.AuthenticationError ||
      error instanceof Anthropic.PermissionDeniedError ||
      // 400: e.g. "credit balance is too low" — retrying won't help, so don't suggest it.
      error instanceof Anthropic.BadRequestError
    ) {
      return fail('not-configured', { status: error.status });
    }
    if (error instanceof Anthropic.APIError) return fail('failed', { status: error.status });
    return fail('failed', { error: error instanceof Error ? error.name : 'unknown' });
  }

  const usage = { inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens };
  if (message.stop_reason === 'refusal') return fail('unreadable', { stop: 'refusal', ...usage });
  if (message.stop_reason !== 'end_turn') return fail('failed', { stop: message.stop_reason, ...usage });

  const result = parseResult(message);
  if (!result) return fail('failed', { stop: 'bad-json', ...usage });
  if (!result.readable) return fail('unreadable', usage);

  log({ outcome: 'ok', ms: Date.now() - started, items: result.items.length, model: message.model, ...usage });
  return json(result, 200);
}

/** Only our own pages may call this (blocks casual reuse from other sites; not real security). */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function readUpload(body: unknown): { image: string; mediaType: MediaType } | 'too-large' | null {
  if (typeof body !== 'object' || body === null) return null;
  const { image, mediaType } = body as Record<string, unknown>;
  if (typeof image !== 'string' || image.length === 0) return null;
  if (!MEDIA_TYPES.includes(mediaType as MediaType)) return null;
  if (image.length > MAX_IMAGE_BASE64_CHARS) return 'too-large';
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return null;
  return { image, mediaType: mediaType as MediaType };
}

/** Pull the JSON out of the reply and check it has the ScanResult shape. */
export function parseResult(message: Anthropic.Beta.BetaMessage): ScanResult | null {
  const text = message.content.find((block) => block.type === 'text');
  if (!text || text.type !== 'text') return null;
  let data: unknown;
  try {
    data = JSON.parse(text.text);
  } catch {
    return null;
  }
  return isScanResult(data) ? data : null;
}

function isScanResult(value: unknown): value is ScanResult {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const isString = (x: unknown) => typeof x === 'string';
  const isStringList = (x: unknown) => Array.isArray(x) && x.every(isString);
  const isItem = (x: unknown) => {
    if (typeof x !== 'object' || x === null) return false;
    const item = x as Record<string, unknown>;
    return isString(item.name) && Number.isInteger(item.quantity) && isString(item.lineTotal);
  };
  return (
    typeof v.readable === 'boolean' &&
    Array.isArray(v.items) &&
    v.items.every(isItem) &&
    isStringList(v.taxes) &&
    isString(v.serviceCharge) &&
    isStringList(v.discounts) &&
    isString(v.tip) &&
    isString(v.subtotal) &&
    isString(v.total)
  );
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
