/**
 * HUD e menus em DOM, no estilo Pokemon FireRed. Especificacao secoes 11 e 13.
 *
 * Texto em DOM em vez de canvas: a fonte Press Start 2P fica nitida em qualquer
 * escala e o leitor de tela alcanca os menus. A tela do jogo continua no canvas.
 */

import { DOCTRINES, type DoctrineId } from '../data/doctrines';
import { ROLES, TEAM_NAMES, type RoleId } from '../data/roles';
import { TURN_FRAMES } from '../data/constants';
import { aaCovering, isMarked, teamDoctrines } from '../core/combat';
import { activeUnit, isCpu } from '../core/turns';
import { BLUEPRINTS, BLUEPRINT_NAMES } from '../core/world';
import { vestHolder, vestRoundsLeft } from '../core/vest';
import { jetReady } from '../core/carrier';
import { CARRIER } from '../data/carrier';
import { TERRITORY } from '../data/gadgets';
import type { World } from '../core/types';
import { doctrineIcon, faceIcon, icon, roleItemIcon } from './icons';

/** Quadros que uma mensagem fica na tela (60 por segundo). */
const BANNER_LIFE = 110;
/** Quadros finais em que ela some. */
const BANNER_FADE = 14;
/** Espaco minimo entre duas mensagens novas. */
const BANNER_GAP = 22;
/** Mensagens visiveis ao mesmo tempo. */
const BANNER_MAX = 2;
/** Mensagens esperando a vez; as mais velhas sao descartadas. */
const BANNER_QUEUE = 4;

/** Altura do retrato no cartao do soldado (px CSS). */
const CARD_FACE = 24;
/** Altura do icone da arma no cartao. */
const CARD_ITEM = 9;

/** Elementos da HUD, buscados uma vez. */
export class Hud {
  private readonly turnTag: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly windL: HTMLElement;
  private readonly windR: HTMLElement;
  private readonly modeTag: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly info: HTMLElement;
  private readonly docline: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly items: HTMLElement;
  private readonly rBtn: HTMLElement | null;
  private frame = 0;
  private lastInfo = '';
  private lastDocs = '';

  private bannerQueue: string[] = [];
  /** Quadros ate a proxima mensagem poder entrar (espaca as rajadas). */
  private bannerGap = 0;
  /** Mensagens na tela, com os quadros que faltam para sairem. */
  private bannerLive: { el: HTMLElement; text: string; t: number }[] = [];
  private lastCards = '';
  private lastItems = '';
  private lastMode = '';

  constructor(root: ParentNode) {
    const pick = (id: string): HTMLElement => {
      const el = root.querySelector<HTMLElement>(`#${id}`);
      if (!el) throw new Error(`elemento ${id} nao existe no HTML`);
      return el;
    };
    this.turnTag = pick('turnTag');
    this.timer = pick('timer');
    this.windL = pick('windL');
    this.windR = pick('windR');
    this.modeTag = pick('modeTag');
    this.cards = pick('cards');
    this.info = pick('info');
    this.docline = pick('docline');
    this.banner = pick('banner');
    this.items = pick('items');
    this.rBtn = root.querySelector<HTMLElement>('[data-btn="r"]');
  }

  /** Enfileira um anuncio; ignora repetidos ainda na fila ou na tela. */
  pushBanner(text: string): void {
    if (this.bannerQueue.includes(text) || this.bannerLive.some((m) => m.text === text)) return;
    this.bannerQueue.push(text);
    // rajada longa: fica so com as mais novas
    if (this.bannerQueue.length > BANNER_QUEUE) this.bannerQueue.splice(0, this.bannerQueue.length - BANNER_QUEUE);
  }

  /**
   * Avanca as mensagens. Chame por quadro. Ficam embaixo, perto da agua, no
   * maximo BANNER_MAX de cada vez: a mais velha sai quando chega outra.
   */
  private stepBanner(): void {
    for (const m of this.bannerLive) {
      m.t--;
      if (m.t === BANNER_FADE) m.el.classList.add('out');
    }
    if (this.bannerLive.some((m) => m.t <= 0)) {
      for (const m of this.bannerLive) if (m.t <= 0) m.el.remove();
      this.bannerLive = this.bannerLive.filter((m) => m.t > 0);
    }
    if (this.bannerGap > 0) {
      this.bannerGap--;
      return;
    }
    const next = this.bannerQueue.shift();
    if (next === undefined) return;
    const old = this.bannerLive.length >= BANNER_MAX ? this.bannerLive[0] : undefined;
    if (old && old.t > BANNER_FADE) {
      old.t = BANNER_FADE;
      old.el.classList.add('out');
    }
    const el = document.createElement('div');
    el.className = next.startsWith('VEZ D') ? 'msg turn' : 'msg';
    el.textContent = next;
    this.banner.appendChild(el);
    this.bannerLive.push({ el, text: next, t: BANNER_LIFE });
    this.bannerGap = BANNER_GAP;
  }

