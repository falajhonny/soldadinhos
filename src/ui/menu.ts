/**
 * Telas de menu no estilo FireRed: titulo, escolha de esquadrao e resultado.
 * Especificacao secao 13.
 */

import { DOCTRINES, doctrinesFor } from '../data/doctrines';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { MAPS, SKIRMISH_MAPS, type MapId } from '../data/maps';
import { ROLES, ROLE_ORDER, ROLES_START, type RoleId } from '../data/roles';
import { SQUAD_SIZE } from '../data/constants';
import type { GameMode, MatchConfig, MatchKind, Weather } from '../core/types';
import { Rng } from '../core/rng';
import { t } from '../i18n';
import { roleCard } from './hud';
import { doctrineIcon, faceIcon, icon, rankIcon } from './icons';
import { mountKid, type KidMood } from './kidScene';
import { nameOf, stickerCanvas } from './album';
import { albumProgress, allStickers, parseKey, VARIANTS, type Album } from '../core/album';
import { BOSSES, BOSS_ORDER, type BossId } from '../data/bosses';
import { MAP_PREVIEWS, MAP_PREVIEWS_VERSION } from './mapPreviews';

const MODES: readonly GameMode[] = ['mata', 'vip', 'rei', 'bandeira', 'missao', 'territorio', 'resgate', 'forte'];
const WEATHERS: readonly (Weather | 'aleatorio')[] = ['aleatorio', 'sol', 'chuva', 'vendaval', 'noite'];

export interface MenuOptions {
  map: MapId;
  mode: GameMode;
  weather: Weather | 'aleatorio';
  difficulty: DifficultyId;
  /** Colete salva-vidas na morte subita. */
  vest: boolean;
}

/** O que a tela de esquadrao mostra: titulo, inimigo e quais opcoes. */
export interface SquadView {
  title: string;
  /** Esquadrao inimigo ja sorteado; null quando o outro lado tambem escolhe. */
  enemy: readonly RoleId[] | null;
  /** Mostra modo, clima e mapa. */
  setup: boolean;
  /** Mostra a dificuldade da CPU. */
  cpu: boolean;
}

/** Escolhas do jogador na tela de esquadrao. */
export interface SquadChoice {
  squad: RoleId[];
  options: MenuOptions;
}

/** Cartao com a ilustracao do mapa e setas para trocar; vazio se o mapa ainda nao tem previa. */
function mapPreview(id: MapId): string {
  if (!MAP_PREVIEWS.includes(id)) return '';
  const nome = MAPS[id].nome;
  return `<div class="mapprev">
    <img src="./ui/mapas/${id}.jpg?v=${MAP_PREVIEWS_VERSION}" alt="${nome}" width="640" height="360" draggable="false">
    <span class="mapprev-name">${nome}</span>
    <button class="mapprev-arrow l" data-mapstep="-1" aria-label="Mapa anterior">◀</button>
    <button class="mapprev-arrow r" data-mapstep="1" aria-label="Próximo mapa">▶</button>
  </div>`;
}

/** Descricao do mapa, com o clima fixo quando houver. */
function mapDesc(id: MapId): string {
  const m = MAPS[id];
  const fixed = m.weather ? ` <b>Clima fixo: ${t(`clima.${m.weather}`)}.</b>` : '';
  return `${m.desc ?? ''}${fixed}`;
}

/** Linha de XP do fim da campanha. */
export interface GainRow {
  nome: string;
  role: RoleId;
  /** Patente depois da partida (insignia). */
  rank: string;
  xp: number;
  promo: string | null;
  ferido: boolean;
}

export class Menu {
  constructor(private readonly overlay: HTMLElement) {}

  private show(html: string): void {
    this.overlay.classList.remove('hide');
    this.overlay.innerHTML = `<div class="menu frbox">${html}</div>`;
    // figurinhas: <div data-stk="rifle:dourado" data-own="1"> vira o cartao desenhado
    this.overlay.querySelectorAll<HTMLElement>('[data-stk]').forEach((el) => {
      el.prepend(stickerCanvas(el.dataset.stk ?? '', el.dataset.own === '1'));
    });
  }

