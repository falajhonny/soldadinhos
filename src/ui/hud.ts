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
  private bannerT = 0;
  private lastCards = '';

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

  /** Enfileira um anuncio; ignora repetidos ainda na fila. */
  pushBanner(text: string): void {
    if (this.bannerQueue.includes(text)) return;
    this.bannerQueue.push(text);
  }

  /** Avanca a faixa de anuncios. Chame por quadro. */
  private stepBanner(): void {
    if (this.bannerT > 0) {
      this.bannerT--;
      return;
    }
    const next = this.bannerQueue.shift();
    if (next === undefined) return;
    this.banner.textContent = next;
    this.banner.classList.remove('show');
    void this.banner.offsetWidth; // reinicia a animacao
    this.banner.classList.add('show');
    this.bannerT = 50;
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
      this.set(
        this.items,
        (inv.para > 0 ? `🪂 L: REFORÇO ×${inv.para} ` : '') +
          (inv.jetpack > 0 ? `🎒×${inv.jetpack} ` : '') +
          (inv.shovel > 0 ? `⛏×${inv.shovel} ` : '') +
          (inv.parts > 0 ? `🔧×${inv.parts}` : ''),
      );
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
      this.set(this.modeTag, m);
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
        return `<div class="card ${t ? 'tanc' : ''} ${sel ? 'sel' : ''} ${u.alive ? '' : 'dead'}" data-uid="${u.id}">
      <div class="nm"><span>${u.inTank >= 0 ? (w.tanks[u.inTank]?.kind === 'sub' ? 'SUBMARINO' : 'TANQUE') : R.arma.toUpperCase()}</span><span>${R.icon}</span></div>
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
            `<span style="color:${DOCTRINES[id].bom ? '#9f9' : '#ff9a8a'}">${DOCTRINES[id].icone} ${DOCTRINES[id].nome} <small style="opacity:.8">(${DOCTRINES[id].efeito})</small></span>`,
        )
        .join(' · ') || '<span style="opacity:.6">nenhuma doutrina</span>';
    const other = t === 0 ? 1 : 0;
    const docs =
      `<b style="color:#fff">DOUTRINA ${TEAM_NAMES[t]}:</b> ${chips(teamDoctrines(w, t))}` +
      (isCpu(w, t) ? '' : ` &nbsp;|&nbsp; <b style="color:#fff">INIMIGO:</b> ${teamDoctrines(w, other).map((id) => DOCTRINES[id].icone).join(' ')}`);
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
  return `<div class="rc${count > 0 ? ' on' : ''}${locked ? ' lock' : ''}" data-role="${role}" data-n="${count}">
    <b>${d.nome}</b>${d.arma}<br><span class="muted">${d.info}</span>
  </div>`;
}