  /** Atualiza tudo a partir do estado (MVP update/renderCards/updateInfo/updateDocs). */
  update(w: World): void {
    this.stepBanner();
    this.frame++;
    const cpuTurn = isCpu(w, w.cur);

    // etiqueta do time: o MVP so troca no startTurn; antes disso fica VERDE
    if (w.phase === 'setup' || (w.phase === 'brief' && w.turnN === 1 && !w.turn)) {
      this.set(this.turnTag, 'VERDE');
      this.turnTag.className = 'tag green';
    } else {
      const label =
        w.localTeam !== undefined
          ? w.cur === w.localTeam
            ? 'SUA VEZ'
            : 'OPONENTE'
          : cpuTurn
            ? 'CPU'
            : w.matchKind !== 'hot'
              ? 'SUA VEZ'
              : TEAM_NAMES[w.cur];
      this.set(this.turnTag, label);
      this.turnTag.className = `tag ${w.cur === 0 ? 'green' : 'tan'}`;
    }

    // cronometro (MVP: fuga, mira ou "--")
    if (w.phase === 'fire' && w.retreat > 0 && !cpuTurn) {
      this.set(this.timer, `🏃${Math.ceil(w.retreat / 60)}`);
      this.timer.className = 'low';
    } else if (w.phase === 'aim' && !cpuTurn) {
      const secs = Math.ceil(w.timer / 60);
      this.set(this.timer, String(secs));
      this.timer.className = secs <= 10 ? 'low' : '';
    } else {
      this.set(this.timer, '--');
    }

    // medidor de vento, a cada 4 quadros
    if (this.frame % 4 === 0) {
      const p = Math.min(50, (Math.abs(w.windVis) * 50) / (w.weather === 'vendaval' ? 2 : 1));
      this.windL.style.width = `${w.windVis < 0 ? p : 0}%`;
      this.windR.style.width = `${w.windVis > 0 ? p : 0}%`;
    }

    // itens da mochila (MVP updateItems)
    const inv = w.teams[w.cur].inv;
    if ((inv.para > 0 || inv.parts > 0 || inv.jetpack > 0 || inv.shovel > 0) && !cpuTurn) {
      this.items.style.display = 'block';
      const it = (name: string, emoji: string): string => icon(name, 11) || emoji;
      const html =
        (inv.para > 0 ? `<span>${it('item-para', '🪂')} L: REFORÇO ×${inv.para}</span>` : '') +
        (inv.jetpack > 0 ? `<span>${it('item-pack', '🎒')}×${inv.jetpack}</span>` : '') +
        (inv.shovel > 0 ? `<span>${it('item-shovel', '⛏')}×${inv.shovel}</span>` : '') +
        (inv.parts > 0 ? `<span>${it('item-build', '🔧')}×${inv.parts}</span>` : '');
      if (html !== this.lastItems) this.items.innerHTML = this.lastItems = html;
    } else {
      this.items.style.display = 'none';
    }

    // clima e modo (MVP updateMode)
    let m = { sol: '☀', chuva: '🌧', vendaval: '🌪', noite: '🌙' }[w.weather] ?? '';
    if (w.mode === 'rei') m += ` 🥫 ${w.teams[0].score}×${w.teams[1].score}`;
    else if (w.mode === 'vip') m += ' 👑 VIP';
    else if (w.mode === 'bandeira') m += ' 🚩 BANDEIRA';
    else if (w.mode === 'forte') m += ' 🛏 FORTE';
    else if (w.mode === 'territorio') m += ` 🚩 ${w.teams[0].score}×${w.teams[1].score}/${TERRITORY.win}`;
    else if (w.mode === 'resgate') m += w.gadgets.some((g) => g.kind === 'cell' && !g.used) ? ' 🔒 RESGATE' : ' 🔓 RESGATADO';
    else if (w.mode === 'missao') {
      const mi = w.missions[w.cur];
      m += mi && !cpuTurn ? ` 🕵 ${mi.kind === 'alvo' ? 'ALVO' : `${mi.have}/${mi.need}`}` : ' 🕵 MISSÃO';
    }
    if (w.carrier) {
      const T = w.teams[w.cur];
      const n = T.jetParts ?? 0;
      m += jetReady(w, w.cur) ? ' ✈ PRONTO (L)' : n >= CARRIER.jetParts ? ' ✈ …' : ` ✈ ${n}/${CARRIER.jetParts}`;
    }
    if (w.vest) {
      const h = vestHolder(w);
      m += h ? ` 🦺 ${TEAM_NAMES[h.team]}: ${vestRoundsLeft(w)} ROD.` : ' 🦺 SOLTO';
    }
    if (m.trim()) {
      this.modeTag.style.display = 'block';
      // o caca do porta-avioes aparece desenhado (F-35) no lugar do ✈
      const jet = icon('jet-icon', 11);
      const html = jet ? m.split('✈').join(jet) : m;
      if (html !== this.lastMode) this.modeTag.innerHTML = this.lastMode = html;
    } else {
      this.modeTag.style.display = 'none';
    }

    this.renderCards(w);
    this.renderInfo(w, cpuTurn);
  }