  /** Album de figurinhas. Resolve no VOLTAR. */
  album(album: Album): Promise<void> {
    return new Promise((resolve) => {
      const { have, total } = albumProgress(album);
      const card = (k: string): string => {
        const n = album[k] ?? 0;
        const p = parseKey(k);
        const rare = n > 0 && p && 'variant' in p && p.variant !== 'normal' ? ` stk-${p.variant}` : '';
        return `<div class="stk${rare}" data-stk="${k}" data-own="${n > 0 ? 1 : 0}"><span>${n > 0 ? nameOf(k) : '???'}</span>${n > 1 ? `<b>x${n}</b>` : ''}</div>`;
      };
      const all = allStickers();
      const roles = all.filter((k) => !k.startsWith('boss:'));
      const bosses = all.filter((k) => k.startsWith('boss:'));
      this.show(`
        <div class="title small-title">ÁLBUM DE FIGURINHAS</div>
        <div class="sub">${have} de ${total} figurinhas · raras: ${VARIANTS.filter((v) => v.id !== 'normal').map((v) => `${v.nome} ${Math.round(v.chance * 100)}%`).join(' · ')}<br>Ganhe pacotes jogando: vitória contra a CPU = 3 figurinhas.</div>
        <div class="act"><b>CHEFES DA CAMPANHA</b></div>
        <div class="stkgrid">${bosses.map(card).join('')}</div>
        <div class="act"><b>SOLDADINHOS</b></div>
        <div class="stkgrid">${roles.map(card).join('')}</div>
        <button class="mbtn" data-back>${t('menu.voltar')}</button>
      `);
      this.overlay.querySelector('[data-back]')?.addEventListener('click', () => resolve());
    });
  }

