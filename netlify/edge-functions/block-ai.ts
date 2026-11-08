/**
 * Barra os robos de IA conhecidos antes de entregar qualquer arquivo do jogo.
 *
 * Roda no Netlify (Edge Function, Deno) e tambem no `npm run preview` local
 * (vite.config.ts importa isAiBot), entao da para testar em casa com
 * `curl -A GPTBot http://localhost:4173/`.
 *
 * Vale para quem se identifica honestamente; o robots.txt e as etiquetas
 * noai/tdm-reservation completam o pedido. Nao ha como barrar quem finge ser
 * um navegador comum: o jogo roda no navegador e precisa ser baixado.
 */

/** Pedacos do User-Agent dos robots de IA e de copiadores de site (em minusculas). */
export const AI_BOTS = [
  // OpenAI
  'gptbot',
  'chatgpt-user',
  'oai-searchbot',
  // Anthropic
  'claudebot',
  'claude-web',
  'claude-user',
  'claude-searchbot',
  'anthropic-ai',
  // Google (Gemini) e Apple (Apple Intelligence) usam tokens so no robots.txt;
  // os demais se identificam no User-Agent
  'google-extended',
  'applebot-extended',
  'perplexitybot',
  'perplexity-user',
  'ccbot',
  'bytespider',
  'meta-externalagent',
  'meta-externalfetcher',
  'facebookbot',
  'amazonbot',
  'cohere-ai',
  'cohere-training-data-crawler',
  'mistralai-user',
  'ai2bot',
  'diffbot',
  'youbot',
  'duckassistbot',
  'imagesiftbot',
  'omgilibot',
  'timpibot',
  'velenpublicwebcrawler',
  'webzio-extended',
  'scrapy',
  // copiadores de site inteiro
  'httrack',
  'webcopier',
  'sitesucker',
  'offline explorer',
] as const;

/** O User-Agent e de um robo de IA ou copiador conhecido? */
export function isAiBot(ua: string | null | undefined): boolean {
  if (!ua) return false;
  const s = ua.toLowerCase();
  return AI_BOTS.some((b) => s.includes(b));
}

/** Resposta para o robo barrado (o robots.txt continua liberado para ele ler a regra). */
export function blockedResponse(): Response {
  return new Response('Acesso negado a robos de IA. Veja /robots.txt\nAI crawlers are not allowed. See /robots.txt\n', {
    status: 403,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'x-robots-tag': 'noindex, noai, noimageai',
      'cache-control': 'no-store',
    },
  });
}

interface EdgeContext {
  next(): Promise<Response>;
}

export default async function blockAi(req: Request, context: EdgeContext): Promise<Response> {
  if (isAiBot(req.headers.get('user-agent'))) return blockedResponse();
  return context.next();
}

export const config = {
  path: '/*',
  excludedPath: ['/robots.txt', '/.well-known/*'],
};
