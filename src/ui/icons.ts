/**
 * Icones desenhados do HTML (art/sheets/retratos.jpg, icones-itens.jpg e
 * insignias.jpg -> public/ui/icons.png). Cada icone e um <i> com a folha de
 * fundo, ampliada para a altura pedida. Sem o quadro, cai no emoji antigo.
 */

import type { DoctrineId } from '../data/doctrines';
import type { RoleId } from '../data/roles';
import { ICONS, ICONS_SIZE, ICONS_VERSION } from './iconAtlas';

const SHEET = `./ui/icons.png?v=${ICONS_VERSION}`;

const px = (v: number): string => `${Math.round(v * 100) / 100}px`;

/** HTML de um icone com `h` px de altura (a largura segue o desenho). Vazio se nao existe. */
export function icon(name: string, h: number, cls = ''): string {
  const f = ICONS[name];
  if (!f) return '';
  const k = h / f[3];
  return (
    `<i class="ic${cls ? ` ${cls}` : ''}" style="width:${px(f[2] * k)};height:${px(h)};` +
    `background-image:url(${SHEET});background-position:${px(-f[0] * k)} ${px(-f[1] * k)};` +
    `background-size:${px(ICONS_SIZE[0] * k)} ${px(ICONS_SIZE[1] * k)}"></i>`
  );
}

/** Retrato do soldado; `act` = a cara "em acao". Funcoes sem retrato usam o icone da arma. */
export function faceIcon(role: RoleId, h: number, act = false): string {
  const base = `face-${role}`;
  if (ICONS[base]) return icon(act && ICONS[`${base}-act`] ? `${base}-act` : base, h, 'face');
  return roleItemIcon(role, h);
}

/** Icone da arma ou do veiculo de cada funcao. */
const ROLE_ITEM: Partial<Record<RoleId, string>> = {
  rifle: 'item-rifle',
  grenade: 'item-grenade',
  bazooka: 'item-bazooka',
  radio: 'item-radio',
  medic: 'item-medic',
  engineer: 'item-build',
  sniper: 'item-sniper',
  flamer: 'item-flame',
  launcher: 'item-launcher',
  sub: 'item-sub',
};

/** Icone da arma da funcao, ou vazio quando nao ha desenho. */
export function roleItemIcon(role: RoleId, h: number): string {
  const n = ROLE_ITEM[role];
  return n ? icon(n, h) : '';
}

/** Insignia da doutrina (painel com o desenho). */
export function doctrineIcon(id: DoctrineId, h: number): string {
  return icon(`doc-${id}`, h, 'badge');
}

/** Insignia da patente (soldado, cabo, sargento, tenente). */
export function rankIcon(id: string, h: number): string {
  return icon(`rank-${id}`, h, 'badge');
}
