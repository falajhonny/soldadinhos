/**
 * Ponto de entrada. Monta o Phaser, liga controles, audio, HUD e menus, e
 * conduz o ciclo titulo -> esquadrao -> briefing -> partida -> resultado.
 */


import { JET_CALL, jetReady } from './core/carrier';
import { JETPACK_CALL, SHOVEL_CALL } from './data/items';
import { ROLES, ROLE_ORDER, type RoleId } from './data/roles';
import { Rng } from './core/rng';
import { createWorld, makeUnit } from './core/levels';
import { callPlane, startTurn } from './core/turns';
import { beginMatch } from './core/world';
import { emptyInput, type TeamId } from './core/types';
import { MAPS, SKIRMISH_MAPS, type MapId } from './data/maps';
import { Lockstep } from './net/lockstep';
import { hostRoom, joinRoom, type NetLink } from './net/room';
import { PauseBox, type PauseItem } from './ui/pauseBox';

import type { FrameInput, GameMode, MatchConfig, MatchKind, Weather, World } from './core/types';
import { createMvpView, type MvpView } from './render/mvp/MvpView';
import { Audio } from './audio/sfx';
import { Music } from './audio/music';
import { Controls } from './ui/gbaControls';
import { Hud } from './ui/hud';
import { playIntro } from './ui/intro';
import { Menu, enemySquad, injuredFor, toMatchConfig, unlockedRoles, type GainRow, type SquadChoice } from './ui/menu';
import type { KidMood } from './ui/kidScene';
import { applyLayout, currentLayout, setPreferred, type Layout } from './ui/layout';
import { list, t } from './i18n';
import { load, rankFor, save, xpEarned, type SaveData } from './save';
import { addStickers, bossKey, packSize, rollPack } from './core/album';
import { BOSSES, type BossId } from './data/bosses';
import { nameOf } from './ui/album';
import { loadToySoldiers } from './ui/toySoldier';
import { loadSprites } from './render/sprites';
import { loadBackgrounds } from './render/bgArt';
import { ATLAS_VERSION } from './render/spriteAtlas';

declare global {
  interface Window {
    /** Instantaneo do estado, so de leitura, para o smoke test automatizado. */
    __soldadinhos?: {
      turnN: number;
      phase: string;
      cur: number;
      units: number;
      result: string | null;
    };
  }
}

/** Esconde a legenda do teclado depois que o jogador comeca a jogar. */
function fadeKeysOnPlay(root: HTMLElement): void {
  const keys = root.querySelector<HTMLElement>('#keys');
  if (!keys) return;
  let hidden = false;
  const hide = (): void => {
    if (hidden) return;
    hidden = true;
    keys.classList.add('hide');
  };
  window.addEventListener('keydown', hide, { once: true });
  window.setTimeout(hide, 25_000);
}

class App {
  private readonly audio = new Audio();
  private readonly music: Music;
  private readonly controls = new Controls();
  private readonly menu: Menu;
  private readonly hud: Hud;
  private saveData: SaveData;

  private game: MvpView | null = null;
  private introShown = false;
  private world: World | null = null;
  private paused = false;
  private layout: Layout;
  private readonly pauseBox: PauseBox;
  /** Mapa da partida atual (trilha sonora). */
  private mapId: MapId = 'quintal';
  /** Partida online em andamento. */
  private net: { link: NetLink; lock: Lockstep; team: TeamId } | null = null;
  /** Fim forcado da partida (saida, queda da conexao). */
  private abortMatch: (() => void) | null = null;


  constructor(private readonly root: HTMLElement) {
    this.layout = currentLayout();
    applyLayout(root, this.layout);
    fadeKeysOnPlay(root);
    this.music = new Music(this.audio);
    const overlay = root.querySelector<HTMLElement>('#overlay');
    if (!overlay) throw new Error('overlay nao existe no HTML');
    this.menu = new Menu(overlay);
    this.hud = new Hud(root);
    this.saveData = load();
    this.audio.sound = this.saveData.options.sound;
    this.audio.music = this.saveData.options.music;
    this.audio.vibration = this.saveData.options.vibrate;
    const stageEl = root.querySelector<HTMLElement>('#stage');
    if (!stageEl) throw new Error('stage nao existe no HTML');
    this.pauseBox = new PauseBox(
      stageEl,
      root,
      () => this.audio.play('blip'),
      () => this.resume(),
    );

    this.controls.attach(root);
    this.hud.onCardClick((uid) => this.selectUnit(uid));

    // o audio so nasce num gesto. No iPhone o gesto valido e o touchend/click
    // (pointerdown nao conta) e o contexto volta a suspender ao sair do app,
    // entao todo gesto confere de novo (barato quando ja esta tocando).
    // unlock tambem religa o <audio> mudo do iPhone se o sistema o pausou
    const unlock = (): void => {
      this.audio.unlock();
      this.music.kick();
    };
    for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) {
      window.addEventListener(ev, unlock, { passive: true });
    }
    // app em segundo plano: a musica gravada para; ao voltar, retoma
    document.addEventListener('visibilitychange', () => {
      this.music.hidden(document.hidden);
      this.audio.hidden(document.hidden);
    });

