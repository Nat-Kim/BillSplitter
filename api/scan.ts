// POST /api/scan — Vercel Function. All the logic is in _lib/scanReceipt.ts.
// Needs ANTHROPIC_API_KEY in the Vercel project's environment variables.
import Anthropic from '@anthropic-ai/sdk';
import { handleScan, type CreateMessage } from './_lib/scanReceipt.js';

let client: Anthropic | undefined;

export function POST(request: Request): Promise<Response> {
  return handleScan(request, {
    createMessage: (): CreateMessage => {
      client ??= new Anthropic(); // reads ANTHROPIC_API_KEY; throws if it's missing
      return (params) => client!.beta.messages.create(params);
    },
  });
}
