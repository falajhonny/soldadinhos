/**
 * Textos do jogo. Todo o texto visivel vem daqui (especificacao secao 14).
 * Hoje so pt-BR; a assinatura de `t` ja aceita outros idiomas sem mudar quem usa.
 */

import ptBR from './pt-BR.json';

export type Strings = typeof ptBR;

const BUNDLES = { 'pt-BR': ptBR } as const;
export type Locale = keyof typeof BUNDLES;

let current: Locale = 'pt-BR';

/** Troca o idioma. */
export function setLocale(loc: Locale): void {
  current = loc;
}

/** Pacote de textos do idioma atual. */
export function strings(): Strings {
  return BUNDLES[current];
}

/**
 * Busca um texto por caminho pontuado, ex.: t('menu.campanha').
 * Devolve o proprio caminho se faltar, para a falta aparecer na tela em vez de
 * virar texto vazio.
 */
export function t(path: string): string {
  const parts = path.split('.');
  let node: unknown = strings();
  for (const p of parts) {
    if (typeof node !== 'object' || node === null) return path;
    node = (node as Record<string, unknown>)[p];
  }
  return typeof node === 'string' ? node : path;
}

/** Lista de textos por caminho, ex.: list('briefing'). */
export function list(path: string): string[] {
  const parts = path.split('.');
  let node: unknown = strings();
  for (const p of parts) {
    if (typeof node !== 'object' || node === null) return [];
    node = (node as Record<string, unknown>)[p];
  }
  return Array.isArray(node) ? (node as string[]) : [];
}