  /** Atos da campanha: um chefe por ato, cada um libera o seguinte. Resolve null no VOLTAR. */
  campaign(done: Record<string, boolean>): Promise<BossId | null> {
    return new Promise((resolve) => {
      const rows = BOSS_ORDER.map((id) => {
        const d = BOSSES[id];
        const open = d.ato === 1 || !!done[`c${d.ato - 1}`];
        const won = !!done[`c${d.ato}`];
        return `<button class="mbtn" data-a="${id}"${open ? '' : ' disabled'}>ATO ${d.ato}: ${open ? d.nome.toUpperCase() : '🔒 ???'}${won ? ' ✅' : ''}<small>${open ? `${MAPS[d.map].nome} · ${d.dica}` : `Vença o ato ${d.ato - 1} para liberar`}</small></button>`;
      }).join('');
      this.show(`
        <div class="title small-title">OPERAÇÃO CASA</div>
        <div class="sub">5 atos, um chefe por ato. Derrote o chefe para vencer (a escolta não conta).</div>
        ${rows}
        <button class="mbtn" data-back>${t('menu.voltar')}</button>
      `);
      this.overlay.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => {
        b.addEventListener('click', () => resolve(b.dataset.a as BossId));
      });
      this.overlay.querySelector('[data-back]')?.addEventListener('click', () => resolve(null));
    });
  }

  /** Esconde o overlay e devolve o controle a partida. */
  hide(): void {
    this.overlay.classList.add('hide');
    this.overlay.innerHTML = '';
  }

  /** Tela de titulo. Resolve com o modo de partida escolhido. */
  title(hasCampaign: boolean): Promise<MatchKind | 'online' | 'diario' | 'album'> {
    return new Promise((resolve) => {
      this.show(`
        <div class="title">${t('jogo.titulo')}<br><small>${t('jogo.subtitulo')}</small></div>
        <div class="sub">Artilharia por turnos · soldadinhos de plastico · pt-BR</div>
        <button class="mbtn" data-k="campanha">${t('menu.campanha')}<small>${t('menu.campanhaDesc')}</small></button>
        <button class="mbtn" data-k="cpu">${t('menu.batalha')}<small>${t('menu.batalhaDesc')}</small></button>
        <button class="mbtn" data-k="hot">${t('menu.dois')}<small>${t('menu.doisDesc')}</small></button>
        <button class="mbtn" data-k="diario">DESAFIO DO DIA<small>Mesmo mapa e esquadrão para todo mundo, hoje</small></button>
        <button class="mbtn" data-k="online">ONLINE<small>Jogue com um amigo pela internet (código da sala)</small></button>
        <button class="mbtn" data-k="album">ÁLBUM DE FIGURINHAS<small>Soldadinhos raros: dourado, transparente, derretido</small></button>
        <div class="small">Teclado: setas/WASD andar e mirar · X ou espaco = A · Z = B · Q = L · E = R · Shift = SELECT · Esc = START</div>
        <div class="small copy">© 2026 Plastic Soldiers · plasticsoldier.app · todos os direitos reservados</div>
      `);
      this.overlay.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => {
        b.addEventListener('click', () => {
          const k = b.dataset.k as MatchKind | 'campanha' | 'online' | 'diario' | 'album';
          resolve(k === 'campanha' && hasCampaign ? 'campanha' : k === 'campanha' ? 'cpu' : k);
        });
      });
    });
  }

  /**
   * Escolha de esquadrao com doutrina ao vivo, esquadrao inimigo, mapa, modo,
   * clima e dificuldade. Resolve quando o jogador confirma 4 funcoes.
   */
  squad(
    unlocked: readonly RoleId[],
    injured: Partial<Record<RoleId, number>>,
    initial: MenuOptions,
    view: SquadView,
  ): Promise<SquadChoice> {
    return new Promise((resolve) => {
      const chosen: RoleId[] = [];
      const options: MenuOptions = { ...initial };
      const enemy = view.enemy;
      const need = Math.min(SQUAD_SIZE, unlocked.filter((r) => !((injured[r] ?? 0) > 0)).length);

      const render = (): void => {
        const docsMine = doctrinesFor(chosen);
        const docsEnemy = enemy ? doctrinesFor(enemy) : [];
        const chips = (ids: readonly string[]): string =>
          ids.length === 0
            ? `<span class="muted">${t('menu.nenhumaDoutrina')}</span>`
            : ids
                .map((id) => {
                  const d = DOCTRINES[id as keyof typeof DOCTRINES];
                  return `<span class="${d.bom ? 'good' : 'bad'}">${doctrineIcon(id as keyof typeof DOCTRINES, 12) || d.icone} ${d.nome} <small>(${d.efeito})</small></span>`;
                })
                .join(' · ');

        const grid = ROLE_ORDER.map((r) => {
          const count = chosen.filter((c) => c === r).length;
          const locked = !unlocked.includes(r) || (injured[r] ?? 0) > 0;
          return roleCard(r, count, locked);
        }).join('');

        const cycle = (
          key: string,
          label: string,
          value: string,
        ): string => `<button class="mbtn tiny" data-cycle="${key}">${label}: <b>${value}</b></button>`;

        this.show(`
          <div class="title small-title">${view.title}</div>
          ${enemy ? `<div class="act"><b>INIMIGO:</b> ${enemy.map((r) => ROLES[r].nome).join(', ')}<br>${chips(docsEnemy)}</div>` : ''}
          <div class="rgrid">${grid}</div>
          <div class="act"><b>${t('menu.doutrinaSua')}:</b> ${chosen.length > 0 ? chips(docsMine) : '<span class="muted">escolha 4 soldados</span>'}</div>
          ${view.setup ? cycle('mode', t('menu.modo'), t(`modos.${options.mode}`)) : ''}
          ${view.setup ? `<div class="desc">${t(`modos.${options.mode}Desc`)}</div>` : ''}
          ${view.setup ? cycle('weather', t('menu.clima'), options.weather === 'aleatorio' ? t('menu.aleatorio') : t(`clima.${options.weather}`)) : ''}
          ${view.setup ? mapPreview(options.map) : ''}
          ${view.setup ? cycle('map', t('menu.mapa'), MAPS[options.map].nome) : ''}
          ${view.setup ? `<div class="desc">${mapDesc(options.map)}</div>` : ''}
          ${view.setup ? cycle('vest', '🦺 COLETE', options.vest ? 'LIGADO' : 'DESLIGADO') : ''}
          ${view.cpu ? cycle('diff', 'CPU', DIFFICULTIES[options.difficulty]?.nome ?? '') : ''}
          <button class="mbtn" data-go ${chosen.length === need ? '' : 'disabled'}>PRONTO ▶ (${chosen.length}/${need})</button>
          <button class="mbtn" data-clear>LIMPAR ESQUADRAO</button>
        `);

        this.overlay.querySelectorAll<HTMLElement>('[data-role]').forEach((el) => {
          el.addEventListener('click', () => {
            if (el.classList.contains('lock')) return;
            const r = el.dataset.role as RoleId;
            const at = chosen.indexOf(r);
            if (at >= 0) chosen.splice(at, 1);
            else if (chosen.length < need) chosen.push(r);
            render();
          });
        });
        this.overlay.querySelectorAll<HTMLElement>('[data-cycle]').forEach((el) => {
          el.addEventListener('click', () => {
            const k = el.dataset.cycle;
            if (k === 'map') {
              const i = SKIRMISH_MAPS.indexOf(options.map);
              options.map = SKIRMISH_MAPS[(i + 1) % SKIRMISH_MAPS.length];
            } else if (k === 'mode') {
              const i = MODES.indexOf(options.mode);
              options.mode = MODES[(i + 1) % MODES.length];
            } else if (k === 'weather') {
              const i = WEATHERS.indexOf(options.weather);
              options.weather = WEATHERS[(i + 1) % WEATHERS.length];
            } else if (k === 'vest') {
              options.vest = !options.vest;
            } else if (k === 'diff') {
              options.difficulty = ((options.difficulty + 1) % 3) as DifficultyId;
            }
            render();
          });
        });
        this.overlay.querySelectorAll<HTMLElement>('[data-mapstep]').forEach((el) => {
          el.addEventListener('click', () => {
            const n = SKIRMISH_MAPS.length;
            const i = SKIRMISH_MAPS.indexOf(options.map);
            options.map = SKIRMISH_MAPS[(i + Number(el.dataset.mapstep) + n) % n] ?? options.map;
            render();
          });
        });
        const go = this.overlay.querySelector<HTMLButtonElement>('[data-go]');
        go?.addEventListener('click', () => {
          if (chosen.length !== need) return;
          resolve({ squad: [...chosen], options });
        });
        this.overlay.querySelector<HTMLButtonElement>('[data-clear]')?.addEventListener('click', () => {
          chosen.length = 0;
          render();
        });
      };

      render();
    });
  }

  /** Briefing do sargento, com efeito de maquina de escrever. */
  brief(lines: readonly string[], who = 'SARGENTO VERDE'): Promise<void> {
    return new Promise((resolve) => {
      let i = 0;
      let shown = '';
      let char = 0;
      let timer = 0;

      const paint = (): void => {
        this.show(`
          <div class="dialog-box"><span class="who">${who}:</span>${shown}<span class="arrow">▼</span></div>
          <button class="mbtn" data-next>A / TOQUE P/ CONTINUAR</button>
        `);
        this.overlay.querySelector<HTMLButtonElement>('[data-next]')?.addEventListener('click', advance);
      };

      const advance = (): void => {
        const line = lines[i] ?? '';
        if (char < line.length) {
          char = line.length;
          shown = line;
          paint();
          return;
        }
        i++;
        if (i >= lines.length) {
          window.clearInterval(timer);
          resolve();
          return;
        }
        char = 0;
        shown = '';
      };

      timer = window.setInterval(() => {
        const line = lines[i] ?? '';
        if (char < line.length) {
          char += 2;
          shown = line.slice(0, char);
          paint();
        }
      }, 40);
      paint();
    });
  }

  /** Tela de resultado com XP e promocoes. */
  result(
    title: string,
    text: string,
    rows: readonly GainRow[],
    mood: KidMood = 'win',
    extra = '',
  ): Promise<void> {
    return new Promise((resolve) => {
      const list = rows
        .map(
          (r) =>
            `<div class="xprow"><span>${faceIcon(r.role, 18, r.ferido)} ${rankIcon(r.rank, 12)} ${r.nome}</span><span>+${r.xp} XP ${r.promo ? `<b class="good">${r.promo}</b>` : ''}${r.ferido ? `<b class="bad">FERIDO</b>` : ''}</span></div>`,
        )
        .join('');
      this.show(`
        <div class="kidwrap"></div>
        <div class="title">${mood === 'win' ? `${icon('win-star', 16)} ${title} ${icon('win-star', 16)}` : title}</div>
        <div class="sub">${text}</div>${extra}
        ${rows.length > 0 ? `<div class="act"><b>${t('resultado.xp')}</b></div>${list}` : ''}
        <button class="mbtn" data-ok>${t('resultado.continuar')}</button>
      `);
      const host = this.overlay.querySelector<HTMLElement>('.kidwrap');
      const unmount = host ? mountKid(host, mood) : (): void => undefined;
      this.overlay.querySelector<HTMLButtonElement>('[data-ok]')?.addEventListener('click', () => {
        unmount();
        resolve();
      });
    });
  }

  /** Escolhas simples (botoes empilhados). Resolve com a chave do botao. */
  choose<K extends string>(title: string, text: string, opts: readonly (readonly [K, string, string?])[]): Promise<K> {
    return new Promise((resolve) => {
      this.show(`
        <div class="title small-title">${title}</div>
        ${text ? `<div class="sub">${text}</div>` : ''}
        ${opts.map(([k, label, sub]) => `<button class="mbtn" data-c="${k}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}
      `);
      this.overlay.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((btn) => {
        btn.addEventListener('click', () => resolve(btn.dataset.c as K));
      });
    });
  }

  /** Pede o codigo da sala. Resolve null em VOLTAR. */
  askCode(): Promise<string | null> {
    return new Promise((resolve) => {
      this.show(`
        <div class="title small-title">ENTRAR NA SALA</div>
        <div class="sub">Digite o código de 4 letras que seu amigo recebeu.</div>
        <input id="roomCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false"
          style="font:inherit;font-size:20px;letter-spacing:8px;text-align:center;width:9em;padding:8px;margin:8px auto;display:block;text-transform:uppercase;border:3px solid #384850;border-radius:6px">
        <button class="mbtn" data-ok>ENTRAR</button>
        <button class="mbtn" data-back>${t('menu.voltar')}</button>
      `);
      const input = this.overlay.querySelector<HTMLInputElement>('#roomCode');
      input?.focus();
      const ok = (): void => {
        const v = (input?.value ?? '').trim().toUpperCase();
        if (v.length === 4) resolve(v);
        else input?.focus();
      };
      input?.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') ok();
      });
      this.overlay.querySelector('[data-ok]')?.addEventListener('click', ok);
      this.overlay.querySelector('[data-back]')?.addEventListener('click', () => resolve(null));
    });
  }

  /** Mensagem de espera com botao de cancelar. `cancelled` resolve no toque. */
  waiting(title: string, html: string): { cancelled: Promise<void> } {
    let done: () => void = () => undefined;
    const cancelled = new Promise<void>((r) => (done = r));
    this.show(`
      <div class="title small-title">${title}</div>
      <div class="sub">${html}</div>
      <div class="sub" style="opacity:.7">⏳ aguardando...</div>
      <button class="mbtn" data-cancel>CANCELAR</button>
    `);
    this.overlay.querySelector('[data-cancel]')?.addEventListener('click', () => done());
    return { cancelled };
  }

  /** Aviso com OK. */
  notice(title: string, text: string): Promise<void> {
    return this.choose(title, text, [['ok', 'OK']]).then(() => undefined);
  }
}

/** Esquadrao da CPU na batalha rapida: 4 das 8 funcoes, no maximo 2 iguais (MVP). */
export function enemySquad(rng: Rng): RoleId[] {
  const pool: RoleId[] = ['rifle', 'grenade', 'bazooka', 'radio', 'medic', 'sniper', 'flamer', 'engineer'];
  const out: RoleId[] = [];
  while (out.length < SQUAD_SIZE) {
    const r = rng.pick(pool);
    if (out.filter((x) => x === r).length < 2) out.push(r);
  }
  return out;
}

/** Monta a configuracao de partida a partir das escolhas. */
export function toMatchConfig(
  kind: MatchKind,
  choice: SquadChoice,
  enemy: readonly RoleId[],
  seed: number,
): MatchConfig {
  return {
    map: choice.options.map,
    mode: choice.options.mode,
    weather: choice.options.weather,
    kind,
    difficulty: choice.options.difficulty,
    squads: [choice.squad, enemy],
    seed,
    vest: choice.options.vest,
  };
}

/**
 * Funcoes liberadas. A progressao da especificacao secao 10 (5 funcoes no
 * inicio, 8 depois da Missao 1) vale so na campanha: na batalha rapida e no
 * 2 jogadores o esquadrao inteiro esta disponivel desde o primeiro minuto.
 */
export function unlockedRoles(missions: Record<string, boolean>, kind: MatchKind): RoleId[] {
  if (kind !== 'campanha') return [...ROLE_ORDER];
  return missions['c1'] ? [...ROLE_ORDER] : [...ROLES_START];
}

/** Soldados em descanso. Fora da campanha ninguem fica ferido entre partidas. */
export function injuredFor(
  injured: Partial<Record<RoleId, number>>,
  kind: MatchKind,
): Partial<Record<RoleId, number>> {
  return kind === 'campanha' ? injured : {};
}
