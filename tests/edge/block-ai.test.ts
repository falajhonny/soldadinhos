/** Bloqueio de robos de IA (Edge Function do Netlify e preview local). */
import { describe, expect, it } from 'vitest';

import blockAi, { AI_BOTS, config, isAiBot } from '../../netlify/edge-functions/block-ai';

const next = { next: (): Promise<Response> => Promise.resolve(new Response('jogo', { status: 200 })) };

describe('bloqueio de robos de IA', () => {
  it('reconhece os robos de IA pelo User-Agent, sem diferenca de caixa', () => {
    expect(isAiBot('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot')).toBe(true);
    expect(isAiBot('Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)')).toBe(true);
    expect(isAiBot('CCBot/2.0 (https://commoncrawl.org/faq/)')).toBe(true);
    expect(isAiBot('Mozilla/5.0 (compatible; PerplexityBot/1.0)')).toBe(true);
    expect(isAiBot('Mozilla/4.5 (compatible; HTTrack 3.0x; Windows 98)')).toBe(true);
    for (const b of AI_BOTS) expect(isAiBot(`x ${b.toUpperCase()} y`)).toBe(true);
  });

  it('deixa passar navegadores e buscadores comuns', () => {
    expect(isAiBot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1')).toBe(false);
    expect(isAiBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36')).toBe(false);
    expect(isAiBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(false);
    expect(isAiBot('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)')).toBe(false);
    expect(isAiBot(null)).toBe(false);
    expect(isAiBot('')).toBe(false);
  });

  it('a funcao do Netlify devolve 403 ao robo e entrega o jogo ao jogador', async () => {
    const bot = await blockAi(new Request('https://plasticsoldier.app/', { headers: { 'user-agent': 'GPTBot/1.2' } }), next);
    expect(bot.status).toBe(403);
    expect(bot.headers.get('x-robots-tag')).toContain('noai');
    const gente = await blockAi(new Request('https://plasticsoldier.app/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/140.0' } }), next);
    expect(gente.status).toBe(200);
    expect(await gente.text()).toBe('jogo');
  });

  it('vale para o site todo, menos o robots.txt e o .well-known', () => {
    expect(config.path).toBe('/*');
    expect(config.excludedPath).toEqual(['/robots.txt', '/.well-known/*']);
  });
});