  private set(el: HTMLElement, text: string): void {
    if (el.textContent !== text) el.textContent = text;
  }

  /** Cartoes dos soldados do time da vez (MVP renderCards). */
  private renderCards(w: World): void {
    const t = w.cur;
    const list = w.units.filter((u) => u.team === t);
    const html = list
      .map((u) => {
        const R = ROLES[u.role];
        const pc = Math.round((Math.max(0, u.hp) / u.max) * 100);
        const cl = pc > 50 ? '' : pc > 20 ? 'y' : 'r';
        const sel = w.active[t] === u.id;
        const st =
          (u.guard ? '👁' : '') +
          (isMarked(w, u, t === 0 ? 1 : 0) ? '🎯' : '') +
          (u.hidden ? '🥫' : '') +
          (u.inTank >= 0 ? '🛡' : '') +
          (u.gold ? '✨' : '');
        const wp = u.alive ? st || (u.role === 'radio' ? `MÍSSIL ×${u.ammo}` : `${Math.max(0, u.hp)} HP`) : 'FORA';
        const sub = u.inTank >= 0 && w.tanks[u.inTank]?.kind === 'sub';
        // retrato "em acao": quem esta atirando agora, ou quem esta quase caindo
        const act = u.alive && ((sel && (w.charging || w.phase === 'fire')) || pc <= 20);
        const face =
          u.inTank >= 0 ? icon(sub ? 'item-sub' : 'item-tank', CARD_FACE * 0.7) : faceIcon(u.role, CARD_FACE, act);
        const weapon = u.inTank >= 0 ? '' : roleItemIcon(u.role, CARD_ITEM);
        return `<div class="card ${t ? 'tanc' : ''} ${sel ? 'sel' : ''} ${u.alive ? '' : 'dead'}${face ? ' hasface' : ''}" data-uid="${u.id}">
      ${face ? `<div class="pf">${face}</div>` : ''}
      <div class="nm"><span>${u.inTank >= 0 ? (sub ? 'SUBMARINO' : 'TANQUE') : R.arma.toUpperCase()}</span><span>${weapon || R.icon}</span></div>
      <div class="hpb"><i class="${cl}" style="width:${pc}%"></i></div>
      <div class="wp">${wp}</div></div>`;
      })
      .join('');
    if (html !== this.lastCards) {
      this.cards.innerHTML = html;
      this.cards.style.gridTemplateColumns = `repeat(${Math.max(4, Math.min(list.length, 6))},1fr)`;
      this.lastCards = html;
    }
  }

