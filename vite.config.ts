import { defineConfig, type Plugin } from 'vite';

import { isAiBot } from './netlify/edge-functions/block-ai';

/**
 * O mesmo bloqueio de robos de IA da Edge Function do Netlify, no `npm run dev`
 * e no `npm run preview`, para testar em casa: curl -A GPTBot http://localhost:4173/
 */
function blockAiLocal(): Plugin {
  const guard = (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: { statusCode: number; setHeader(k: string, v: string): void; end(s: string): void }, next: () => void): void => {
    const ua = req.headers['user-agent'];
    const path = req.url ?? '/';
    if (path.startsWith('/robots.txt') || path.startsWith('/.well-known/') || !isAiBot(Array.isArray(ua) ? ua[0] : ua)) {
      next();
      return;
    }
    res.statusCode = 403;
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.setHeader('x-robots-tag', 'noindex, noai, noimageai');
    res.end('Acesso negado a robos de IA. Veja /robots.txt\nAI crawlers are not allowed. See /robots.txt\n');
  };
  return {
    name: 'block-ai-local',
    configureServer: (server) => void server.middlewares.use(guard),
    configurePreviewServer: (server) => void server.middlewares.use(guard),
  };
}

export default defineConfig({
  base: './',
  plugins: [blockAiLocal()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  server: { host: true, port: 5173 },
});
