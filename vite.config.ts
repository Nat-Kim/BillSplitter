/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import Anthropic from '@anthropic-ai/sdk';
import type * as ScanModule from './api/_lib/scanReceipt';
import { faqJsonLdScript } from './src/lib/faq';

interface DevRequest extends AsyncIterable<Uint8Array<ArrayBuffer>> {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Dev only: serve POST /api/scan from the same code Vercel runs (api/_lib/scanReceipt.ts),
 * so `npm run dev` and `npm run dev:phone` work without the Vercel CLI.
 * Reads ANTHROPIC_API_KEY from .env.local (git-ignored).
 */
function devScanApi(): Plugin {
  return {
    name: 'divvyit-dev-scan-api',
    apply: 'serve',
    configureServer(server) {
      let client: { key: string; anthropic: Anthropic } | undefined;

      server.middlewares.use('/api/scan', async (incoming, res) => {
        // Re-read .env.local on every scan, so changing the key doesn't need a restart.
        const apiKey = loadEnv(server.config.mode, server.config.root, 'ANTHROPIC_').ANTHROPIC_API_KEY;
        // The bits of Node's IncomingMessage we use (the project has no @types/node).
        const req = incoming as unknown as DevRequest;
        const chunks: Uint8Array<ArrayBuffer>[] = [];
        for await (const chunk of req) chunks.push(chunk);
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (typeof value === 'string') headers.set(key, value);
        }
        const method = req.method ?? 'GET';
        const request = new Request(`http://${headers.get('host') ?? 'localhost'}/api/scan`, {
          method,
          headers,
          body: method === 'POST' ? new Blob(chunks) : undefined,
        });

        // Loaded through Vite so edits to the handler apply without restarting.
        const { handleScan } = (await server.ssrLoadModule('/api/_lib/scanReceipt.ts')) as typeof ScanModule;
        const response = await handleScan(request, {
          createMessage: () => {
            if (!apiKey) throw new Error('ANTHROPIC_API_KEY missing from .env.local');
            if (client?.key !== apiKey) client = { key: apiKey, anthropic: new Anthropic({ apiKey }) };
            const { anthropic } = client;
            return (params) => anthropic.beta.messages.create(params);
          },
        });

        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(await response.text());
      });
    },
  };
}

/**
 * Writes the landing FAQ (src/lib/faq.ts) into index.html as FAQPage structured data, in dev and
 * in the build, so crawlers that don't run JavaScript still read it and it always matches the page.
 */
function faqStructuredData(): Plugin {
  return {
    name: 'divvyit-faq-structured-data',
    transformIndexHtml: () => [
      { tag: 'script', attrs: { type: 'application/ld+json' }, children: faqJsonLdScript(), injectTo: 'head' },
    ],
  };
}

export default defineConfig({
  plugins: [react(), devScanApi(), faqStructuredData()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'api/**/*.test.ts'],
  },
});