    // START abre a pausa
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') void this.togglePause();
    });
    root.querySelector<HTMLElement>('[data-btn="start"]')?.addEventListener('click', () => {
      void this.togglePause();
    });
    // L (ou Q) abre a mochila: escolher o soldado do reforco
    window.addEventListener('keydown', (e) => {
      if ((e.code === 'KeyQ' || e.code === 'KeyL') && !e.repeat) this.openReinforce();
    });
    root.querySelector<HTMLElement>('[data-btn="l"]')?.addEventListener('pointerdown', () => this.openReinforce());

    // troca manual de layout, para quem joga de notebook com tela de toque
    const layoutBtn = root.querySelector<HTMLButtonElement>('#layoutBtn');
    layoutBtn?.addEventListener('click', () => {
      setPreferred(this.layout.mode === 'desktop' ? 'gba' : 'desktop');
      location.reload();
    });

    // o botao A fica vermelho enquanto carrega a forca
    const aBtn = root.querySelector<HTMLElement>('#aBtn');
    if (aBtn) {
      const tickCharge = (): void => {
        aBtn.classList.toggle('charging', this.world?.charging === true);
        requestAnimationFrame(tickCharge);
      };
      requestAnimationFrame(tickCharge);
    }

    // trilha sonora, escolhida pelo estado
    const tickMusic = (): void => {
      const w = this.world;
      const tense =
        w !== null &&
        (w.suddenDeath || (w.phase === 'aim' && w.matchKind !== 'hot' && w.cur === 0 && w.timer < 600));
      this.music.tick(Music.pick({ menu: w === null, tense, map: this.mapId }));
      requestAnimationFrame(tickMusic);
    };
    requestAnimationFrame(tickMusic);
  }

  /** Troca o soldado ativo pelo clique no cartao. */
  private selectUnit(uid: number): void {
    // passa pela entrada do quadro (o nucleo valida e toca o som)
    if (this.world) this.controls.selectUnit(uid);
  }

  /** Abre ou fecha a pausa (caixinha no palco, como no MVP). */
  private togglePause(): void {
    const w = this.world;
    if (!w) return;
    if (this.pauseBox.isOpen) {
      this.pauseBox.close();
      return;
    }
    if (w.phase === 'setup' || w.phase === 'brief' || w.phase === 'over') return;
    this.paused = true;
    // online o jogo nao para: so os controles deste aparelho ficam quietos
    if (!this.net) this.game?.setPaused(true);
    this.controls.releaseAll();
    this.audio.play('sel');
    const onOff = (v: boolean): string => (v ? 'ON' : 'OFF');
    const myTurn = (): boolean => (this.net ? w.cur === this.net.team : w.matchKind === 'hot' || w.cur === 0);
    const items: PauseItem[] = [
      { label: () => 'CONTINUAR', act: () => this.pauseBox.close() },
      {
        label: () => 'DICAS DO JOGO',
        act: () => this.pauseBox.show([{ label: () => '◀ VOLTAR', act: () => this.pauseBox.show(items) }], this.tipsHtml()),
      },
      {
        label: () => 'PASSAR A VEZ',
        act: () => {
          this.pauseBox.close();
          if (myTurn() && w.phase === 'aim' && !w.fired) this.controls.requestPass();
        },
      },
      {
        label: () => `SOM: ${onOff(this.audio.sound)}`,
        act: () => {
          this.audio.sound = !this.audio.sound;
          this.saveData.options.sound = this.audio.sound;
          save(this.saveData);
          this.pauseBox.render();
        },
      },
      {
        label: () => `MÚSICA: ${onOff(this.audio.music)}`,
        act: () => {
          this.audio.music = !this.audio.music;
          this.saveData.options.music = this.audio.music;
          save(this.saveData);
          if (!this.audio.music) this.music.stop();
          this.pauseBox.render();
        },
      },
      {
        label: () => `VIBRAÇÃO: ${onOff(this.audio.vibration)}`,
        act: () => {
          this.audio.vibration = !this.audio.vibration;
          this.saveData.options.vibrate = this.audio.vibration;
          save(this.saveData);
          this.pauseBox.render();
          this.audio.vibrate(60);
        },
      },
      {
        label: () => 'SAIR P/ MENU',
        act: () => {
          this.pauseBox.hide();
          this.paused = false;
          this.abortMatch?.();
        },
      },
    ];
    this.pauseBox.show(items);
  }

  /** Dicas da pausa: ajuda do soldado da vez, doutrinas e regras gerais. */
  private tipsHtml(): string {
    // as cores do painel (claras, sobre fundo roxo) somem na caixa branca
    const dark: Record<string, string> = {
      '#fff': '#202020',
      '#9f9': '#1f7a1f',
      '#ff9a8a': '#b02818',
      '#ffe060': '#8a6000',
      '#ff9050': '#b04010',
      '#ffb070': '#b04010',
      '#ff8080': '#b02818',
    };
    const now = this.hud.tipsHtml().replace(/color:(#[0-9a-f]{3,6})/gi, (m, c: string) => {
      const d = dark[c.toLowerCase()];
      return d ? `color:${d}` : m;
    });
    const gerais = [
      'Segure A para carregar a força do tiro; solte para atirar.',
      'Depois de atirar, ainda dá para fugir andando um pouquinho.',
      '📻 Rádio de paraquedas: da rodada 4 em diante, L abre a mochila e você escolhe o soldado do reforço.',
      '🎒 Mochila a jato (caixa do avião): L e voar. Segure B p/ subir, ◀▶ voa, A atira do alto, R desliga. 7 s de voo, só até a metade do mapa, e o vento empurra.',
      '⛏ Pá (caixa do avião): L e cavar. Abre na frente do soldado um buraco do tamanho da granada (aço não). 3 cavadas por caixa.',
      '🚢 Seu submarino está enterrado no seu lado (periscópio piscando). Exploda a terra em cima, entre andando por cima e dispare 3 mísseis que a antiaérea não pega.',
      '🪖 Tanque enterrado ou quebrado: cave com explosões ou conserte com o engenheiro (R).',
      '🛢 A lata esconde um soldado: imune e cura 10 por turno.',
      'Toque num cartão (ou teclas 1–8) para trocar de soldado. SELECT passa para o próximo.',
    ];
    return (
      (now ? `${now}<br><br>` : '') +
      '<b style="color:#d03030">DICAS</b><br>' +
      gerais.map((g) => `• ${g}`).join('<br>')
    );
  }

  /** Menu da mochila: escolhe qual soldado o aviao vai soltar. */
  private openReinforce(): void {
    const w = this.world;
    if (!w || this.pauseBox.isOpen || w.phase !== 'aim' || w.fired) return;
    const mine = this.net ? w.cur === this.net.team : w.matchKind === 'hot' || w.cur === 0;
    if (!mine) return;
    const inv = w.teams[w.cur].inv;
    const jet = jetReady(w, w.cur);
    if (inv.para <= 0 && !jet && inv.jetpack <= 0 && inv.shovel <= 0) {
      this.audio.play('blip');
      this.hud.pushBanner('MOCHILA VAZIA: PEGUE UMA CAIXA DO AVIÃO 📦');
      return;
    }
    this.paused = true;
    if (!this.net) this.game?.setPaused(true);
    this.controls.releaseAll();
    this.audio.play('sel');
    this.pauseBox.show([
      ...(jet
        ? [
            {
              label: () => '✈ DECOLAR O CAÇA (míssil poderoso)',
              act: () => {
                this.pauseBox.close();
                this.controls.callRole(JET_CALL);
              },
            },
          ]
        : []),
      ...(inv.jetpack > 0
        ? [
            {
              label: () => `🎒 MOCHILA A JATO ×${inv.jetpack} (voar 7 s)`,
              act: () => {
                this.pauseBox.close();
                this.controls.callRole(JETPACK_CALL);
              },
            },
          ]
        : []),
      ...(inv.shovel > 0
        ? [
            {
              label: () => `⛏ PÁ: CAVAR UM BURACO (${inv.shovel} restam)`,
              act: () => {
                this.pauseBox.close();
                this.controls.callRole(SHOVEL_CALL);
              },
            },
          ]
        : []),
      ...(inv.para > 0 ? ROLE_ORDER : []).map((r, i) => ({
        label: () => `🪂 ${ROLES[r].icon} ${ROLES[r].nome.toUpperCase()}`,
        act: () => {
          this.pauseBox.close();
          this.controls.callRole(i);
        },
      })),
      { label: () => 'CANCELAR', act: () => this.pauseBox.close() },
    ]);
  }

  /** Fecha a pausa e volta a partida. */
  private resume(): void {
    this.paused = false;
    this.controls.releaseAll();
    this.controls.endFrame();
    this.game?.setPaused(false);
  }

  private destroyGame(): void {
    this.pauseBox.hide();
    this.paused = false;
    this.abortMatch = null;
    if (this.net) {
      this.net.lock.bye();
      const link = this.net.link;
      this.net = null;
      window.setTimeout(() => link.close(), 300);
    }
    this.game?.destroy();

    this.game = null;
    this.world = null;
  }

  /** Ciclo principal das telas. */
  async run(): Promise<void> {
    // desenhos dos soldadinhos, veiculos e caixas (enquanto carrega, vale o desenho antigo)
    void loadSprites(`${import.meta.env.BASE_URL}sprites/atlas.png?v=${ATLAS_VERSION}`);
    void loadBackgrounds(import.meta.env.BASE_URL);
    if (!this.introShown) {
      this.introShown = true;
      await playIntro({ soundLocked: () => (this.audio.music || this.audio.sound) && !this.audio.running });
    }
    // fotos dos soldadinhos para as figurinhas (em cache depois da abertura)
    void loadToySoldiers(`${import.meta.env.BASE_URL}intro/soldados.jpg`);
    for (;;) {
      this.mapId = 'quintal';
      const pick = await this.menu.title(true);
      this.audio.unlock();
      if (pick === 'online') {
        await this.runOnline();
        continue;
      }
      if (pick === 'diario') {
        await this.runDaily();
        continue;
      }
      if (pick === 'album') {
        await loadToySoldiers(`${import.meta.env.BASE_URL}intro/soldados.jpg`);
        await this.menu.album(this.saveData.album);
        continue;
      }
      const kind: MatchKind = pick;

      const seed = Date.now() & 0xffffffff;
      const unlocked = unlockedRoles(this.saveData.missions, kind);
      const saved = {
        map: this.saveData.options.map,
        mode: this.saveData.options.mode,
        weather: this.saveData.options.weather,
        difficulty: this.saveData.options.difficulty,
        vest: this.saveData.options.vest,
      };

      let cfg: MatchConfig;
      let boss: BossId | null = null;
      if (kind === 'campanha') {
        boss = await this.menu.campaign(this.saveData.missions);
        if (!boss) continue;
      }
      if (kind === 'hot') {
        // cada lado escolhe o proprio esquadrao, como no MVP
        const green = await this.menu.squad(unlocked, {}, saved, {
          title: 'VERDE: ESCOLHA 4',
          enemy: null,
          setup: true,
          cpu: false,
        });
        const tan = await this.menu.squad(unlocked, {}, green.options, {
          title: 'CÁQUI: ESCOLHA 4',
          enemy: null,
          setup: false,
          cpu: false,
        });
        this.rememberOptions(green.options);
        cfg = toMatchConfig(kind, green, tan.squad, seed);
      } else if (kind === 'campanha') {
        // ato da campanha: o chefe e a escolta dele, no mapa dele, sol, mata-mata
        const def = BOSSES[boss ?? 'gato'];
        const enemy: RoleId[] = [...def.escort];
        const choice = await this.menu.squad(unlocked, injuredFor(this.saveData.injured, kind), saved, {
          title: 'RECRUTAMENTO: ESCOLHA 4',
          enemy,
          setup: false,
          cpu: true,
        });
        this.rememberOptions(choice.options);
        cfg = toMatchConfig(
          kind,
          { squad: choice.squad, options: { ...choice.options, map: def.map, mode: 'mata', weather: 'sol' } },
          enemy,
          seed,
        );
        cfg.boss = boss ?? 'gato';
      } else {
        // o inimigo mostrado na tela e o mesmo que entra em campo
        const enemy = enemySquad(new Rng(seed ^ 0x5bf03635));
        const choice = await this.menu.squad(unlocked, {}, saved, {
          title: 'ESCOLHA SEU ESQUADRÃO',
          enemy,
          setup: true,
          cpu: true,
        });
        this.rememberOptions(choice.options);
        cfg = toMatchConfig(kind, choice, enemy, seed);
      }

      // o briefing abre DENTRO do palco, depois da crianca arrumar a tropa (MVP)
      const who = kind === 'hot' ? 'JUIZ' : 'SARGENTO VERDE';
      const brief = list(kind === 'hot' ? 'briefing2' : 'briefing').map((t): [string, string] => [who, t]);
      if (boss) brief.unshift([who, `ATO ${BOSSES[boss].ato}: ${BOSSES[boss].nome.toUpperCase()}! ${BOSSES[boss].dica}`]);
      // modo e tela: o que muda nesta partida, antes do primeiro tiro
      const mapDef = MAPS[cfg.map];
      if (mapDef.gadgets?.length || mapDef.weather) brief.unshift([who, `${mapDef.nome.toUpperCase()}: ${mapDef.desc ?? ''}`]);
      if (cfg.mode === 'resgate') {
        brief.unshift([who, 'RESGATE! Um soldado está preso numa cela no meio do mapa: siga a setinha. Chegue nela primeiro para soltá-lo e ele entra no seu time!']);
      } else if (cfg.mode !== 'mata') {
        brief.unshift([who, `${t(`modos.${cfg.mode}`).toUpperCase()}: ${t(`modos.${cfg.mode}Desc`)}`]);
      }
      this.menu.hide();

      const result = await this.playMatch(cfg, brief);
      if (result === 'quit') {
        this.destroyGame();
        continue;
      }

      const campaign = kind === 'campanha';
      if (campaign) this.applyProgress(result, boss ? BOSSES[boss].ato : 1);
      const won = boss && result === 'win' ? [bossKey(boss)] : [];
      await this.showResult(kind, result, campaign, this.stickerPack(kind, result, seed, won));
      this.destroyGame();
    }
  }

  /** Cria o jogo Phaser e resolve quando a partida termina. */
  private playMatch(
    cfg: Parameters<typeof createWorld>[0],
    brief: [string, string][] | null,
    online: { link: NetLink; team: TeamId } | null = null,
  ): Promise<'win' | 'lose' | 'draw' | 'quit'> {
    this.mapId = cfg.map;
    return new Promise((resolve) => {
      this.abortMatch = (): void => {
        this.abortMatch = null;
        resolve('quit');
      };
      const world = createWorld(cfg);

      // campanha: a patente de cada funcao da +HP, dano e o prefixo no nome (MVP)
      if (cfg.kind === 'campanha') {
        for (const u of world.units) {
          if (u.team !== 0) continue;
          const r = rankFor(this.saveData.xp[u.role] ?? 0);
          u.max += r.hp;
          u.hp = u.max;
          u.dmgMul = r.dmg;
          u.name = `${r.prefixo} ${u.name.split(' ').pop() ?? u.name}`;
        }
      }
      world.cosmetic = true;
      let getInput: (() => FrameInput | null) | undefined;
      let afterStep: (() => void) | undefined;
      if (online) {
        // online: sem arrumacao nem briefing, os dois comecam no mesmo quadro
        world.localTeam = online.team;
        startTurn(world);
        const lock = new Lockstep(online.link, online.team, world);
        this.net = { link: online.link, lock, team: online.team };
        getInput = () =>
          lock.tick(this.paused ? emptyInput() : this.controls.frame(), () => this.controls.endFrame());
        afterStep = () => lock.afterStep();
        lock.onResync = () => this.hud.pushBanner('SINCRONIZADO COM O ANFITRIÃO');
        const lost = (): void => {
          if (!this.net) return;
          this.net = null;
          this.hud.pushBanner('O OPONENTE SAIU');
          window.setTimeout(() => {
            if (!this.abortMatch) return;
            this.abortMatch = null;
            resolve('quit');
            void this.menu.notice('CONEXÃO ENCERRADA', 'O outro jogador saiu ou a internet caiu.');
          }, 1200);
        };
        lock.onBye = lost;
        online.link.onClose(lost);
      } else {
        beginMatch(world);
      }
      this.world = world;


      const stage = this.root.querySelector<HTMLElement>('#stage');
      if (!stage) throw new Error('stage nao existe no HTML');
      this.game = createMvpView({
        world,
        stage,
        brief,
        controls: this.controls,
        audio: this.audio,
        onOver: (res) => {
          this.abortMatch = null;
          resolve(res);
        },
        getInput,
        afterStep,

        onHud: (w) => {
          this.hud.update(w);
          // gancho so de leitura, usado pelo smoke test do Playwright
          window.__soldadinhos = {
            turnN: w.turnN,
            phase: w.phase,
            cur: w.cur,
            units: w.units.filter((u) => u.alive).length,
            result: w.result,
          };
        },
        onBanner: (text) => this.hud.pushBanner(text),
      });
      // ?debug na URL expoe o mundo para scripts de captura de tela
      if (new URLSearchParams(location.search).has('debug')) {
        (window as unknown as { __debug: unknown }).__debug = { world, makeUnit, callPlane };
      }
    });
  }

  private rememberOptions(o: SquadChoice['options']): void {
    this.saveData.options.map = o.map;
    this.saveData.options.mode = o.mode;
    this.saveData.options.weather = o.weather;
    this.saveData.options.difficulty = o.difficulty;
    this.saveData.options.vest = o.vest;
    save(this.saveData);
  }

  /** Soldados originais do esquadrao verde (sem recrutas nem veiculos), como no MVP. */
  private squadUnits(): World['units'] {
    const w = this.world;
    if (!w) return [];
    return w.units.filter((u) => u.team === 0 && u.id < 8 && !ROLES[u.role].vehicle && !u.name.startsWith('Recruta'));
  }

  /** XP, patentes e ferimentos depois da partida (so campanha). Especificacao secao 10. */
  private applyProgress(result: 'win' | 'lose' | 'draw', ato = 1): void {
    // consome um turno de descanso de quem estava ferido
    for (const role of Object.keys(this.saveData.injured) as RoleId[]) {
      const left = (this.saveData.injured[role] ?? 0) - 1;
      if (left > 0) this.saveData.injured[role] = left;
      else delete this.saveData.injured[role];
    }
    this.lastGains = [];
    for (const u of this.squadUnits()) {
      const before = rankFor(this.saveData.xp[u.role] ?? 0);
      const gained = xpEarned(u.dealt, u.kills, u.alive, result === 'win');
      this.saveData.xp[u.role] = (this.saveData.xp[u.role] ?? 0) + gained;
      const now = rankFor(this.saveData.xp[u.role] ?? 0);
      if (!u.alive) this.saveData.injured[u.role] = 1;
      this.lastGains.push({
        nome: `${ROLES[u.role].nome}`,
        role: u.role,
        rank: now.id,
        xp: gained,
        promo: now.id !== before.id ? now.id.toUpperCase() : null,
        ferido: !u.alive,
      });
    }
    if (result === 'win') this.saveData.missions[`c${ato}`] = true;
    save(this.saveData);
  }

  /**
   * Pacote de figurinhas do fim da partida: cola no album, grava e devolve o
   * HTML que a tela de resultado mostra (as novas com selo).
   */
  private stickerPack(
    kind: 'cpu' | 'hot' | 'campanha' | 'online',
    result: 'win' | 'lose' | 'draw',
    seed: number,
    extra: readonly string[] = [],
  ): string {
    const keys = [...extra, ...rollPack(new Rng((seed ^ 0x2c1b3c6d) >>> 0), packSize(kind, result))];
    const fresh = addStickers(this.saveData.album, keys);
    save(this.saveData);
    const cards = keys
      .map((k) => `<div class="stk" data-stk="${k}" data-own="1"><span>${nameOf(k)}</span>${fresh.includes(k) ? '<i>NOVA!</i>' : ''}</div>`)
      .join('');
    return `<div class="act"><b>FIGURINHAS GANHAS</b></div><div class="stkgrid stkpack">${cards}</div>`;
  }

  private lastGains: GainRow[] = [];

  /** Tela de resultado: a crianca comemora ou chora, titulo e texto do MVP, XP na campanha. */
  private async showResult(
    kind: MatchKind,
    result: 'win' | 'lose' | 'draw',
    campaign: boolean,
    extra = '',
    myTeam: TeamId | null = null,
  ): Promise<void> {
    const rounds = Math.ceil((this.world?.turnN ?? 1) / 2);
    let win = result === 'win';
    let title: string;
    let text: string;
    let mood: KidMood;
    if (myTeam !== null) {
      // online: 'win' e do verde (time 0)
      win = result !== 'draw' && (result === 'win') === (myTeam === 0);
      title = result === 'draw' ? 'EMPATE!' : win ? 'VITÓRIA!' : 'DERROTA...';
      text = win ? `Você venceu em ${rounds} rodadas!` : 'Seu amigo levou essa. Revanche?';
      mood = result === 'draw' ? 'draw' : win ? 'win' : 'lose';
    } else if (kind === 'hot') {
      title = result === 'draw' ? 'EMPATE!' : `VITÓRIA DO ${win ? 'VERDE' : 'CÁQUI'}!`;
      text = `Fim de batalha em ${rounds} rodadas.`;
      mood = result === 'draw' ? 'draw' : 'win';
    } else {
      title = result === 'draw' ? 'EMPATE!' : win ? 'VITÓRIA!' : 'DERROTA...';
      text = win
        ? `O exército Cáqui caiu em ${rounds} rodadas.`
        : 'A tropa caiu. Reorganize o esquadrão e tente de novo.';
      mood = result === 'draw' ? 'draw' : win ? 'win' : 'lose';
    }
    await this.menu.result(title, text, campaign ? this.lastGains : [], mood, extra);
    this.menu.hide();
  }

  /* ------------------------------------------------------- desafio do dia */

  /** Data local AAAA-MM-DD. */
  private static today(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Mesmo desafio para todo mundo no mesmo dia: tudo vem da data. */
  static dailyConfig(date: string): MatchConfig {
    let seed = 2166136261;
    for (const ch of date) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
    const rng = new Rng(seed);
    const map = rng.pick(SKIRMISH_MAPS);
    const mode = rng.pick<GameMode>(['mata', 'mata', 'vip', 'rei', 'bandeira', 'missao', 'territorio', 'resgate', 'forte']);
    const weather = rng.pick<Weather>(['sol', 'chuva', 'vendaval', 'noite']);
    const mine = enemySquad(rng);
    const enemy = enemySquad(rng);
    return { map, mode, weather, kind: 'cpu', difficulty: 2, squads: [mine, enemy], seed };
  }

  private async runDaily(): Promise<void> {
    const date = App.today();
    const cfg = App.dailyConfig(date);
    const best = this.saveData.daily[date];
    const icons = (rs: readonly RoleId[]): string => rs.map((r) => `${ROLES[r].icon} ${ROLES[r].nome}`).join(' · ');
    const modeName = (m: GameMode): string => t(`modos.${m}`);
    const climas: Record<Weather, string> = { sol: '☀ Sol', chuva: '🌧 Chuva', vendaval: '🌪 Vendaval', noite: '🌙 Noite' };
    const dd = date.slice(8);
    const mm = date.slice(5, 7);
    const rec = best
      ? best.won
        ? `Seu recorde hoje: vitória em <b>${best.rounds}</b> rodadas`
        : 'Hoje você ainda não venceu. Tente de novo!'
      : 'Primeira tentativa de hoje.';
    const go = await this.menu.choose(
      `DESAFIO ${dd}/${mm}`,
      `<b>${MAPS[cfg.map].nome}</b> · ${modeName(cfg.mode)} · ${climas[cfg.weather as Weather]} · CPU difícil<br><br>
       SEU ESQUADRÃO (sorteado): ${icons(cfg.squads[0])}<br>
       INIMIGO: ${icons(cfg.squads[1])}<br><br>${rec}<br>
       <small style="opacity:.75">Vença no menor número de rodadas. Amanhã tem outro.</small>`,
      [
        ['go', 'COMEÇAR'],
        ['back', 'VOLTAR'],
      ] as const,
    );
    if (go !== 'go') return;
    this.menu.hide();
    const brief: [string, string][] = [['SARGENTO VERDE', 'Desafio do dia! Mesmo campo de batalha para todos. Vença rápido.']];
    const result = await this.playMatch(cfg, brief);
    if (result === 'quit') {
      this.destroyGame();
      return;
    }
    const rounds = Math.ceil((this.world?.turnN ?? 1) / 2);
    const hp = (this.world?.units ?? []).filter((u) => u.team === 0 && u.alive).reduce((a, u) => a + u.hp, 0);
    const won = result === 'win';
    const better =
      !best || (won && !best.won) || (won && best.won && (rounds < best.rounds || (rounds === best.rounds && hp > best.hp)));
    if (better) {
      this.saveData.daily[date] = { won, rounds, hp };
      // guarda so os ultimos 30 dias
      const keys = Object.keys(this.saveData.daily).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete this.saveData.daily[k];
      save(this.saveData);
    }
    const extra = won
      ? `<div class="sub">${better ? '🏅 NOVO RECORDE DO DIA!' : `Recorde de hoje: ${best?.rounds ?? rounds} rodadas.`}</div>`
      : '';
    await this.showResult('cpu', result, false, extra + this.stickerPack('cpu', result, cfg.seed + rounds));
    this.destroyGame();
  }

  /* ---------------------------------------------------------------- online */

  private async runOnline(): Promise<void> {
    const how = await this.menu.choose(
      'ONLINE',
      'Jogue contra um amigo pela internet. Um cria a sala e manda o código; o outro entra.',
      [
        ['host', 'CRIAR SALA', 'Você joga com o VERDE e escolhe o campo'],
        ['join', 'ENTRAR NA SALA', 'Você joga com o CÁQUI'],
        ['back', 'VOLTAR'],
      ] as const,
    );
    if (how === 'back') return;
    const unlocked = unlockedRoles(this.saveData.missions, 'hot');
    const saved = {
      map: this.saveData.options.map,
      mode: this.saveData.options.mode,
      weather: this.saveData.options.weather,
      difficulty: this.saveData.options.difficulty,
      vest: this.saveData.options.vest,
    };

    if (how === 'host') {
      const choice = await this.menu.squad(unlocked, {}, saved, {
        title: 'VERDE: ESCOLHA 4',
        enemy: null,
        setup: true,
        cpu: false,
      });
      this.rememberOptions(choice.options);
      let room: Awaited<ReturnType<typeof hostRoom>>;
      try {
        this.menu.waiting('CRIANDO SALA', 'Conectando ao servidor...');
        room = await hostRoom();
      } catch (e) {
        await this.menu.notice('SEM CONEXÃO', `Não deu para criar a sala (${(e as Error).message}). Confira a internet.`);
        return;
      }
      const wait = this.menu.waiting(
        'SALA CRIADA',
        `Mande este código para o seu amigo:<br><b style="font-size:26px;letter-spacing:6px;color:#d23a2c">${room.code}</b><br>Ele toca em ONLINE → ENTRAR NA SALA.`,
      );
      const link = await Promise.race([room.guest, wait.cancelled.then(() => null)]);
      if (!link) {
        room.cancel();
        return;
      }
      const hello = await this.waitMsg<{ t: 'hello'; squad: RoleId[] }>(
        link,
        'hello',
        'O amigo entrou! Esperando ele escolher o esquadrão...',
      );
      if (!hello) {
        link.close();
        return;
      }
      const cfg = toMatchConfig('hot', choice, hello.squad, Date.now() & 0xffffffff);
      link.send({ t: 'start', cfg });
      await this.playOnline(cfg, link, 0);
      return;
    }

    // convidado
    const code = await this.menu.askCode();
    if (!code) return;
    let link: NetLink;
    try {
      this.menu.waiting('ENTRANDO', `Procurando a sala <b>${code}</b>...`);
      link = await joinRoom(code);
    } catch (e) {
      await this.menu.notice('NÃO ENTROU', `Não achei a sala ${code} (${(e as Error).message}).`);
      return;
    }
    let lostEarly = false;
    link.onClose(() => (lostEarly = true));
    const choice = await this.menu.squad(unlocked, {}, saved, {
      title: 'CÁQUI: ESCOLHA 4',
      enemy: null,
      setup: false,
      cpu: false,
    });
    if (lostEarly) {
      await this.menu.notice('CONEXÃO ENCERRADA', 'O anfitrião saiu.');
      return;
    }
    link.send({ t: 'hello', squad: choice.squad });
    const start = await this.waitMsg<{ t: 'start'; cfg: MatchConfig }>(link, 'start', 'Esperando o anfitrião começar...');
    if (!start) {
      link.close();
      return;
    }
    await this.playOnline(start.cfg, link, 1);
  }

  /** Espera uma mensagem de um tipo, com tela de espera cancelavel. */
  private waitMsg<T extends { t: string }>(link: NetLink, type: string, text: string): Promise<T | null> {
    const wait = this.menu.waiting('ONLINE', text);
    return new Promise((resolve) => {
      let done = false;
      link.onMessage((m) => {
        if (done || (m as { t?: string }).t !== type) return;
        done = true;
        resolve(m as T);
      });
      link.onClose(() => {
        if (done) return;
        done = true;
        resolve(null);
        void this.menu.notice('CONEXÃO ENCERRADA', 'O outro jogador saiu.');
      });
      void wait.cancelled.then(() => {
        if (done) return;
        done = true;
        resolve(null);
      });
    });
  }

  private async playOnline(cfg: MatchConfig, link: NetLink, team: TeamId): Promise<void> {
    this.menu.hide();
    const result = await this.playMatch(cfg, null, { link, team });
    if (result === 'quit') {
      this.destroyGame();
      return;
    }
    await this.showResult('hot', result, false, '', team);
    this.destroyGame();
  }

}

const root = document.getElementById('app');
if (!root) throw new Error('#app nao existe no HTML');
void new App(root).run();