  /** Linha de ajuda (MVP updateInfo) e doutrinas (MVP updateDocs). */
  private renderInfo(w: World, cpuTurn: boolean): void {
    const u = activeUnit(w);
    if (!u) return;
    const small = this.rBtn?.querySelector('small');
    let html: string;
    if (w.localTeam !== undefined && w.cur !== w.localTeam) {
      html = 'Vez do oponente: ele está mirando...';
      if (small) this.set(small, 'ESPECIAL');
    } else if (cpuTurn) {
      html = 'CPU está planejando o ataque...';
      if (small) this.set(small, 'ESPECIAL');
    } else {
      let s = `<b style="color:#fff">${u.name.toUpperCase()}</b> · `;
      if (u.hidden) s += 'Escondido na lata: imune e +10 HP por turno. ◀▶ sai. A lata tomba após 3 turnos.';
      else if (u.inTank >= 0 && w.tanks[u.inTank]?.kind === 'sub') {
        s += `SUBMARINO: ◀▶ ${w.tanks[u.inTank]?.afloat ? 'navega' : 'vira'}, ▲▼ mira, segure A: míssil que a antiaérea NÃO pega (${w.tanks[u.inTank]?.ammo ?? 0} restantes). R sai.`;
      } else if (u.inTank >= 0) s += 'TANQUE: ◀▶ anda, ▲▼ mira o canhão, segure A p/ força. Imune a bala. R sai.';
      else if (u.role === 'engineer') {
        s += `PROJETO (▲▼): <b style="color:#ffe060">${BLUEPRINT_NAMES[BLUEPRINTS[u.bp] ?? 'sand']}</b> · peças 🔧×${w.teams[u.team].inv.parts}. A constrói. R conserta.`;
      } else {
        s += ROLES[u.role].info;
        if (u.role === 'radio') {
          const aa = aaCovering(w, w.targetX[u.team], u.team) >= 0;
          s += aa ? ' <span style="color:#ff9a8a">ALVO COBERTO!</span>' : ' <span style="color:#9f9">ALVO LIVRE</span>';
        }
      }
      if (w.shakenAim) s += ' <span style="color:#ffb070">· MIRA TREMENDO</span>';
      if (u.burn > 0) s += ' <span style="color:#ff9050">· DERRETENDO (água ou médico apagam)</span>';
      if (w.units.some((e) => e.alive && isMarked(w, e, u.team))) s += ' <span style="color:#ff8080">· ALVO MARCADO: MIRA GUIADA</span>';
      html = s;
      if (small) this.set(small, u.inTank >= 0 ? 'SAIR' : ROLES[u.role].spec ?? 'ESPECIAL');
      this.rBtn?.classList.toggle('dim', !(u.inTank >= 0 || ROLES[u.role].spec));
    }
    if (html !== this.lastInfo) {
      this.info.innerHTML = html;
      this.lastInfo = html;
    }
    if (cpuTurn) return;
    // MVP updateDocs (vazio ate o primeiro turno: o MVP so preenche no startTurn)
    if (!w.turn) {
      if (this.lastDocs !== '') this.docline.innerHTML = this.lastDocs = '';
      return;
    }
    const t = w.cur;
    const chips = (ids: DoctrineId[]): string =>
      ids
        .map(
          (id) =>
            `<span style="color:${DOCTRINES[id].bom ? '#9f9' : '#ff9a8a'}">${doctrineIcon(id, 10) || DOCTRINES[id].icone} ${DOCTRINES[id].nome} <small style="opacity:.8">(${DOCTRINES[id].efeito})</small></span>`,
        )
        .join(' · ') || '<span style="opacity:.6">nenhuma doutrina</span>';
    const other = t === 0 ? 1 : 0;
    const docs =
      `<b style="color:#fff">DOUTRINA ${TEAM_NAMES[t]}:</b> ${chips(teamDoctrines(w, t))}` +
      (isCpu(w, t)
        ? ''
        : ` &nbsp;|&nbsp; <b style="color:#fff">INIMIGO:</b> ${teamDoctrines(w, other)
            .map((id) => doctrineIcon(id, 10) || DOCTRINES[id].icone)
            .join(' ')}`);
    if (docs !== this.lastDocs) {
      this.docline.innerHTML = docs;
      this.lastDocs = docs;
    }
  }

  /** Ajuda do soldado e doutrinas, para as dicas da pausa. */
  tipsHtml(): string {
    return [this.lastInfo, this.lastDocs].filter((s) => s !== '').join('<br><br>');
  }

  /** Clique num cartao troca o soldado ativo. */
  onCardClick(handler: (uid: number) => void): void {
    this.cards.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-uid]');
      if (!card) return;
      const uid = Number.parseInt(card.dataset.uid ?? '', 10);
      if (!Number.isNaN(uid)) handler(uid);
    });
  }

  /** Segundos de turno, para quem precisa do total. */
  static turnSeconds(): number {
    return TURN_FRAMES / 60;
  }
}

/** Cartao de uma funcao na tela de esquadrao. */
export function roleCard(role: RoleId, count: number, locked: boolean): string {
  const d = ROLES[role];
  const face = faceIcon(role, 34);
  return `<div class="rc${count > 0 ? ' on' : ''}${locked ? ' lock' : ''}${face ? ' hasface' : ''}" data-role="${role}" data-n="${count}">
    ${face ? `<div class="pf">${face}</div>` : ''}<div><b>${d.nome}</b>${roleItemIcon(role, 9)} ${d.arma}<br><span class="muted">${d.info}</span></div>
  </div>`;
}
