/**
 * Orquestrador do core: um passo fixo de 60 Hz sobre o World.
 * Especificacao secao 4 (ordem de atualizacao por quadro).
 *
 * Nada aqui conhece Phaser, DOM ou audio. A saida do passo e o World mutado
 * mais a fila `world.events`, que render e audio consomem.
 */

import {
  AIM_STEP,
  CHARGE_FRAMES,
  CHARGE_MIN,
  FIRE_MAX_FRAMES,
  FUEL_JUMP,
  FUEL_PER_STEP,
  FUEL_PER_VEHICLE_STEP,
  G,
  GALE_JOLT_AMOUNT,
  GALE_JOLT_INTERVAL,
  GUST_MAX,
  GUST_SPAWN_CHANCE_PER_WIND,
  JUMP_VX,
  JUMP_VY,
  OVERWATCH_CONE,
  OVERWATCH_RANGE,
  OVERWATCH_SHOTS,
  OVERWATCH_SHOTS_TRENCH,
  PLANE_SPEED,
  RETREAT_FRAMES,
  SETTLE_FRAMES,
  GUST_ROLL_PERIOD,
  SHAKEN_JITTER,
  WIND_MAX_GALE,
  WIND_VIS_LERP,
  WORLD_H,
  WORLD_W,
} from '../data/constants';
import { AI_WEIGHTS } from '../data/difficulty';
import { BOOMS } from '../data/booms';
import { DOCTRINE_VALUES } from '../data/doctrines';
import { BLUEPRINTS, BULLETS, aimLimits, FLAMER, MEDKIT, ROLES, ROLE_ORDER } from '../data/roles';
import { PROPS, STRUCTURES } from '../data/maps';
import { AIR, GRASS, SAND, SCORCH, STEEL, WOOD } from '../data/materials';
import { onLadder } from './physics';
import { Rng, clamp } from './rng';
import { JETPACK, JETPACK_CALL, SHOVEL, SHOVEL_CALL } from '../data/items';
import { MUD_WALK } from '../data/gadgets';
import { muddy, slipAfterStep, stepGadgets, stepSlide, stuck } from './gadgets';
import {
  carve,
  crumble,
  groundAt,
  markDirty,
  matAt,
  solid,
  stepCrumbs,
  surfaceAt,
  waterY,
} from './terrain';
import {
  aimDir,
  bodyHits,
  makeMissile,
  makeProj,
  vehicleProj,
  muzzle,
  onGround,
  raycast,
  settled,
  stepProj,
  stepUnit,
  subCanGo,
  walkStep,
  walkFx,
  wetAt,
} from './physics';
import {
  aaCovering,
  bossHurt,
  drown,
  emit,
  explode,
  fireBullet,
  hasDoctrine,
  heal,
  hideHurt,
  hurt,
  ignite,
  killUnit,
  propHurt,
  teamDoctrines,
} from './combat';
import { boomFx, focus, part, pickFx, rand, shake, tracerFx } from './fx';
import {
  CHOOSE_REINFORCE_ROUND,
  activeUnit,
  callPlane,
  dropReinforcement,
  endShot,
  endTurn,
  isCpu,
  nextUnit,
  reinforceRole,
  roundOf,
  startTurn,
} from './turns';

/** Quadros entre o chamado do radio e o bombardeiro passar sobre o alvo. */
const BOMBER_DELAY = 60;
import { Planner, RUN_UP, launcherSpot, subSpot, waterAhead } from './ai';
import { makeUnit } from './levels';
import { stepBossIdle, stepBossTurn } from './boss';
import { inBoss } from './bossBody';
import { spawnVest, stepVest } from './vest';
import { JET_AI_MIN, JET_CALL, addJetPart, jetBlast, jetBusy, jetReady, jetTarget, launchJet, stepJet, tieRope } from './carrier';
import type { Crate, FrameInput, Unit, World } from './types';

/** Projetos do engenheiro (ficam em data/roles; reexportados aqui). */
export { BLUEPRINTS, BLUEPRINT_NAMES } from '../data/roles';

/** Avanca o mundo um quadro de 1/60 s. */
export function step(w: World, input: FrameInput): void {
  w.frame++;

  // vento visual persegue o real
  w.windVis += (w.wind - w.windVis) * WIND_VIS_LERP;
  if (w.slow > 0) w.slow--;
  if (w.effT > 0) w.effT--;
  stepCrumbs(w);

  if (w.phase === 'over') return;

  stepWind(w);
  stepPlanes(w);
  stepJet(w);
  stepCrates(w);
  stepVest(w);
  stepBalls(w);
  stepFlight(w, input);
  stepGadgets(w);
  stepUnits(w);
  stepDig(w);
  stepTanks(w);
  stepFall(w);
  stepBossIdle(w);
  stepStructures(w);
  stepHide(w);
  stepProps(w);
  stepFlames(w);
  stepFires(w);
  stepDelayed(w);
  stepProjectiles(w);
  stepBurst(w);
  stepFlame(w);
  stepReact(w);

  applyCommands(w, input);

  switch (w.phase) {
    case 'setup':
      stepSetup(w, input);
      break;
    case 'brief':
      // setTimeout(done, 350) do MVP; o app mostra o briefing e chama startTurn
      if (w.briefT > 0 && --w.briefT === 0) {
        emit(w, { kind: 'brief' });
        if (!w.cosmetic) startTurn(w);
      }
      break;
    case 'intro':
      if (--w.introT <= 0) w.phase = 'aim';
      break;
    case 'aim':
      stepAim(w, input);
      break;
    case 'fire':
      stepFire(w, input);
      break;
    case 'boss':
      if (stepBossTurn(w)) endTurn(w);
      break;
    default:
      break;
  }

  checkFlag(w);
  checkOverwatch(w);
}

/** Bandeira: pegar a bandeira inimiga vence na hora (MVP). */
function checkFlag(w: World): void {
  if ((w.mode !== 'bandeira' && w.mode !== 'forte') || (w.phase !== 'aim' && w.phase !== 'fire')) return;
  for (const u of w.units) {
    if (!u.alive || u.hidden || ROLES[u.role].vehicle) continue;
    const f = w.flags.find((fl) => fl.team !== u.team);
    if (f && Math.abs(u.x - f.x) < 8 && Math.abs(u.y - surfaceAt(w.terrain, f.x)) < 14) {
      const res = u.team === 0 ? 'win' : 'lose';
      w.result = res;
      w.phase = 'over';
      emit(w, { kind: 'banner', text: 'BANDEIRA CAPTURADA!' });
      emit(w, { kind: 'over', result: res });
      return;
    }
  }
}

/* ------------------------------------------------------------------ unidades */

function stepUnits(w: World): void {
  // a fisica le o "andou no quadro anterior" (balanco da antena) antes de zerar
  for (const u of w.units) {
    stepUnit(
      w,
      u,
      (unit, dmg) => hurt(w, unit, dmg, { kind: 'fall', role: 'queda' }),
      (unit) => drown(w, unit),
      (unit) => {
        emit(w, { kind: 'banner', text: 'PARAQUEDAS ABERTO!' });
        emit(w, { kind: 'sfx', name: 'whoosh' });
        void unit;
      },
    );
    u.moving = false;
    // sabonete e oleo: continua deslizando depois do passo
    stepSlide(w, u);
  }
}

/* ------------------------------------------------------- queda da mesa */

/** Na mesa: quem passa da linha de queda caiu no chao da cozinha. */
function stepFall(w: World): void {
  const lim = w.fallY;
  if (lim === undefined) return;
  for (const u of w.units) {
    if (!u.alive || u.y <= lim) continue;
    if (u.inTank >= 0) continue;
    emit(w, { kind: 'banner', text: 'CAIU DA MESA!' });
    killUnit(w, u, { role: 'queda', kind: 'fall' });
  }
  for (const t of w.tanks) {
    if (t.alive && t.y > lim) {
      t.alive = false;
      t.hp = 0;
      emit(w, { kind: 'banner', text: 'O TANQUE CAIU DA MESA!' });
      for (const u of w.units) {
        if (u.alive && u.inTank >= 0 && w.tanks[u.inTank] === t) killUnit(w, u, { role: 'queda', kind: 'fall' });
      }
    }
  }
  for (const c of w.crates) if (c.alive && c.y > lim) c.alive = false;
  const v = w.vest;
  if (v && v.holder < 0 && v.y > lim) {
    // o colete volta de paraquedas no meio da mesa
    v.x = WORLD_W / 2;
    v.y = -20;
    v.vy = 0;
    v.para = true;
  }
}

/* -------------------------------------------------------------------- tanque */

function stepTanks(w: World): void {
  for (let i = 0; i < w.tanks.length; i++) {
    const t = w.tanks[i];
    if (!t) continue;
    t.recoil = Math.max(0, t.recoil - 0.3);
    t.ant += (-t.ant * 0.15 - (t.moving ? t.facing * 0.2 : 0) - t.recoil * 0.3) * 0.5;
    t.moving = false;
    if (!t.alive) continue;

    if (t.state === 'buried') {
      // a cada 15 quadros conta a cobertura; descoberto, sobe para a superficie
      if (w.frame % 15 === 0 && t.kind === 'sub') {
        // submarino: aparece quando as explosoes limpam a terra do proprio casco
        let n = 0;
        for (let x = t.x - 12; x <= t.x + 12; x += 2) {
          for (let y = t.y - 12; y <= t.y - 2; y += 2) if (solid(w.terrain, x, y)) n++;
        }
        if (n <= 16) {
          t.state = 'ok';
          t.vy = 0;
          t.grounded = false;
          emit(w, { kind: 'banner', text: 'SUBMARINO DESENTERRADO! ENTRE NELE' });
          emit(w, { kind: 'sfx', name: 'alarm' });
          focus(w, t.x, t.y - 10, 80);
          for (let k = 0; k < 18; k++) part(w, t.x + rand(-12, 12), t.y - 8, rand(-1, 1), rand(-2, -0.5), [170, 140, 100], 30, G, 1, 1);
          markDirty(w, t.x - 16, t.y - 20, t.x + 16, t.y + 2);
        }
      } else if (w.frame % 15 === 0) {
        let n = 0;
        for (let x = t.x - 11; x <= t.x + 11; x += 2) {
          for (let y = t.y - 26; y <= t.y - 15; y += 2) if (solid(w.terrain, x, y)) n++;
        }
        if (n <= 10) {
          t.state = 'ok';
          const rim = Math.max(surfaceAt(w.terrain, t.x - 16), surfaceAt(w.terrain, t.x + 16));
          t.y = rim - 1;
          t.vy = -1;
          t.grounded = false;
          emit(w, { kind: 'banner', text: 'TANQUE DESENTERRADO! ENTRE NELE' });
          emit(w, { kind: 'sfx', name: 'alarm' });
          for (let k = 0; k < 14; k++) part(w, t.x + rand(-10, 10), t.y - 8, rand(-1, 1), rand(-2, -0.5), [170, 140, 100], 30, G, 1, 1);
          markDirty(w, t.x - 14, t.y - 28, t.x + 14, t.y + 2);
        }
      }
      continue;
    }
    if (t.state === 'broken') {
      if (w.frame % 9 === 0) part(w, t.x + rand(-6, 6), t.y - 12, w.windVis * 0.15, -0.4, [70, 70, 70], rand(40, 70), -0.004, 2, 3);
      if (w.frame % 40 === 0) {
        for (let k = 0; k < 3; k++) part(w, t.x + 4, t.y - 10, rand(-1, 1), rand(-1.5, -0.5), [255, 230, 90], 10, G, 1, 2);
      }
    }
    if (t.kind === 'sub' && t.y >= waterY(w, t.x)) {
      // submarino e de agua: boia na superficie (e sobe junto se a agua subir)
      const wy = waterY(w, t.x);
      if (!t.afloat) {
        t.afloat = true;
        emit(w, { kind: 'banner', text: 'SUBMARINO NA ÁGUA! ◀▶ NAVEGA' });
        emit(w, { kind: 'sfx', name: 'splash' });
        for (let k = 0; k < 16; k++) part(w, t.x + rand(-12, 12), wy, rand(-1.2, 1.2), rand(-2.5, -0.8), [150, 200, 255], 36, G, 1);
      }
      t.y = wy + SUB_FLOAT;
      t.vy = 0;
      t.vx = 0;
      t.grounded = true;
      continue;
    }
    if (t.kind === 'sub') t.afloat = false;
    if (t.y > waterY(w, t.x) + 2) {
      const driver = t.driver >= 0 ? w.units[t.driver] : undefined;
      t.alive = false;
      emit(w, { kind: 'banner', text: t.kind === 'sub' ? 'O SUBMARINO AFUNDOU NA POÇA!' : 'O TANQUE AFUNDOU!' });
      emit(w, { kind: 'sfx', name: 'splash' });
      const wy = waterY(w, t.x);
      for (let k = 0; k < 20; k++) part(w, t.x, wy, rand(-1.5, 1.5), rand(-3, -1), [150, 200, 255], 40, G, 1);
      if (driver) {
        driver.inTank = -1;
        t.driver = -1;
        drown(w, driver);
      }
      continue;
    }

    const g = tankRests(w, t.x, t.y);
    if (g && t.vy >= 0) {
      t.grounded = true;
      t.vy = 0;
      t.vx *= 0.6;
      if (Math.abs(t.vx) < 0.05) t.vx = 0;
    } else {
      t.grounded = false;
      t.vy = Math.min(t.vy + G, 6);
    }
    if (t.vx !== 0) {
      const nx = t.x + t.vx;
      if (!tankBodyHits(w, nx, t.y)) t.x = nx;
      else t.vx = 0;
    }
    if (!t.grounded) {
      const steps = Math.max(1, Math.ceil(Math.abs(t.vy)));
      for (let k = 0; k < steps; k++) {
        const ny = t.y + t.vy / steps;
        if (t.vy > 0 && tankRests(w, t.x, ny)) {
          t.y = Math.floor(ny);
          let kk = 0;
          while (tankBodyHits(w, t.x, t.y) && kk++ < 6) t.y--;
          if (t.vy > 3) shake(w, 2);
          t.vy = 0;
          t.grounded = true;
          break;
        }
        t.y = ny;
      }
    }
  }
}

/** Quanto o casco do submarino afunda na agua ao boiar. */
const SUB_FLOAT = 3;

/** Navega o submarino um passo na agua; true se andou (nao entra em terra). */
function subSail(w: World, t: World['tanks'][number], dir: 1 | -1): boolean {
  const nx = t.x + dir * 0.6;
  const bow = nx + dir * 13;
  if (bow < 4 || bow > WORLD_W - 4) return false;
  // a proa precisa de agua por cima do chao (vale a enchente rasa) e nada solido na altura do casco
  if (surfaceAt(w.terrain, bow) <= waterY(w, bow)) return false;
  if (tankBodyHits(w, nx, waterY(w, nx) + SUB_FLOAT - 2)) return false;
  t.x = nx;
  t.moving = true;
  if (w.frame % 6 === 0) part(w, t.x - dir * 14, waterY(w, t.x), -dir * 0.4, -0.5, [200, 230, 255], 20, G, 1);
  return true;
}

function tankBodyHits(w: World, x: number, y: number): boolean {
  for (const ox of [-11, -5, 0, 5, 11]) {
    for (const oy of [-13, -7, -1]) if (solid(w.terrain, x + ox, y + oy)) return true;
  }
  return false;
}

/**
 * O tanque esta apoiado: no chao embaixo dele ou, numa cratera estreita, pelo
 * casco encostado nas paredes (antes ficava subindo e caindo 1 px para sempre
 * e a vez so passava no limite de 25 s).
 */
function tankRests(w: World, x: number, y: number): boolean {
  return tankGround(w, x, y) || tankBodyHits(w, x, Math.floor(y) + 1);
}

function tankGround(w: World, x: number, y: number): boolean {
  const iy = Math.floor(y);
  return solid(w.terrain, x - 9, iy + 1) || solid(w.terrain, x, iy + 1) || solid(w.terrain, x + 9, iy + 1);
}

/* ---------------------------------------------------------------- estruturas */

function stepStructures(w: World): void {
  for (let i = 0; i < w.structs.length; i++) {
    const s = w.structs[i];
    if (!s) continue;
    s.recoil = Math.max(0, s.recoil - 0.4);
    if (!s.alive) {
      if (w.frame % 9 === 0 && s.y < w.water) {
        part(w, s.x + rand(-3, 3), s.y - 4, rand(-0.1, 0.1) + w.windVis * 0.15, rand(-0.6, -0.3), [60, 60, 60], rand(60, 100), -0.004, 3, 3);
      }
      if (w.frame % 5 === 0 && s.y < w.water) {
        part(w, s.x + rand(-3, 3), s.y - 3, rand(-0.2, 0.2), rand(-0.6, -0.2), [255, rand(120, 200), 40], rand(8, 16), -0.01, 1, 2);
      }
      continue;
    }
    if (!onGround(w, s.x, s.y)) s.y += 1;
    if (s.y > waterY(w, s.x)) {
      s.alive = false;
      emit(w, { kind: 'banner', text: 'ANTIAÉREA AFUNDOU!' });
      continue;
    }
    // parada, o canhao varre o ceu devagar; travada num missil, segue o alvo
    if (!w.projs.some((p) => p.lock === i)) {
      const base = s.team ? -Math.PI / 2 - 0.6 : -Math.PI / 2 + 0.6;
      s.ang += (base + Math.sin(w.frame / 70 + s.team * 2) * 0.45 - s.ang) * 0.04;
    }
    if (s.hp < 25 && w.frame % 7 === 0) {
      part(w, s.x + rand(-3, 3), s.y - 10, w.windVis * 0.15, rand(-0.5, -0.2), [70, 70, 70], rand(40, 70), -0.004, 2, 3);
    }
  }
}

/** Rajada da antiaerea contra o missil em (tx, ty). */
function aaFire(w: World, aa: World['structs'][number], tx: number, ty: number): void {
  aa.ang = Math.atan2(ty - (aa.y - 9), tx - aa.x);
  aa.recoil = 2;
  aa.alt = !aa.alt;
  emit(w, { kind: 'sfx', name: 'flak' });
  const px = -Math.sin(aa.ang) * (aa.alt ? 1 : -1);
  const py = Math.cos(aa.ang) * (aa.alt ? 1 : -1);
  const bx = aa.x + Math.cos(aa.ang) * 10 + px;
  const by = aa.y - 9 + Math.sin(aa.ang) * 10 + py;
  tracerFx(w, bx, by, tx + rand(-4, 4), ty + rand(-4, 4), 4, '#ffe060');
  part(w, bx, by, 0, 0, [255, 250, 170], 3, 0, 2, 2);
  part(w, aa.x, aa.y - 8, -Math.cos(aa.ang) * rand(0.3, 0.8) + rand(-0.5, 0.5), rand(-1.6, -0.8), [220, 190, 80], 30, G, 1, 1);
  part(w, tx + rand(-12, 12), ty + rand(-10, 10), rand(-0.1, 0.1), rand(-0.1, 0), [60, 60, 64], rand(40, 70), -0.003, 3, 3);
}

/* ------------------------------------------------------------------ lata     */

function stepHide(w: World): void {
  const h = w.hide;
  if (!h || !h.alive) return;
  if (
    !solid(w.terrain, h.x, h.y + 1) &&
    !solid(w.terrain, h.x - 4, h.y + 1) &&
    !solid(w.terrain, h.x + 4, h.y + 1)
  ) {
    h.y += 1;
  }
}

/* ---------------------------------------------------------------- objetos    */

function stepProps(w: World): void {
  for (let i = 0; i < w.props.length; i++) {
    const q = w.props[i];
    if (!q || !q.alive) continue;
    const supported =
      solid(w.terrain, q.x - q.w / 2 + 1, q.y + 1) ||
      solid(w.terrain, q.x, q.y + 1) ||
      solid(w.terrain, q.x + q.w / 2 - 1, q.y + 1);
    if (supported && q.vy >= 0) {
      if (q.vy > 2) {
        // esmaga quem estiver embaixo
        for (const u of w.units) {
          if (!u.alive || u.hidden || u.inTank >= 0) continue;
          if (Math.abs(u.x - q.x) < q.w / 2 + 2 && Math.abs(u.y - q.y) < 10) {
            hurt(w, u, PROPS[q.type].crush, { kind: 'crush', role: 'esmagado' });
            emit(w, { kind: 'banner', text: 'ESMAGADO!' });
          }
        }
        emit(w, { kind: 'sfx', name: 'thud' });
      }
      q.vy = 0;
      q.vx *= 0.6;
      if (Math.abs(q.vx) < 0.08) q.vx = 0;
    } else {
      q.vy = Math.min(q.vy + G, 6);
    }
    q.x += q.vx;
    q.y += q.vy;
    if (q.y > waterY(w, q.x) + 2) {
      q.alive = false;
      emit(w, { kind: 'splash', x: q.x, y: waterY(w, q.x) });
    }
    void i;
  }
}

/* ------------------------------------------------------------------- fogo    */

function stepFires(w: World): void {
  const rng = new Rng(w.rngState.seed);
  const rain = w.weather === 'chuva';
  for (let i = w.fires.length - 1; i >= 0; i--) {
    const f = w.fires[i];
    if (!f) continue;
    // chuva e irrigador apagam mais rapido (MVP)
    f.life -= rain || wetAt(w, f.x) ? 5 : 1;

    // espalha para o capim ou madeira vizinha, puxado pelo vento
    if ((w.frame + i * 7) % 28 === 0 && rng.chance(0.55)) {
      const dir = rng.chance(0.5) ? -1 : 1;
      const nx = Math.round(f.x + dir * rng.range(3, 5) + w.windVis * 2);
      const ny = surfaceAt(w.terrain, nx);
      const m = matAt(w.terrain, nx, ny);
      if ((m === GRASS || m === WOOD) && Math.abs(ny - f.y) < 8) ignite(w, nx, ny, f.team, rng);
    }

    // queima quem esta em cima
    if ((w.frame + i) % 18 === 0) {
      for (const u of w.units) {
        if (!u.alive || u.hidden || u.inTank >= 0) continue;
        if (Math.abs(u.x - f.x) < 5 && Math.abs(u.y - f.y) < 6) {
          hurt(w, u, 2, { team: f.team === -1 ? undefined : f.team, kind: 'fire', role: 'flamer' });
        }
      }
    }

    if (f.life <= 0) {
      // capim vira chamuscado; madeira quase sempre some
      for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -1; dy <= 3; dy++) {
          const x = Math.floor(f.x + dx);
          const y = Math.floor(f.y + dy);
          const m = matAt(w.terrain, x, y);
          if (m === GRASS) w.terrain[y * WORLD_W + x] = SCORCH;
          else if (m === WOOD && rng.chance(0.8)) w.terrain[y * WORLD_W + x] = AIR;
        }
      }
      markDirty(w, f.x - 3, f.y - 2, f.x + 3, f.y + 4);
      w.fires.splice(i, 1);
    }
  }
  w.rngState = rng.save();
}

/* ------------------------------------------------------ caixas e bola       */

/** Caixas de paraquedas: descida com vento, pouso, agua e coleta (MVP updateCrates). */
function stepCrates(w: World): void {
  for (const c of w.crates) {
    if (!c.alive) continue;
    if (c.para) {
      c.vy = Math.min(c.vy + 0.03, 0.45);
      c.vx += (w.windVis * 0.6 - c.vx) * 0.05;
      c.x = clamp(c.x + c.vx, 4, WORLD_W - 4);
      c.y += c.vy;
      if (solid(w.terrain, c.x, c.y + 1)) {
        c.para = false;
        c.vy = 0;
        emit(w, { kind: 'sfx', name: 'thud' });
      }
    } else if (!solid(w.terrain, c.x, c.y + 1)) {
      c.vy = Math.min(c.vy + G, 5);
      c.y += c.vy;
    } else c.vy = 0;

    if (c.y > waterY(w, c.x)) {
      c.alive = false;
      emit(w, { kind: 'sfx', name: 'splash' });
      continue;
    }
    for (const u of w.units) {
      if (!u.alive || u.hidden || u.para) continue;
      if (c.team !== undefined && u.team !== c.team) continue;
      if (Math.abs(u.x - c.x) < 8 && Math.abs(u.y - c.y) < 12) {
        openCrate(w, c, u);
        break;
      }
    }
  }
  w.crates = w.crates.filter((c) => c.alive);
}

function openCrate(w: World, c: Crate, u: Unit): void {
  c.alive = false;
  if (c.type === 'trap') {
    emit(w, { kind: 'banner', text: 'ERA UMA ARMADILHA!' });
    explode(w, c.x, c.y - 3, 'trap', {});
    return;
  }
  emit(w, { kind: 'sfx', name: 'pick' });
  const inv = w.teams[u.team].inv;
  if (c.type === 'med') {
    const n = hasDoctrine(w, u.team, 'semcura') ? 15 : 30;
    heal(w, u, n);
    emit(w, { kind: 'banner', text: `CURATIVO! +${n}` });
  } else if (c.type === 'rope') {
    tieRope(w);
  } else if (c.type === 'jetpart') {
    addJetPart(w, u.team);
  } else if (c.type === 'jetpack') {
    inv.jetpack++;
    emit(w, { kind: 'banner', text: '🎒 MOCHILA A JATO! ABRA A MOCHILA (L) PARA VOAR' });
  } else if (c.type === 'shovel') {
    inv.shovel += SHOVEL.charges;
    emit(w, { kind: 'banner', text: `⛏ PÁ! +${SHOVEL.charges} CAVADAS (L)` });
  } else if (c.type === 'parts') {
    inv.parts++;
    emit(w, { kind: 'banner', text: 'PEÇAS DE MONTAR! 🔧 +1' });
  } else if (c.type === 'gold') {
    u.gold = true;
    emit(w, { kind: 'banner', text: 'MUNIÇÃO DOURADA! (x1,5)' });
  } else if (c.type === 'radio' && !isCpu(w, u.team) && roundOf(w) >= CHOOSE_REINFORCE_ROUND) {
    // da rodada 4 em diante o jogador escolhe quem vem (menu L)
    inv.para++;
    emit(w, { kind: 'sfx', name: 'radio' });
    emit(w, { kind: 'banner', text: '📻 RÁDIO! APERTE L E ESCOLHA O REFORÇO' });
  } else if (c.type === 'radio') {
    // radio achado: chama um paraquedista perto de quem pegou
    const rng = new Rng(w.rngState.seed);
    const role = reinforceRole(w, u.team, rng);
    w.rngState = rng.save();
    const x = clamp(u.x + (u.x < WORLD_W / 2 ? 24 : -24), 20, WORLD_W - 20);
    callPlane(w, [{ kind: 'trooper', x, team: u.team, role, done: false }], x < WORLD_W / 2 ? 1 : -1);
    emit(w, { kind: 'sfx', name: 'radio' });
    emit(w, { kind: 'banner', text: `📻 RÁDIO! PARAQUEDISTA ${ROLES[role].nome.toUpperCase()} A CAMINHO!` });
  } else if (c.type === 'para') {
    inv.para++;
    emit(w, { kind: 'banner', text: 'REFORÇO DISPONÍVEL! (L)' });
  } else {
    const r = w.units.find((v) => v.alive && v.team === u.team && v.role === 'radio');
    if (r) {
      r.ammo++;
      emit(w, { kind: 'banner', text: '+1 MÍSSIL P/ O RÁDIO!' });
    } else {
      inv.para++;
      emit(w, { kind: 'banner', text: 'REFORÇO DISPONÍVEL! (L)' });
    }
  }
}

/** Bola de futebol: rola pela superficie, empurra e fere 10 (MVP updateBalls). */
function stepBalls(w: World): void {
  for (let i = w.balls.length - 1; i >= 0; i--) {
    const b = w.balls[i];
    if (!b) continue;
    b.x += b.vx;
    b.rot += b.vx * 0.25;
    b.life--;
    const ty = surfaceAt(w.terrain, clamp(b.x, 0, WORLD_W - 1)) - 5;
    if (ty < b.y - 10) {
      b.vx *= -0.8;
      b.x += b.vx * 2;
      emit(w, { kind: 'sfx', name: 'boing' });
    } else b.y += (ty - b.y) * 0.5;

    for (const u of w.units) {
      if (!u.alive || u.hidden || u.inTank >= 0 || b.hit.includes(u.id)) continue;
      if (Math.abs(u.x - b.x) < 7 && b.y > u.y - 18 && b.y < u.y + 3) {
        b.hit.push(u.id);
        u.vx += Math.sign(b.vx) * 2.6;
        u.vy = -2.2;
        u.grounded = false;
        hurt(w, u, 10, {});
        emit(w, { kind: 'sfx', name: 'boing' });
      }
    }
    w.tanks.forEach((t, k) => {
      if (!t.alive || b.hitTanks.includes(k)) return;
      if (Math.abs(t.x - b.x) < 10 && Math.abs(t.y - b.y) < 10) {
        b.hitTanks.push(k);
        b.vx *= -0.8;
        emit(w, { kind: 'sfx', name: 'boing' });
      }
    });
    if (b.x < -20 || b.x > WORLD_W + 20 || b.life <= 0 || b.y > w.water) w.balls.splice(i, 1);
  }
}

/** Explosoes atrasadas: armadilha atingida, barril de tinta. */
function stepDelayed(w: World): void {
  for (let i = w.delayed.length - 1; i >= 0; i--) {
    const d = w.delayed[i];
    if (!d || --d.t > 0) continue;
    w.delayed.splice(i, 1);
    explode(w, d.x, d.y, d.boom, { kind: 'boom' });
    if (d.paint) emit(w, { kind: 'paint', x: d.x, y: d.y });
    if (d.banner) emit(w, { kind: 'banner', text: d.banner });
  }
}

/* -------------------------------------------------------------- projeteis    */

function stepProjectiles(w: World): void {
  for (let i = w.projs.length - 1; i >= 0; i--) {
    const p = w.projs[i];
    if (!p) continue;

    // o missil do radio chega 400 ms depois do chamado
    if (p.delay !== undefined && p.delay > 0) {
      if (--p.delay === 0) emit(w, { kind: 'sfx', name: 'whistle' });
      continue;
    }

    // antiaerea: trava quando o missil entra no alcance, atira 20 quadros e o explode no ar
    if (p.type === 'missile') {
      const aaIndex = p.lock ?? aaCovering(w, p.x, p.team);
      const aa = aaIndex >= 0 ? w.structs[aaIndex] : undefined;
      if (aa && aa.alive && p.y > aa.y - 175) {
        if (p.lock === undefined) {
          p.lock = aaIndex;
          p.lockT = 0;
          emit(w, { kind: 'banner', text: 'ANTIAÉREA TRAVOU O ALVO!' });
        }
        p.lockT = (p.lockT ?? 0) + 1;
        if (p.lockT % 3 === 0) aaFire(w, aa, p.x, p.y);
        if (p.lockT >= 20) {
          w.projs.splice(i, 1);
          boomFx(w, p.x, p.y, 10);
          emit(w, { kind: 'sfx', name: 'boom', arg: 7 });
          shake(w, 3);
          for (let k = 0; k < 16; k++) part(w, p.x, p.y, rand(-2, 2), rand(-2, 1), [255, rand(120, 220), 40], rand(15, 30), 0.05, 2, 2);
          for (let k = 0; k < 8; k++) part(w, p.x + rand(-8, 8), p.y + rand(-8, 8), rand(-0.2, 0.2), rand(-0.2, 0), [50, 50, 55], rand(60, 90), -0.004, 3, 3);
          emit(w, { kind: 'banner', text: 'MÍSSIL INTERCEPTADO!' });
          focus(w, p.x, p.y + 40, 55);
          continue;
        }
      }
    }

    const ev = stepProj(w, p, w.wind);
    if (p.age % 2 === 0) p.trail.push(p.x, p.y);
    if (ev && !isCpu(w, p.team)) w.trails[p.team] = p.trail;
    if (p.type === 'rocket' || p.type === 'missile' || p.type === 'tshell' || p.type === 'smissile' || p.type === 'torpedo' || p.type === 'mshell') {
      part(w, p.x - p.vx * 0.5, p.y - p.vy * 0.5, rand(-0.2, 0.2), rand(-0.3, 0), p.age % 3 ? [190, 190, 190] : [255, 180, 60], rand(18, 32), -0.01, p.type === 'missile' ? 3 : 2, 3);
    }
    if ((p.type === 'grenade' || p.type === 'medkit') && (p.hit ?? 0) > 1.2) emit(w, { kind: 'sfx', name: 'bounce' });

    if (ev === null) continue;
    w.projs.splice(i, 1);

    if (ev === 'water') {
      emit(w, { kind: 'sfx', name: 'splash' });
      const wy = waterY(w, p.x);
      for (let k = 0; k < 10; k++) part(w, p.x, wy, rand(-1, 1), rand(-2.5, -1), [150, 200, 255], 30, G, 1);
      emit(w, { kind: 'banner', text: 'NA ÁGUA...' });
      continue;
    }
    if (ev === 'gone') continue;

    focus(w, p.x, p.y, 60);
    if (p.type === 'medkit') {
      // MVP healBurst
      emit(w, { kind: 'sfx', name: 'heal' });
      for (let k = 0; k < 18; k++) {
        const a = rand(0, 6.28);
        part(w, p.x, p.y, Math.cos(a) * rand(0.5, 1.6), Math.sin(a) * rand(0.5, 1.6) - 0.5, [120, 255, 140], rand(20, 40), 0.01, 1, 2);
      }
      let n = 0;
      for (const u of w.units) {
        if (!u.alive || ROLES[u.role].vehicle) continue;
        if (Math.hypot(u.x - p.x, u.y - 8 - p.y) < MEDKIT.radius) {
          heal(w, u, MEDKIT.heal);
          n++;
        }
      }
      emit(w, { kind: 'banner', text: n ? `KIT MÉDICO! +${MEDKIT.heal}` : 'KIT CAIU LONGE...' });
      continue;
    }
    const role = ROLES[p.src.role as keyof typeof ROLES] ?? undefined;
    const boomId = p.jet ? 'jet' : (role?.boom ?? (p.type === 'tshell' ? 'tshell' : 'grenade'));
    explode(w, p.x, p.y, boomId, p.src);
    jetBlast(w, p.x, p.y, BOOMS[boomId].r);
  }
}

/* ------------------------------------------------------------------ rajada   */

function stepBurst(w: World): void {
  const b = w.burst;
  if (!b) return;
  const u = w.units[b.uid];
  if (!u || !u.alive) {
    w.burst = null;
    return;
  }
  if (b.t-- > 0) return;

  const mg = u.role === 'mg';
  const cfg = b.sniper ? BULLETS.sniper : mg ? BULLETS.mg : BULLETS.rifle;
  const rng = new Rng(w.rngState.seed);
  let spread = 0;
  if (b.sniper) {
    spread = u.movedThisTurn ? BULLETS.sniper.spreadMoved : 0;
  } else {
    spread = cfg.spread;
  }
  const aim = u.aim + b.jit + (spread > 0 ? rng.range(-spread, spread) : 0);
  w.rngState = rng.save();

  fireBullet(w, u, aim, cfg.range, cfg.dmg, b.sniper, { team: u.team, role: u.role, uid: u.id, gold: b.gold }, raycast, muzzle, isCpu(w, u.team));
  if (mg) u.recoil = 2;
  b.left--;
  b.t = cfg.interval;
  if (b.left <= 0) w.burst = null;
}

/* ------------------------------------------------------------- lanca-chamas  */

/** Jato do lanca-chamas: solta 2 chamas por quadro na boca da arma (MVP flameTick). */
function stepFlame(w: World): void {
  const f = w.flame;
  if (!f) return;
  const u = w.units[f.uid];
  if (!u || !u.alive) {
    w.flame = null;
    return;
  }
  f.t--;
  const rng = new Rng(w.rngState.seed);
  const m = muzzle(u, u.facing, u.aim, 12);
  for (let k = 0; k < FLAMER.perFrame; k++) {
    w.flames.push({
      x: m.x,
      y: m.y,
      vx: m.dx * 2.5 + rng.range(-0.35, 0.35),
      vy: m.dy * 2.5 + rng.range(-0.35, 0.35),
      life: 32,
      team: u.team,
      uid: u.id,
      gold: f.gold,
    });
  }
  w.rngState = rng.save();
  if (f.t % 5 === 0) emit(w, { kind: 'sfx', name: 'flame' });
  if (f.t <= 0) w.flame = null;
}

/** Chamas soltas: sobem um pouco, pegam fogo na madeira/capim, ferem e apagam na agua. */
function stepFlames(w: World): void {
  const rng = new Rng(w.rngState.seed);
  for (let i = w.flames.length - 1; i >= 0; i--) {
    const f = w.flames[i];
    if (!f) continue;
    f.x += f.vx;
    f.y += f.vy;
    f.vy -= 0.012;
    f.vx *= 0.985;
    f.life--;
    let dead = f.life <= 0;

    if (!dead && solid(w.terrain, f.x, f.y)) {
      const fx = Math.floor(f.x);
      const sy = surfaceAt(w.terrain, fx);
      const top = matAt(w.terrain, f.x, sy);
      if (matAt(w.terrain, f.x, f.y) === WOOD) ignite(w, fx, Math.floor(f.y), f.team, rng);
      else if (Math.abs(sy - f.y) < 10 && (top === GRASS || top === WOOD)) ignite(w, fx, sy, f.team, rng);
      dead = true;
    }
    if (!dead) {
      for (const u of w.units) {
        if (!u.alive || u.hidden || u.inTank >= 0 || u.id === f.uid) continue;
        if (Math.abs(u.x - f.x) <= u.hw + 1 && f.y >= u.y - u.hh && f.y <= u.y + 1) {
          const dmg = ROLES[u.role].vehicle ? 2 : FLAMER.dmg;
          hurt(w, u, dmg, { team: f.team, role: 'flamer', kind: 'fire', uid: f.uid, gold: f.gold });
          dead = true;
          break;
        }
      }
    }
    if (!dead && inBoss(w, f.x, f.y)) {
      bossHurt(w, FLAMER.dmg, { team: f.team, role: 'flamer', kind: 'fire', uid: f.uid, gold: f.gold });
      dead = true;
    }
    if (!dead) {
      for (let k = 0; k < w.props.length; k++) {
        const q = w.props[k];
        if (!q || !q.alive) continue;
        if (Math.abs(q.x - f.x) <= q.w / 2 && f.y >= q.y - q.h && f.y <= q.y) {
          if (q.type === 'barrel') propHurt(w, k, 99, 0, 0);
          dead = true;
          break;
        }
      }
    }
    if (!dead && f.y > waterY(w, f.x)) {
      dead = true;
      emit(w, { kind: 'steam', x: f.x, y: f.y });
    }
    if (dead) w.flames.splice(i, 1);
  }
  w.rngState = rng.save();
}

/* ----------------------------------------------------------------- vigia     */

function stepReact(w: World): void {
  const r = w.react;
  if (!r) return;
  const g = w.units[r.uid];
  if (!g || !g.alive) {
    w.react = null;
    return;
  }
  // doutrina Trincheira: um tiro a mais, decidido no primeiro quadro (como no MVP)
  if (r.first) {
    r.first = false;
    if (hasDoctrine(w, g.team, 'trinch')) r.left = Math.max(r.left, OVERWATCH_SHOTS_TRENCH);
  }
  const cfg = g.role === 'mg' ? BULLETS.mg : BULLETS.rifle;
  if (r.t-- % (cfg.interval) !== 0) return;
  const rng = new Rng(w.rngState.seed);
  const aim = g.aim + rng.range(-1.5, 1.5);
  w.rngState = rng.save();
  if (g.role === 'mg') g.recoil = 2;
  fireBullet(w, g, aim, cfg.range, cfg.dmg, false, { team: g.team, role: g.role, uid: g.id, react: true }, raycast, muzzle, isCpu(w, g.team));
  r.left--;
  if (r.left <= 0) w.react = null;
}

/**
 * Vigia: no turno inimigo, quem se mover no cone leva tiros.
 * Especificacao secao 8.
 */
function checkOverwatch(w: World): void {
  if (w.react || (w.phase !== 'aim' && w.phase !== 'fire')) return;
  for (const g of w.units) {
    if (!g.alive || !g.guard || g.hidden || g.inTank >= 0) continue;
    for (const e of w.units) {
      if (!e.alive || e.team === g.team || e.hidden) continue;
      // MVP: quem andou neste quadro, quem voa rapido ou quem desce de paraquedas
      const tk = e.inTank >= 0 ? w.tanks[e.inTank] : undefined;
      const mov = tk
        ? tk.moving
        : e.moving || (!e.grounded && Math.abs(e.vx) + Math.abs(e.vy) > 0.3) || e.para;
      if (!mov) continue;
      const m = muzzle(g, g.guard.facing, g.guard.aim, 12);
      const tx = e.x;
      const ty = e.y - e.hh / 2;
      const vx = tx - m.x;
      const vy = ty - m.y;
      const dist = Math.hypot(vx, vy);
      if (dist > OVERWATCH_RANGE || dist < 4) continue;
      const cos = (vx * m.dx + vy * m.dy) / dist;
      if (cos < Math.cos((OVERWATCH_CONE * Math.PI) / 180)) continue;
      // reaponta direto no alvo antes de conferir a linha de tiro
      const facing: 1 | -1 = vx < 0 ? -1 : 1;
      const aim = (Math.atan2(-vy, Math.abs(vx)) * 180) / Math.PI;
      const mm = muzzle(g, facing, aim, 12);
      const hit = raycast(w, mm.x, mm.y, mm.dx, mm.dy, 260, g.id);
      const tankHit = tk !== undefined && hit.tankIndex !== undefined && w.tanks[hit.tankIndex] === tk;
      if (hit.unit?.id !== e.id && !tankHit) continue;

      g.facing = facing;
      g.aim = aim;
      const shots = g.guard.shots;
      g.guard = null;
      w.react = { uid: g.id, targetUid: e.id, left: shots, t: 0, first: true };
      w.slow = 25;
      emit(w, { kind: 'banner', text: 'VIGIA: FOGO!' });
      emit(w, { kind: 'sfx', name: 'alarm' });
      return;
    }
  }
}

/* ------------------------------------------------------------------- mira    */

function stepAim(w: World, input: FrameInput): void {
  if (isCpu(w, w.cur)) {
    stepAi(w);
    return;
  }

  const u = activeUnit(w);
  if (!u || !u.alive) {
    endShot(w);
    return;
  }
  if (--w.timer <= 0) {
    emit(w, { kind: 'banner', text: 'TEMPO ESGOTADO' });
    endShot(w);
    return;
  }

  if (input.nextUnit) nextUnit(w);
  // voando, R so desliga o jato (stepFlight); cavando, espera
  if (input.special && w.flight?.uid !== u.id && !w.dig) {
    if (!w.charging) useSpecial(w, u);
    if (w.fired) return;
  }

  // escondido na lata: imune; setas saem (depois de soltar o direcional da entrada)
  if (u.hidden) {
    if (w.hideHold && !input.left && !input.right) w.hideHold = false;
    if ((input.left || input.right) && !w.hideHold) leaveHide(w, u, input.left ? -1 : 1);
    else if (input.firePressed) emit(w, { kind: 'banner', text: 'SAIA DA LATA P/ ATIRAR' });
    return;
  }

  // pilotando o tanque
  if (u.inTank >= 0) {
    const t = w.tanks[u.inTank];
    if (t) {
      if (t.kind === 'sub') {
        // em terra o submarino nao anda: ◀▶ vira, ▲▼ mira o tubo de missil.
        // Na agua ◀▶ navega, gastando o combustivel como o tanque.
        if (input.left) t.facing = -1;
        if (input.right) t.facing = 1;
        if (t.afloat && (input.left || input.right) && w.fuel > 0 && !w.charging) {
          if (subSail(w, t, input.left ? -1 : 1)) w.fuel -= FUEL_PER_VEHICLE_STEP;
        }
        u.facing = t.facing;
        if (input.up) t.aim = Math.min(85, t.aim + 1);
        if (input.down) t.aim = Math.max(15, t.aim - 1);
        u.aim = t.aim;
        if (t.ammo === 0) {
          if (input.firePressed) emit(w, { kind: 'banner', text: 'SUBMARINO SEM MÍSSEIS: R PARA SAIR' });
        } else chargeFire(w, input);
        return;
      }
      if ((input.left || input.right) && w.fuel > 0 && !w.charging) {
        if (tankWalk(w, t, input.left ? -1 : 1)) w.fuel -= FUEL_PER_VEHICLE_STEP;
      }
      if (input.up) t.aim = Math.min(70, t.aim + 1);
      if (input.down) t.aim = Math.max(-10, t.aim - 1);
      u.aim = t.aim;
      chargeFire(w, input);
    }
    return;
  }

  // cavando com a pa: espera o buraco abrir
  if (w.dig && w.dig.uid === u.id) return;
  // voando: ◀▶ acelera no ar (o empuxo e o vento ficam em stepFlight)
  if (flying(w, u) && (input.left || input.right) && !w.charging) {
    u.facing = input.left ? -1 : 1;
    u.moving = true;
  }

  const def = ROLES[u.role];
  const veh = def.vehicle === true;

  // engenheiro: cima avanca 1 projeto, baixo avanca 2, com espera de 14 quadros (MVP)
  if (u.role === 'engineer') {
    if (w.bpCool > 0) w.bpCool--;
    if ((input.up || input.down) && w.bpCool <= 0) {
      u.bp = (u.bp + (input.up ? 1 : 2)) % BLUEPRINTS.length;
      w.bpCool = 14;
      emit(w, { kind: 'sfx', name: 'blip' });
    }
  }

  const horiz = input.left || input.right;
  const dir: 1 | -1 = input.left ? -1 : 1;
  if (u.role === 'sub') {
    if (horiz && w.fuel > 0 && !w.charging) {
      u.facing = dir;
      const nx = u.x + dir * 0.6;
      if (subCanGo(w, u, nx)) {
        u.x = nx;
        w.fuel -= FUEL_PER_STEP;
        u.moving = true;
      }
    }
  } else if (u.role === 'radio' && w.charging) {
    // A segurado: setas movem o alvo do missil
    if (horiz) {
      w.targetX[u.team] = clamp(w.targetX[u.team] + dir * 2.5, 4, WORLD_W - 4);
      w.radioMoved = true;
    }
  } else if (def.fixed) {
    // morteiro e metralhadora: presos no chao, setas so viram
    if (horiz && !w.charging) u.facing = dir;
  } else if (horiz && w.fuel > 0 && !w.charging) {
    u.facing = dir;
    if (stuck(w, u)) {
      // cola e teia: nao sai do lugar
      if (w.frame % 40 === 0) emit(w, { kind: 'banner', text: 'GRUDOU! NÃO DÁ PARA ANDAR' });
    } else {
      // lama: anda na metade da velocidade e gasta mais
      const mud = muddy(w, u);
      const spd = u.spd;
      if (mud) u.spd = spd * MUD_WALK.spd;
      let ok = u.grounded && walkStep(w, u, dir);
      u.spd = spd;
      // escada encostada na parede: sobe quando nao da para andar
      if (!ok && !veh && onLadder(w, u) && !bodyHits(w, u.x, u.y - 1, u.hw, u.hh)) {
        u.y -= 0.8;
        ok = true;
      }
      if (ok) {
        w.fuel -= (u.role === 'moto' ? MOTO_FUEL : veh ? FUEL_PER_VEHICLE_STEP : FUEL_PER_STEP) * (mud ? MUD_WALK.fuel : 1);
        u.moving = true;
        u.movedThisTurn = true;
        walkFx(w, u, dir);
        if (!veh) slipAfterStep(w, u, dir);
      }
    }
  } else if (horiz && !w.charging && u.grounded) {
    u.facing = dir;
  }

  // pular
  if (input.jump && !veh && u.grounded && w.fuel >= FUEL_JUMP && !w.charging && !flying(w, u) && !stuck(w, u)) {
    u.vy = JUMP_VY;
    u.vx = JUMP_VX * u.facing;
    u.grounded = false;
    w.fuel -= FUEL_JUMP;
    u.movedThisTurn = true;
    emit(w, { kind: 'sfx', name: 'blip' });
  }

  // mira, com os limites de cada funcao
  if (u.role !== 'engineer') {
    const [lo, hi] = aimLimits(u.role);
    if (input.up) u.aim += AIM_STEP;
    if (input.down) u.aim -= AIM_STEP;
    u.aim = clamp(u.aim, lo, hi);
  }

  // alvo do radio por toque no mapa
  if (input.pointer && u.role === 'radio') {
    w.targetX[u.team] = clamp(Math.round(input.pointer.x), 4, WORLD_W - 4);
    emit(w, { kind: 'sfx', name: 'blip' });
  }

  // disparo: armas de carga soltam ao encher ou ao soltar A; as outras, ao soltar A
  if (def.charge) {
    chargeFire(w, input);
  } else if ((input.fire || input.firePressed) && !w.charging) {
    if (u.role === 'radio' && u.ammo === 0) {
      emit(w, { kind: 'banner', text: 'SEM MÍSSEIS' });
    } else {
      w.charging = true;
      w.radioMoved = false;
    }
  } else if (!input.fire && w.charging) {
    if (u.role === 'radio' && w.radioMoved) {
      // moveu o alvo: soltar so confirma a mira, nao atira
      w.charging = false;
      w.radioMoved = false;
      emit(w, { kind: 'sfx', name: 'blip' });
    } else {
      fire(w);
    }
  }

  // entrar no tanque ou na lata andando por cima
  const air = flying(w, u);
  if (!w.fired && (u.grounded || air) && !veh && u.moving) {
    for (let i = 0; i < w.tanks.length; i++) {
      const t = w.tanks[i];
      if (!t || !t.alive || t.driver >= 0) continue;
      if (t.owner >= 0 && t.owner !== u.team) {
        if (t.state === 'ok' && w.frame % 90 === 0 && Math.abs(u.x - t.x) < 14) {
          emit(w, { kind: 'banner', text: 'ESSE SUBMARINO É DO INIMIGO' });
        }
        continue;
      }
      const range = t.kind === 'sub' ? STRUCTURES.sub.enterRange : STRUCTURES.tank.enterRange;
      const dy = air ? JETPACK.enterDy : t.kind === 'sub' ? 12 : 8;
      if (Math.abs(u.x - t.x) < range && Math.abs(u.y - t.y) < dy) {
        if (t.state === 'ok') {
          if (air) {
            // pousa direto no tanque: desliga a mochila
            w.flight = null;
            u.y = t.y;
            u.vx = 0;
            u.vy = 0;
          }
          enterTank(w, u, i);
          break;
        }
        if (w.frame % 90 === 0) {
          emit(w, {
            kind: 'banner',
            text:
              t.state === 'buried'
                ? t.kind === 'sub'
                  ? 'TEM UM SUBMARINO ENTERRADO AQUI: EXPLODA A TERRA'
                  : 'O TANQUE ESTÁ ENTERRADO: CAVE OU EXPLODA A TERRA'
                : 'TANQUE QUEBRADO: TRAGA O ENGENHEIRO (R)',
          });
        }
      }
    }
    const h = w.hide;
    if (u.inTank < 0 && !air && h && inHideZone(w, u) && h.occ < 0 && h.lock <= 0) enterHide(w, u);
  }
}

/** Segurar A carrega a forca; encher ou soltar dispara. */
function chargeFire(w: World, input: FrameInput): void {
  if (input.fire || input.firePressed) {
    w.charging = true;
    w.power = Math.min(1, w.power + 1 / CHARGE_FRAMES);
    if (w.power >= 1) fire(w);
  } else if (w.charging) {
    fire(w);
  }
}

/** Anda com o tanque um passo; true se andou. */
function tankWalk(w: World, t: World['tanks'][number], dir: 1 | -1): boolean {
  t.facing = dir;
  if (!t.grounded) return false;
  const nx = t.x + dir * 0.4;
  if (w.frame % 10 === 0) part(w, t.x - dir * 13, t.y - 9, -dir * 0.3, -0.3, [90, 90, 90], 30, -0.005, 2, 3);
  for (const up of [0, 1, 2, 3]) {
    if (!tankBodyHits(w, nx, t.y - up)) {
      t.x = nx;
      t.y -= up;
      if (up === 0) {
        for (let d = 0; d < 3; d++) {
          if (tankGround(w, t.x, t.y)) break;
          t.y++;
        }
      }
      t.moving = true;
      t.tread += 0.4;
      if (w.frame % 6 === 0) part(w, t.x - dir * 11, t.y, rand(-0.3, 0.3) - dir * 0.4, rand(-0.5, -0.1), [150, 150, 150], 20, -0.01, 2, 3);
      return true;
    }
  }
  return false;
}

function inHideZone(w: World, u: Unit): boolean {
  const h = w.hide;
  return !!h && h.alive && Math.abs(u.x - h.x) < 6 && Math.abs(u.y - h.y) < 5;
}

function enterHide(w: World, u: Unit): void {
  const h = w.hide;
  if (!h) return;
  h.occ = u.id;
  h.turns = 0;
  u.hidden = true;
  u.guard = null;
  w.hideHold = true;
  emit(w, { kind: 'banner', text: 'ESCONDIDO NA LATA!' });
  emit(w, { kind: 'sfx', name: 'sel' });
}

function leaveHide(w: World, u: Unit, dir: 1 | -1): void {
  const h = w.hide;
  if (!h) return;
  if (h.occ === u.id) h.occ = -1;
  u.hidden = false;
  u.x = h.x + dir * 10;
  u.y = h.y;
  u.vy = -1;
  u.grounded = false;
  u.facing = dir;
}

/* ------------------------------------------------- mochila a jato e pa */

/** O soldado esta voando com a mochila (jato ligado, nao planando). */
export function flying(w: World, u: Unit): boolean {
  return w.flight !== null && w.flight.uid === u.id && !w.flight.glide;
}

/** Usa um item da mochila no soldado da vez. */
export function useItem(w: World, item: 'jetpack' | 'shovel'): void {
  const u = activeUnit(w);
  const inv = w.teams[w.cur].inv;
  if (w.phase !== 'aim' || w.fired || !u || !u.alive || u.hidden || u.inTank >= 0 || ROLES[u.role].vehicle) {
    emit(w, { kind: 'banner', text: 'AGORA NÃO DÁ PARA USAR' });
    return;
  }
  if (w.flight || w.dig) {
    emit(w, { kind: 'banner', text: 'TERMINE O QUE ESTÁ FAZENDO' });
    return;
  }
  if (item === 'jetpack') {
    if (inv.jetpack <= 0) {
      emit(w, { kind: 'banner', text: 'SEM MOCHILA A JATO: ESPERE O AVIÃO 🎒' });
      return;
    }
    inv.jetpack--;
    w.flight = { uid: u.id, fuel: JETPACK.fuel, glide: false, thrust: true };
    u.vy = JETPACK.maxUp;
    u.grounded = false;
    u.para = false;
    emit(w, { kind: 'banner', text: '🎒 VOANDO! SEGURE B P/ SUBIR · ◀▶ VOA · A ATIRA · R DESLIGA' });
    emit(w, { kind: 'sfx', name: 'whoosh' });
    return;
  }
  if (inv.shovel <= 0) {
    emit(w, { kind: 'banner', text: 'SEM PÁ: ESPERE O AVIÃO ⛏' });
    return;
  }
  if (!u.grounded) {
    emit(w, { kind: 'banner', text: 'SÓ DÁ PARA CAVAR NO CHÃO' });
    return;
  }
  inv.shovel--;
  w.dig = { uid: u.id, t: SHOVEL.frames };
  emit(w, { kind: 'banner', text: `⛏ CAVANDO! (${inv.shovel} CAVADAS RESTAM)` });
}

/**
 * Mochila a jato, todo quadro antes da fisica: empuxo segurando B, pairar
 * sem B, ◀▶ no ar, vento sempre, teto, 7 s de voo e a metade do mapa como
 * limite. Ao atirar, acabar o tempo ou apertar R, desliga e desce planando.
 */
function stepFlight(w: World, input: FrameInput): void {
  const f = w.flight;
  if (!f) return;
  const u = w.units[f.uid];
  if (!u || !u.alive || u.inTank >= 0 || u.drowned || u.hidden) {
    w.flight = null;
    return;
  }
  const mine = w.phase === 'aim' && w.cur === u.team && !w.fired;
  if (!f.glide && (!mine || f.fuel <= 0 || input.special)) {
    f.glide = true;
    f.thrust = false;
    if (!u.grounded) u.para = true;
    emit(w, { kind: 'banner', text: f.fuel <= 0 ? 'ACABOU O JATO! DESCENDO' : 'JATO DESLIGADO: DESCENDO' });
    emit(w, { kind: 'sfx', name: 'whoosh' });
  }
  if (f.glide) {
    if (u.grounded && !u.para) w.flight = null;
    else keepOwnSide(u);
    return;
  }

  f.thrust = input.jumpHeld;
  if (!u.grounded || f.thrust) {
    f.fuel--;
    // vertical: B sobe; sem B paira (a fisica soma a gravidade logo depois)
    let vy = f.thrust ? Math.max(JETPACK.maxUp, u.vy - JETPACK.thrust) : u.vy * 0.85;
    if (u.y - u.hh <= JETPACK.ceiling && vy < 0) vy = 0;
    u.vy = vy - G;
    u.grounded = false;
    // horizontal: ◀▶ acelera, solto freia; o vento empurra sempre
    if (input.left || input.right) u.vx += (input.left ? -1 : 1) * JETPACK.accel;
    else u.vx *= 0.94;
    u.vx += w.wind * JETPACK.wind;
    u.vx = clamp(u.vx, -JETPACK.maxVx, JETPACK.maxVx);
    if (f.thrust && w.frame % 3 === 0) {
      part(w, u.x - u.facing * 4, u.y - 4, rand(-0.3, 0.3), rand(0.8, 1.6), [255, 190, 60], 14, 0, 1, 2);
    }
    if (f.thrust && w.frame % 12 === 0) emit(w, { kind: 'sfx', name: 'whoosh' });
  }
  keepOwnSide(u);
}

/** Ninguem voa para o lado inimigo (trava na metade do mapa) nem sai pela borda. */
function keepOwnSide(u: Unit): void {
  const mid = WORLD_W / 2;
  if (u.x < JETPACK.midGap) {
    u.x = JETPACK.midGap;
    u.vx = Math.max(0, u.vx);
  } else if (u.x > WORLD_W - JETPACK.midGap) {
    u.x = WORLD_W - JETPACK.midGap;
    u.vx = Math.min(0, u.vx);
  }
  if (u.team === 0 && u.x > mid - JETPACK.midGap) {
    u.x = mid - JETPACK.midGap;
    u.vx = Math.min(0, u.vx);
  } else if (u.team === 1 && u.x < mid + JETPACK.midGap) {
    u.x = mid + JETPACK.midGap;
    u.vx = Math.max(0, u.vx);
  }
}

/** Pa: depois de cavar um tempo, abre um buraco do tamanho da granada a frente. */
function stepDig(w: World): void {
  const d = w.dig;
  if (!d) return;
  const u = w.units[d.uid];
  if (!u || !u.alive) {
    w.dig = null;
    return;
  }
  d.t--;
  const x = u.x + u.facing * SHOVEL.ahead;
  if (d.t % 6 === 0) {
    emit(w, { kind: 'sfx', name: 'thud' });
    for (let k = 0; k < 4; k++) part(w, x, u.y - 1, rand(-1.2, 1.2) - u.facing * 0.6, rand(-2.2, -0.8), [150, 110, 70], 30, G, 1, 1);
  }
  if (d.t > 0) return;
  w.dig = null;
  const rng = new Rng(w.rngState.seed);
  carve(w, x, u.y + 2, SHOVEL.r, false, false);
  crumble(w, x, u.y + 2, SHOVEL.r, rng);
  w.rngState = rng.save();
  emit(w, { kind: 'banner', text: 'BURACO ABERTO!' });
}

function enterTank(w: World, u: Unit, i: number): void {
  const t = w.tanks[i];
  if (!t) return;
  u.inTank = i;
  t.driver = u.id;
  t.facing = u.facing;
  emit(w, {
    kind: 'banner',
    text: t.kind === 'sub' ? `NO SUBMARINO! ${t.ammo} MÍSSEIS (R sai)` : 'PILOTANDO O TANQUE! (R sai)',
  });
  emit(w, { kind: 'sfx', name: 'sel' });
}

/** Especial de cada funcao (botao R), na ordem do MVP. */
function useSpecial(w: World, u: Unit): void {
  if (w.fired) return;

  if (u.inTank >= 0) {
    const t = w.tanks[u.inTank];
    if (t) {
      let x = t.x - t.facing * 16;
      if (bodyHits(w, x, t.y, u.hw, u.hh)) x = t.x + t.facing * 16;
      if (t.afloat) {
        // na agua so sai se tiver chao seco ao lado
        const dry = (xx: number): boolean => surfaceAt(w.terrain, xx) < waterY(w, xx) - 2;
        const side = [t.x - 18, t.x + 18, t.x - 26, t.x + 26].find(dry);
        if (side === undefined) {
          emit(w, { kind: 'banner', text: 'NÃO DÁ PARA SAIR NA ÁGUA: NAVEGUE ATÉ A MARGEM' });
          return;
        }
        x = side;
        u.x = x;
        u.y = surfaceAt(w.terrain, x) - 1;
        u.inTank = -1;
        t.driver = -1;
        u.vy = -1;
        u.grounded = false;
        emit(w, { kind: 'sfx', name: 'blip' });
        return;
      }
      u.x = x;
      u.y = t.y;
      u.inTank = -1;
      t.driver = -1;
      u.vy = -1;
      u.grounded = false;
      emit(w, { kind: 'sfx', name: 'blip' });
    }
    return;
  }

  if (u.role === 'rifle') {
    u.guard = { aim: u.aim, facing: u.facing, shots: OVERWATCH_SHOTS };
    emit(w, { kind: 'banner', text: 'EM VIGIA!' });
    emit(w, { kind: 'sfx', name: 'alarm' });
    endShot(w);
    return;
  }

  if (u.role === 'radio') {
    if (w.marked) {
      emit(w, { kind: 'banner', text: 'JÁ MARCOU NESTE TURNO' });
      return;
    }
    const tx = w.targetX[u.team];
    let best: Unit | undefined;
    let bd = 40;
    for (const e of w.units) {
      if (!e.alive || e.team === u.team || e.hidden) continue;
      const ex = e.inTank >= 0 ? (w.tanks[e.inTank]?.x ?? e.x) : e.x;
      const d = Math.abs(ex - tx);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (best) {
      best.markTeam = u.team;
      best.markTurn = w.turnN;
      w.marked = true;
      emit(w, { kind: 'sfx', name: 'radio' });
      emit(w, { kind: 'banner', text: 'ALVO MARCADO! TROQUE DE SOLDADO E ATAQUE' });
    } else {
      emit(w, { kind: 'banner', text: 'NENHUM INIMIGO PERTO DA MIRA' });
    }
    return;
  }

  if (u.role === 'engineer') {
    const aa = w.structs.find((s) => s.alive && s.team === u.team && Math.abs(s.x - u.x) < 28);
    const tk = w.tanks.find((t) => t.alive && Math.abs(t.x - u.x) < 26);
    const veh = w.units.find(
      (v) => v.alive && v.team === u.team && ROLES[v.role].vehicle && v.hp < v.max && Math.abs(v.x - u.x) < 26,
    );
    if (tk && tk.state === 'broken') {
      tk.fix++;
      emit(w, { kind: 'sfx', name: 'heal' });
      if (tk.fix >= STRUCTURES.tank.repairTurns) {
        tk.state = 'ok';
        tk.hp = tk.max;
        tk.aim = 15;
        emit(w, { kind: 'banner', text: 'TANQUE CONSERTADO! PRONTO P/ USO' });
      } else {
        emit(w, { kind: 'banner', text: `CONSERTANDO O TANQUE: ${tk.fix}/${STRUCTURES.tank.repairTurns}` });
      }
      endShot(w);
    } else if (aa && aa.hp < STRUCTURES.aa.hp) {
      aa.hp = Math.min(STRUCTURES.aa.hp, aa.hp + STRUCTURES.aa.repair);
      emit(w, { kind: 'damage', x: aa.x, y: aa.y - 22, amount: STRUCTURES.aa.repair, team: u.team, heal: true });
      emit(w, { kind: 'banner', text: 'ANTIAÉREA CONSERTADA!' });
      emit(w, { kind: 'sfx', name: 'heal' });
      endShot(w);
    } else if (veh) {
      veh.hp = Math.min(veh.max, veh.hp + 30);
      emit(w, { kind: 'damage', x: veh.x, y: veh.y - 18, amount: 30, team: u.team, heal: true });
      emit(w, { kind: 'banner', text: 'VEÍCULO CONSERTADO!' });
      emit(w, { kind: 'sfx', name: 'heal' });
      endShot(w);
    } else if (tk && tk.hp < tk.max) {
      tk.hp = Math.min(tk.max, tk.hp + 40);
      emit(w, { kind: 'damage', x: tk.x, y: tk.y - 18, amount: 40, team: u.team, heal: true });
      emit(w, { kind: 'banner', text: 'TANQUE CONSERTADO!' });
      emit(w, { kind: 'sfx', name: 'heal' });
      endShot(w);
    } else {
      emit(w, { kind: 'banner', text: 'NADA P/ CONSERTAR AQUI' });
    }
    return;
  }

  emit(w, { kind: 'banner', text: 'SEM ESPECIAL P/ ESTE SOLDADO' });
}

/* ------------------------------------------------------------------ disparo  */

/** Dispara a arma da unidade ativa e entra na fase fire. */
export function fire(w: World): void {
  const u = activeUnit(w);
  if (!u || !u.alive || w.fired) return;

  const power = Math.max(CHARGE_MIN, w.power);
  w.power = 0;
  w.charging = false;
  w.fired = true;
  w.phase = 'fire';
  w.fireT = 0;
  w.settle = 0;
  w.retreat = !isCpu(w, u.team) && !ROLES[u.role].vehicle && u.inTank < 0 ? RETREAT_FRAMES : 0;
  w.retreatIdle = 0;

  const rng = new Rng(w.rngState.seed);
  const jit = w.shakenAim ? rng.range(-SHAKEN_JITTER, SHAKEN_JITTER) : 0;
  w.rngState = rng.save();
  const gold = u.gold;
  u.gold = false;

  // tanque
  if (u.inTank >= 0) {
    const t = w.tanks[u.inTank];
    if (t && t.kind === 'sub') {
      // missil do submarino: sobe em arco, a antiaerea nao intercepta
      w.projs.push(vehicleProj(w, u, t, t.aim + jit, power, gold));
      if (t.ammo > 0) t.ammo--;
      t.recoil = 3;
      shake(w, 3);
      emit(w, { kind: 'sfx', name: 'launch' });
      emit(w, { kind: 'banner', text: `MÍSSIL DO SUBMARINO! (${t.ammo} restantes)` });
      for (let i = 0; i < 14; i++) part(w, t.x + t.facing * 3, t.y - 14, rand(-1, 1), rand(-2, -0.4), [200, 200, 200], rand(20, 40), -0.01, 2, 3);
    } else if (t) {
      const d = aimDir(t.facing, t.aim + jit);
      w.projs.push({
        id: w.nextProjId++,
        type: 'tshell',
        x: t.x + t.facing * 4 + d.dx * 16,
        y: t.y - 13 + d.dy * 16,
        vx: d.dx * 7.5 * power,
        vy: d.dy * 7.5 * power,
        fuse: 9999,
        age: 0,
        owner: u.id,
        team: u.team,
        src: { team: u.team, role: 'tank', gold, uid: u.id },
        wm: 1,
        trail: [],
      });
      t.recoil = 3;
      shake(w, 3);
      emit(w, { kind: 'sfx', name: 'launch' });
      const mx = t.x + t.facing * 4 + d.dx * 16;
      const my = t.y - 13 + d.dy * 16;
      for (let i = 0; i < 10; i++) {
        part(w, mx, my, d.dx * rand(0.2, 1) + rand(-0.4, 0.4), d.dy * rand(0.2, 1) + rand(-0.4, 0.4), [200, 200, 200], rand(20, 40), -0.01, 2, 3);
      }
    }
    return;
  }

  const aim = u.aim + jit;

  switch (u.role) {
    case 'rifle':
      w.burst = { uid: u.id, left: BULLETS.rifle.shots, t: 0, gold, jit, sniper: false };
      break;
    case 'moto':
      w.burst = { uid: u.id, left: BULLETS.rifle.shots, t: 0, gold, jit, sniper: false };
      break;
    case 'mg':
      w.burst = { uid: u.id, left: BULLETS.mg.shots, t: 0, gold, jit, sniper: false };
      u.recoil = 2;
      break;
    case 'sniper':
      w.burst = { uid: u.id, left: BULLETS.sniper.shots, t: 0, gold, jit, sniper: true };
      break;
    case 'flamer':
      w.flame = { uid: u.id, t: FLAMER.frames, gold };
      break;
    case 'radio': {
      if (u.ammo === 0) {
        emit(w, { kind: 'banner', text: 'SEM MISSEIS!' });
        w.fired = false;
        w.phase = 'aim';
        w.retreat = 0;
        return;
      }
      if (u.ammo > 0) u.ammo--;
      u.anim = { type: 'call', t: 60 };
      // um bombardeiro cruza o ceu e solta o missil em cima do alvo
      const tx = w.targetX[u.team];
      w.projs.push({ ...makeMissile(w, u, tx, gold), y: 42, delay: BOMBER_DELAY, bomberDir: u.x <= tx ? 1 : -1 });
      emit(w, { kind: 'sfx', name: 'plane' });
      emit(w, { kind: 'banner', text: 'MÍSSIL A CAMINHO!' });
      emit(w, { kind: 'sfx', name: 'radio' });
      break;
    }
    case 'engineer': {
      if (!build(w, u)) {
        w.fired = false;
        w.phase = 'aim';
        w.retreat = 0;
      }
      break;
    }
    default: {
      const def = ROLES[u.role];
      if (!def.proj) {
        w.fired = false;
        w.phase = 'aim';
        return;
      }
      const p = makeProj(w, u, def.proj, u.facing, aim, power, gold);
      w.projs.push(p);
      if (def.proj === 'grenade' || def.proj === 'medkit') {
        u.anim = { type: 'throw', t: 12 };
        emit(w, { kind: 'sfx', name: 'thrw' });
      } else if (u.role === 'bazooka') {
        u.recoil = 3;
        emit(w, { kind: 'sfx', name: 'launch' });
        const d = aimDir(u.facing, u.aim);
        for (let i = 0; i < 10; i++) {
          part(w, u.x - d.dx * 8, u.y - 10 - d.dy * 8, -d.dx * rand(0.3, 1.4) + rand(-0.3, 0.3), -d.dy * rand(0.3, 1) + rand(-0.3, 0.3), [210, 210, 210], rand(20, 40), -0.01, 2, 3);
        }
      } else {
        u.recoil = 3;
        emit(w, { kind: 'sfx', name: 'launch' });
        shake(w, 3);
        if (u.role === 'sub') {
          const wy = waterY(w, u.x);
          for (let i = 0; i < 16; i++) part(w, u.x, wy, rand(-1.5, 1.5), rand(-3, -1), [170, 215, 255], 30, G, 1);
        } else {
          for (let i = 0; i < 12; i++) {
            part(w, u.x - u.facing * 6, u.y - 8, -u.facing * rand(0.5, 1.5), rand(-0.6, 0.2), [210, 210, 210], rand(25, 45), -0.01, 2, 3);
          }
        }
      }
      break;
    }
  }
}

/** Constroi o projeto selecionado do engenheiro. */
export function build(w: World, u: Unit): boolean {
  const what = BLUEPRINTS[u.bp] ?? 'sand';
  const inv = w.teams[u.team].inv;

  if (what === 'sand') {
    const x0 = Math.round(u.x + u.facing * 7);
    const height = hasDoctrine(w, u.team, 'trinch')
      ? DOCTRINE_VALUES.trinchSandbagH
      : DOCTRINE_VALUES.sandbagH;
    let built = 0;
    for (let k = 0; k < 4; k++) {
      const x = x0 + k * u.facing;
      let gy = u.y - 18;
      while (gy < WORLD_H && !solid(w.terrain, x, gy)) gy++;
      if (gy >= waterY(w, x)) continue;
      for (let y = gy - height; y < gy; y++) {
        if (y < 0 || x < 0 || x >= WORLD_W) continue;
        const blocked = w.units.some(
          (o) => o.alive && !o.hidden && o.inTank < 0 && Math.abs(o.x - x) < 3 && y >= o.y - 16 && y <= o.y,
        );
        if (!blocked && w.terrain[y * WORLD_W + x] === 0) {
          w.terrain[y * WORLD_W + x] = SAND;
          built++;
        }
      }
    }
    markDirty(w, x0 - 6, u.y - 40, x0 + 6, u.y + 4);
    emit(w, { kind: 'sfx', name: 'thud' });
    emit(w, { kind: 'banner', text: built > 0 ? 'SACOS DE AREIA ERGUIDOS!' : 'SEM ESPACO P/ CONSTRUIR' });
    return true;
  }

  if (what === 'hedgehog') return buildHedgehog(w, u);
  if (what === 'ladder') return buildLadder(w, u);
  if (what === 'bridge') return buildBridge(w, u);

  if (inv.parts < 1) {
    emit(w, { kind: 'banner', text: 'SEM PEÇAS 🔧 (PEGUE CAIXAS)' });
    return false;
  }
  if (w.units.some((o) => o.alive && o.team === u.team && o.role === what)) {
    emit(w, {
      kind: 'banner',
      text: `JÁ TEM ${VEH_LABEL[what]} VIVO`,
    });
    return false;
  }
  const spot = what === 'sub' ? subSpot(w, u) : launcherSpot(w, u);
  if (!spot) {
    emit(w, {
      kind: 'banner',
      text: what === 'sub' ? 'PRECISA DE AGUA POR PERTO (POCA)' : 'SEM ESPACO P/ MONTAR',
    });
    return false;
  }

  inv.parts--;
  const v = makeUnit(w.units.length, u.team, what, spot.x, spot.y, {
    name: ROLES[what].nome,
  });
  v.facing = u.facing;
  v.aim = what === 'sub' ? 60 : what === 'mortar' ? 62 : what === 'mg' || what === 'moto' ? 5 : what === 'cannon' ? 10 : 35;
  w.units.push(v);
  emit(w, { kind: 'sfx', name: 'clack' });
  emit(w, { kind: 'shake', amount: 2 });
  emit(w, {
    kind: 'banner',
    text: VEH_READY[what],
  });
  return true;
}

/** Combustivel por passo da moto (anda bem mais longe). */
const MOTO_FUEL = 0.45;

/** Escada encostada na parede da frente: do chao ate o topo da parede (max 40). */
function buildLadder(w: World, u: Unit): boolean {
  const y = Math.round(u.y);
  let wx = -1;
  for (let k = u.hw + 1; k <= u.hw + 10; k++) {
    const x = Math.round(u.x + u.facing * k);
    if (solid(w.terrain, x, y - 4)) {
      wx = x;
      break;
    }
  }
  if (wx < 0) {
    emit(w, { kind: 'banner', text: 'ENCOSTE NUMA PAREDE P/ A ESCADA' });
    return false;
  }
  let top = y - 4;
  while (top > y - 44 && solid(w.terrain, wx, top)) top--;
  const h = y - top + 2;
  if (h > 42) {
    emit(w, { kind: 'banner', text: 'PAREDE ALTA DEMAIS P/ A ESCADA' });
    return false;
  }
  (w.ladders ??= []).push({ x: wx - u.facing * 3, y, h });
  emit(w, { kind: 'sfx', name: 'clack' });
  emit(w, { kind: 'banner', text: 'ESCADA PRONTA! ANDE NA PAREDE P/ SUBIR' });
  return true;
}

/** Ponte de tabua: 3 pixels de madeira por cima do buraco da frente (max 48). */
function buildBridge(w: World, u: Unit): boolean {
  const y = Math.round(u.y) + 1;
  let x = Math.round(u.x + u.facing * (u.hw + 1));
  let k = 0;
  while (k < 8 && solid(w.terrain, x, y)) {
    x += u.facing;
    k++;
  }
  if (k >= 8) {
    emit(w, { kind: 'banner', text: 'VÁ ATÉ A BEIRA DO BURACO P/ A PONTE' });
    return false;
  }
  const start = x;
  let len = 0;
  while (len < 48 && x > 1 && x < WORLD_W - 2 && !solid(w.terrain, x, y)) {
    for (let dy = 0; dy < 3; dy++) {
      const i = (y + dy) * WORLD_W + x;
      if (y + dy < WORLD_H && w.terrain[i] === AIR) w.terrain[i] = WOOD;
    }
    x += u.facing;
    len++;
  }
  const x0 = Math.min(start, x - u.facing);
  const x1 = Math.max(start, x - u.facing);
  (w.planks ??= []).push({ x0, x1, y });
  markDirty(w, x0 - 1, y - 1, x1 + 1, y + 4);
  emit(w, { kind: 'sfx', name: 'thud' });
  emit(w, { kind: 'banner', text: solid(w.terrain, x, y) ? 'PONTE DE TÁBUA PRONTA!' : 'PONTE CURTA: NÃO ALCANÇOU O OUTRO LADO' });
  return true;
}

const VEH_LABEL = { launcher: 'UM LANÇA-MÍSSIL', sub: 'UM SUBMARINO', mortar: 'UM MORTEIRO', mg: 'UMA METRALHADORA', moto: 'UMA MOTO', cannon: 'UM CANHÃO' } as const;
const VEH_READY = {
  launcher: 'LANCA-MISSIL PRONTO! PROTEJA ELE',
  sub: 'SUBMARINO PRONTO!',
  mortar: 'MORTEIRO MONTADO! TIRO EM ARCO',
  mg: 'METRALHADORA MONTADA! ELA VIGIA SOZINHA',
  moto: 'MOTO PRONTA! VAI LONGE',
  cannon: 'CANHÃO MONTADO! TIRO RETO E FORTE',
} as const;

/**
 * Ourico de aco: o contorno do desenho x-hedgehog em pixels do jogo (o atlas tem
 * o dobro), assim o aco do terreno bate com a arte. # = aco.
 */
export const HEDGE_MASK: readonly string[] = [
  '......##....',
  '......##....',
  '.###..#####.',
  '..##...####.',
  '..########..',
  '...#######..',
  '...########.',
  '..#####..##.',
  '.######..###',
  '###..###....',
  '......##....',
  '.......#....',
];
export const HEDGE_W = 12;
export const HEDGE_H = 12;

/** Pixel (c, r) da caixa do ourico e aco? */
export function hedgeMask(c: number, r: number): boolean {
  return HEDGE_MASK[r]?.[c] === '#';
}

/** Crava um ourico de aco (X) na frente do engenheiro: barra tanque e soldado. */
function buildHedgehog(w: World, u: Unit): boolean {
  const cx = Math.round(u.x + u.facing * 13);
  const x0 = cx - (HEDGE_W >> 1);
  let gy = Math.floor(u.y - 18);
  while (gy < WORLD_H && !solid(w.terrain, cx, gy)) gy++;
  const blockedBy = w.units.some((o) => o.alive && !o.hidden && o.inTank < 0 && Math.abs(o.x - cx) < 9 && o.y > gy - 22 && o.y <= gy + 2);
  if (x0 < 2 || x0 + HEDGE_W > WORLD_W - 2 || gy >= WORLD_H - 1 || gy >= waterY(w, cx) || blockedBy) {
    emit(w, { kind: 'banner', text: 'SEM ESPACO P/ O OURIÇO' });
    return false;
  }
  const y0 = gy - HEDGE_H;
  for (let c = 0; c < HEDGE_W; c++) {
    let low = -1;
    for (let r = 0; r < HEDGE_H; r++) if (hedgeMask(c, r)) low = r;
    for (let r = 0; r < HEDGE_H; r++) {
      if (!hedgeMask(c, r)) continue;
      // a ponta mais baixa de cada coluna desce ate o chao quando o terreno e torto
      for (let y = y0 + r, k = 0; y >= 0 && y < WORLD_H && k < (r === low ? 6 : 1); y++, k++) {
        const i = y * WORLD_W + x0 + c;
        if (w.terrain[i] !== AIR) break;
        w.terrain[i] = STEEL;
      }
    }
  }
  (w.hedges ??= []).push({ x: x0, y: y0 });
  markDirty(w, x0 - 1, y0 - 1, x0 + HEDGE_W + 1, gy + 6);
  emit(w, { kind: 'sfx', name: 'clack' });
  emit(w, { kind: 'shake', amount: 1 });
  emit(w, { kind: 'banner', text: 'OURIÇO DE AÇO CRAVADO! TANQUE NÃO PASSA' });
  return true;
}

/** Parado este tempo no tempo de fuga, a fuga acaba. */
const RETREAT_IDLE_FRAMES = 45;

/* -------------------------------------------------------------- fase fire    */

function stepFire(w: World, input: FrameInput): void {
  w.fireT++;

  // tempo de fuga: o jogador ainda anda depois de atirar. Se ele ficar
  // parado, a fuga acaba antes (nao precisa esperar os 2,5 s inteiros).
  if (w.retreat > 0) {
    w.retreat--;
    if (!isCpu(w, w.cur)) retreatMove(w, input);
    const idle = !input.left && !input.right && !input.jump;
    w.retreatIdle = idle ? (w.retreatIdle ?? 0) + 1 : 0;
    if (w.retreatIdle >= RETREAT_IDLE_FRAMES) w.retreat = 0;
  }

  if (settled(w) && !jetBusy(w)) {
    w.settle++;
    if (w.settle >= SETTLE_FRAMES) {
      resetPlanner();
      endTurn(w);
      return;
    }
  } else {
    w.settle = 0;
  }

  if (w.fireT > FIRE_MAX_FRAMES) {
    resetPlanner();
    endTurn(w);
  }
}

/** Entrada do tempo de fuga: andar depois de atirar. */
/** Tempo de fuga: andar, pular e entrar na lata depois de atirar (MVP). */
function retreatMove(w: World, input: FrameInput): void {
  const u = activeUnit(w);
  if (!u || !u.alive || u.hidden || u.inTank >= 0) {
    w.retreat = 0;
    return;
  }
  if ((input.left || input.right) && u.grounded) {
    const dir: 1 | -1 = input.left ? -1 : 1;
    u.facing = dir;
    if (walkStep(w, u, dir)) {
      u.moving = true;
      walkFx(w, u, dir);
    }
  }
  if (input.jump && u.grounded) {
    u.vy = JUMP_VY;
    u.vx = JUMP_VX * u.facing;
    u.grounded = false;
    emit(w, { kind: 'sfx', name: 'blip' });
  }
  const h = w.hide;
  if (u.moving && h && inHideZone(w, u) && h.occ < 0 && h.lock <= 0) enterHide(w, u);
}

/* --------------------------------------------------------------------- CPU   */

/**
 * Tempo que a busca da CPU pode gastar por quadro.
 *
 * Um esquadrao de armas de arco custa cerca de 1,4 s de busca. De uma vez isso
 * congelaria o quadro; em fatias de 10 ms dentro dos 16,7 ms disponiveis, a
 * busca termina em uns 2 s de relogio e o jogo nunca sai dos 60 fps. O resto do
 * passo (fisica de 8 a 12 unidades) fica bem abaixo dos 6 ms restantes.
 */
export const AI_BUDGET_MS = 10;

/** Busca em andamento da CPU; vive entre quadros do estagio "think". */
let planner: Planner | null = null;

/** Descarta a busca em andamento (fim de turno, de partida ou reinicio). */
export function resetPlanner(): void {
  planner = null;
}

function stepAi(w: World): void {
  const A = w.ai;
  if (!A) return;
  A.t++;

  if (A.stage === 'think') {
    // submarino sem misseis: o piloto da CPU sai para lutar a pe
    if (A.t === 1) {
      for (const v of w.units) {
        const t = v.alive && v.team === w.cur && v.inTank >= 0 ? w.tanks[v.inTank] : undefined;
        if (t && t.kind === 'sub' && t.ammo === 0) useSpecial(w, v);
      }
    }
    // a busca roda em fatias: gasta um pedaco do quadro e continua no proximo
    if (!planner) planner = new Planner(w, w.cur);
    const done = planner.step(AI_BUDGET_MS);
    if (done && A.t > AI_WEIGHTS.thinkFrames) {
      A.plan = planner.result();
      planner = null;
      if (jetReady(w, w.cur)) {
        const jt = jetTarget(w, w.cur);
        if (jt.value >= JET_AI_MIN && (!A.plan || jt.value >= A.plan.score)) {
          launchJet(w);
          A.stage = 'done';
          return;
        }
      }
      if (!A.plan) {
        emit(w, { kind: 'banner', text: 'CPU PASSOU A VEZ' });
        endShot(w);
        A.stage = 'done';
        return;
      }
      w.active[w.cur] = A.plan.uid;
      emit(w, { kind: 'sfx', name: 'sel' });
      A.stage = A.plan.dist > 0 || A.plan.kind === 'enter' || A.plan.kind === 'repair' ? 'walk' : 'turn';
      A.t = 0;
      A.walked = 0;
      A.stuck = 0;
    }
    return;
  }

  const u = activeUnit(w);
  const P = A.plan;
  if (!u || !P) {
    endShot(w);
    return;
  }

  if (A.stage === 'walk') {
    if (!u.alive) {
      endShot(w);
      return;
    }
    // recuando para pegar impulso; no fim do recuo, pula
    if ((A.back ?? 0) > 0 && u.grounded && P.dir !== 0) {
      const dirBack: 1 | -1 = P.dir === 1 ? -1 : 1;
      const x0 = u.x;
      if (walkStep(w, u, dirBack)) {
        walkFx(w, u, dirBack);
        u.moving = true;
        w.fuel -= FUEL_PER_STEP;
      }
      u.facing = dirBack;
      A.back = Math.abs(u.x - x0) < 0.1 ? 0 : (A.back ?? 0) - Math.abs(u.x - x0);
      if ((A.back ?? 0) <= 0) {
        A.back = 0;
        u.facing = P.dir;
        u.vy = JUMP_VY;
        u.vx = JUMP_VX * P.dir;
        u.grounded = false;
        emit(w, { kind: 'sfx', name: 'blip' });
      }
      return;
    }
    if (u.grounded && P.dir !== 0) {
      const before = u.x;
      u.facing = P.dir;
      if (walkStep(w, u, P.dir)) {
        walkFx(w, u, P.dir);
        A.walked += u.spd;
        u.moving = true;
        w.fuel -= FUEL_PER_STEP;
        u.movedThisTurn = true;
      }
      if (Math.abs(u.x - before) < 0.1) A.stuck++;
      // indo para o veiculo: pula degrau alto (travou) ou agua logo a frente
      const going = P.kind === 'enter' || P.kind === 'repair';
      if (going && waterAhead(w, u.x, P.dir) && u.grounded && (A.jumps ?? 0) < 4) {
        // agua a frente: pula dali mesmo
        A.jumps = (A.jumps ?? 0) + 1;
        A.stuck = 0;
        u.vy = JUMP_VY;
        u.vx = JUMP_VX * P.dir;
        u.grounded = false;
        emit(w, { kind: 'sfx', name: 'blip' });
      } else if (going && A.stuck >= 6 && (A.jumps ?? 0) < 4 && u.grounded) {
        // degrau alto: recua para pegar impulso e pula
        A.jumps = (A.jumps ?? 0) + 1;
        A.stuck = 0;
        A.back = RUN_UP;
      }
    }
    if (P.kind === 'enter' && u.grounded) {
      const i = w.tanks.findIndex(
        (t) =>
          t.alive &&
          t.state === 'ok' &&
          t.driver < 0 &&
          (t.owner < 0 || t.owner === u.team) &&
          Math.abs(u.x - t.x) < (t.kind === 'sub' ? STRUCTURES.sub.enterRange : STRUCTURES.tank.enterRange) &&
          Math.abs(u.y - t.y) < (t.kind === 'sub' ? 12 : 8),
      );
      if (i >= 0) {
        enterTank(w, u, i);
        emit(w, {
          kind: 'banner',
          text: w.tanks[i]?.kind === 'sub' ? 'CPU ENTROU NO SUBMARINO!' : 'CPU PEGOU O TANQUE!',
        });
        endShot(w);
        return;
      }
    }
    const hide = w.hide;
    if (P.kind === 'hide' && hide?.alive && hide.occ < 0 && Math.abs(u.x - hide.x) < 6) {
      hide.occ = u.id;
      hide.turns = 0;
      u.hidden = true;
      u.guard = null;
      emit(w, { kind: 'banner', text: 'ESCONDIDO NA LATA!' });
      endShot(w);
      return;
    }
    if (A.walked >= P.dist || A.stuck > 20 || w.fuel <= 0) {
      if (P.kind === 'crate') {
        emit(w, { kind: 'banner', text: 'CPU FOI BUSCAR SUPRIMENTOS' });
        endShot(w);
        return;
      }
      if (P.kind === 'repair') {
        // engenheiro chegou no tanque quebrado: conserta (o R do jogador)
        useSpecial(w, u);
        if (!w.fired) endShot(w);
        return;
      }
      if (P.kind === 'hide' || P.kind === 'enter') {
        endShot(w);
        return;
      }
      A.stage = 'turn';
      A.t = 0;
    }
    return;
  }

  if (A.stage === 'turn') {
    if (A.t < 20) return;
    u.facing = P.facing;
    const veh = u.inTank >= 0 ? w.tanks[u.inTank] : undefined;
    if (veh) {
      veh.facing = P.facing;
      u.aim = veh.aim;
    }
    let done = true;
    if (Math.abs(u.aim - P.aim) > 1) {
      u.aim += Math.sign(P.aim - u.aim) * AI_WEIGHTS.aimPerFrame;
      done = false;
    } else {
      u.aim = P.aim;
    }
    if (veh) veh.aim = u.aim;
    if (P.targetX !== undefined) {
      const tx = w.targetX[u.team];
      if (Math.abs(tx - P.targetX) > 4) {
        w.targetX[u.team] = tx + Math.sign(P.targetX - tx) * 5;
        done = false;
      } else {
        w.targetX[u.team] = P.targetX;
      }
    }
    if (done && A.t > 40) {
      if (P.kind === 'build') {
        u.bp = P.bp ?? 0;
        if (!build(w, u)) emit(w, { kind: 'banner', text: 'CPU NÃO CONSEGUIU CONSTRUIR' });
        endShot(w);
        return;
      }
      if (P.kind === 'guard') {
        u.guard = { aim: u.aim, facing: u.facing, shots: OVERWATCH_SHOTS };
        emit(w, { kind: 'banner', text: 'CPU FICOU DE VIGIA!' });
        endShot(w);
        return;
      }
      A.stage = ROLES[u.role].charge || veh ? 'charge' : 'fire';
      A.t = 0;
    }
    return;
  }

  if (A.stage === 'charge') {
    w.charging = true;
    w.power = Math.min(1, w.power + 1 / CHARGE_FRAMES);
    if (w.power >= P.power) fire(w);
    return;
  }

  if (A.stage === 'fire' && A.t > 15) fire(w);
}

/* ------------------------------------------------------------------ util     */

/**
 * Comandos do jogador que nao sao botoes de movimento: troca de soldado (tecla
 * ou cartao) e passar a vez. Passam pela entrada do quadro para que a partida
 * online simule igual nos dois aparelhos.
 */
function applyCommands(w: World, input: FrameInput): void {
  if (isCpu(w, w.cur) || w.fired) return;
  let id = input.select;
  if (input.pick >= 0) {
    id = w.units.filter((u) => u.team === w.cur && u.alive).map((u) => u.id)[input.pick] ?? -1;
  }
  if (id >= 0) {
    const u = w.units[id];
    if (u && u.alive && u.team === w.cur && !u.hidden && w.active[w.cur] !== id) {
      w.active[w.cur] = id;
      emit(w, { kind: 'sfx', name: 'sel' });
    }
  }
  if (input.call === JET_CALL) {
    launchJet(w);
  } else if (input.call === JETPACK_CALL || input.call === SHOVEL_CALL) {
    useItem(w, input.call === JETPACK_CALL ? 'jetpack' : 'shovel');
  } else if (input.call >= 0 && w.phase === 'aim') {
    const role = ROLE_ORDER[input.call];
    if (w.teams[w.cur].inv.para <= 0) emit(w, { kind: 'banner', text: 'SEM REFORÇO NA MOCHILA: PEGUE UM RÁDIO 📻' });
    else if (role) dropReinforcement(w, w.cur, role);
  }
  if (input.pass && w.phase === 'aim') {
    emit(w, { kind: 'banner', text: 'PASSOU A VEZ' });
    w.fired = true;
    w.phase = 'fire';
    w.fireT = 0;
    w.settle = 0;
  }
}

/** Inicia a primeira partida: usado depois de createWorld. */
export function beginMatch(w: World): void {
  resetPlanner();
  w.turnN = 1;
  w.cur = 0;
  // Esconde o elenco e dispara a mao da crianca (MVP startSetup). Quem so quer
  // testar o nucleo chama startTurn(w) direto e pula isto.
  for (const u of w.units) u.placed = false;
  const q = setupOrder(w);
  w.phase = 'setup';
  const first = q[0] !== undefined ? w.units[q[0]] : undefined;
  w.setup = {
    q,
    i: 0,
    stage: 'fetch',
    t: 0,
    hx: first ? first.slotX : 0,
    hy: -60,
    open: 0,
    held: -1,
    sx: 0,
    sy: -60,
    side: 1,
    hop: false,
  };
  beginItem(w);
  emit(w, { kind: 'mood', mood: 'happy', t: 120 });
  emit(w, { kind: 'kid', text: pickFx(KID.start) });
  emit(w, { kind: 'sfx', name: 'pew' });
}

/** Falas da crianca durante a arrumacao (MVP KID). */
export const KID = {
  start: ['HORA DA GUERRA!', 'VAMOS BRINCAR DE GUERRA!', 'ATENÇÃO, TROPA!'],
  g: ['VOCÊ FICA AQUI!', 'PEW! PEW!', 'ESSE É O MEU FAVORITO', 'SARGENTO, NA FRENTE!', 'VERDE VAI GANHAR!', 'FICA DE OLHO, SOLDADO'],
  t: ['OS CÁQUI SÃO OS VILÕES', 'RATATATÁ!', 'FICA AÍ, MALVADO', 'BUÁÁ, VOCÊ VAI PERDER!', 'ESSE AQUI É O CHEFE MAU'],
  hop: ['TUM... TUM... TUM...', 'MARCHANDO!', 'UM, DOIS, UM, DOIS'],
  boss: ['VRUUUUM! O TANQUE GIGANTE!', 'CHEGOU O ROLO COMPRESSOR!'],
  end: ['PRONTO! COMEÇOU!', 'JÁ! GUERRA!', 'VALENDO!'],
} as const;

/**
 * Ordem em que a mao posiciona o esquadrao: alterna verde e caqui (MVP startSetup).
 */
export function setupOrder(w: World): number[] {
  const byTeam: [number[], number[]] = [[], []];
  for (const u of w.units) byTeam[u.team].push(u.id);
  const out: number[] = [];
  const max = Math.max(byTeam[0].length, byTeam[1].length);
  for (let i = 0; i < max; i++) {
    const a = byTeam[0][i];
    const b = byTeam[1][i];
    if (a !== undefined) out.push(a);
    if (b !== undefined) out.push(b);
  }
  return out;
}

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function itemTarget(u: Unit): { x: number; y: number } {
  return { x: u.slotX, y: u.slotY - 16 };
}

/** MVP beginItem: a mao vem de um lado buscar o proximo soldadinho. */
function beginItem(w: World): void {
  const S = w.setup;
  if (!S) return;
  const id = S.q[S.i];
  const u = id !== undefined ? w.units[id] : undefined;
  if (!u) {
    finishSetup(w);
    return;
  }
  const T = itemTarget(u);
  S.side = Math.random() < 0.5 ? -1 : 1;
  S.sx = T.x + S.side * rand(30, 60);
  S.sy = Math.min(w.camY, T.y) - 70;
  S.hx = S.sx;
  S.hy = S.sy;
  S.stage = 'fetch';
  S.t = 0;
  S.open = 0;
  S.held = u.id;
  S.hop = Math.random() < 0.3;
  if (Math.random() < 0.55) emit(w, { kind: 'kid', text: pickFx(u.team ? KID.t : KID.g) });
  emit(w, { kind: 'sfx', name: 'whoosh' });
}

/** MVP placeItem: o soldadinho e posto no lugar. */
function placeItem(w: World, u: Unit): void {
  u.placed = true;
  u.x = u.slotX;
  u.y = u.slotY;
  u.vx = 0;
  u.vy = 0;
  u.grounded = true;
  u.facing = u.team ? -1 : 1;
  emit(w, { kind: 'sfx', name: 'clack' });
  shake(w, 1);
  for (let k = 0; k < 6; k++) part(w, u.x + rand(-5, 5), u.y, rand(-0.8, 0.8), rand(-0.8, -0.2), [170, 140, 100], rand(14, 24), 0.04, 1);
  if (Math.random() < 0.25) u.cheer = 30;
}

/** MVP finishSetup: poe todo mundo no lugar e vai para o briefing. */
export function finishSetup(w: World): void {
  if (!w.setup) return;
  for (const u of w.units) {
    if (!u.placed) {
      u.placed = true;
      u.x = u.slotX;
      u.y = u.slotY;
      u.vx = 0;
      u.vy = 0;
    }
  }
  w.setup = null;
  emit(w, { kind: 'kid', text: pickFx(KID.end) });
  emit(w, { kind: 'sfx', name: 'pew' });
  w.phase = 'brief';
  // setTimeout(done, 350) do MVP
  w.briefT = 21;
}

/** MVP skipSetup (A / Enter / espaco / botao PULAR). */
export function skipSetup(w: World): void {
  if (w.phase === 'setup' && w.setup) {
    emit(w, { kind: 'sfx', name: 'blip' });
    finishSetup(w);
  }
}

/** Avanca a mao da crianca posicionando o esquadrao (MVP updateSetup). */
function stepSetup(w: World, input: FrameInput): void {
  const S = w.setup;
  if (!S) return;
  if (input.firePressed || input.jump) {
    skipSetup(w);
    return;
  }
  const id = S.q[S.i];
  const it = id !== undefined ? w.units[id] : undefined;
  if (!it) {
    finishSetup(w);
    return;
  }
  const T = itemTarget(it);
  S.t++;
  if (S.stage === 'fetch') {
    const d = 24;
    const k = ease(Math.min(1, S.t / d));
    const ax = T.x;
    const ay = T.y - 26;
    S.hx = S.sx + (ax - S.sx) * k + Math.sin(S.t * 0.3) * (1 - k) * 3;
    S.hy = S.sy + (ay - S.sy) * k - Math.sin(k * Math.PI) * 14;
    if (S.t >= d) {
      S.stage = S.hop ? 'hop' : 'lower';
      S.t = 0;
      if (S.hop) emit(w, { kind: 'kid', text: pickFx(KID.hop) });
    }
  } else if (S.stage === 'hop') {
    const d = 36;
    S.hx = T.x - 14 + (S.t * 14) / d;
    S.hy = T.y - 6 - Math.abs(Math.sin((S.t / d) * Math.PI * 3)) * 10;
    if (S.t % 12 === 6) {
      emit(w, { kind: 'sfx', name: 'clack' });
      for (let k = 0; k < 3; k++) part(w, S.hx, S.hy + 16, rand(-0.5, 0.5), rand(-0.6, -0.2), [170, 140, 100], 14, 0.03, 1);
    }
    if (S.t >= d) {
      S.stage = 'lower';
      S.t = 0;
    }
  } else if (S.stage === 'lower') {
    const d = 12;
    const k = ease(Math.min(1, S.t / d));
    const y0 = S.hop ? T.y - 6 : T.y - 26;
    S.hx += (T.x - S.hx) * 0.3;
    S.hy = y0 + (T.y - y0) * k;
    if (S.t >= d) {
      S.stage = 'release';
      S.t = 0;
      S.hx = T.x;
      S.hy = T.y;
      placeItem(w, it);
    }
  } else if (S.stage === 'release') {
    S.open = Math.min(1, S.t / 6);
    if (S.t >= 8) {
      S.stage = 'leave';
      S.t = 0;
      S.held = -1;
    }
  } else if (S.stage === 'leave') {
    S.hy -= 4 + S.t * 0.4;
    S.hx += S.side * 1.2;
    if (S.t >= 16) {
      S.i++;
      beginItem(w);
    }
  }
  const h = w.setup && w.setup.held >= 0 ? w.units[w.setup.held] : undefined;
  if (h && w.setup) {
    h.x = w.setup.hx;
    h.y = w.setup.hy + 16;
  }
}

/* -------------------------------------------------------------------- vento */

/**
 * Vento visual, rajadas do vendaval e as rajadas visiveis que atravessam a
 * tela. So toca o RNG (constroi/salva estado) quando ha mesmo algo para
 * sortear: num jogo inteiro isto roda a cada quadro de cada turno inteiro,
 * entao um sorteio incondicional aqui pesava no tempo da partida inteira
 * (dobrou o tempo do smoke test da IA antes desta otimizacao).
 */
function stepWind(w: World): void {
  // vendaval: jolt aleatorio no vento, so durante a mira. Especificacao secao 8.
  // ja vem gated pelo modulo do quadro: na pratica quase nunca executa.
  if (w.weather === 'vendaval' && w.phase === 'aim' && w.frame % GALE_JOLT_INTERVAL === 0) {
    const rng = new Rng(w.rngState.seed);
    const jolt = rng.range(-GALE_JOLT_AMOUNT, GALE_JOLT_AMOUNT);
    w.wind = clamp(w.wind + jolt, -WIND_MAX_GALE, WIND_MAX_GALE);
    emit(w, { kind: 'banner', text: 'RAJADA DE VENTO!' });
    emit(w, { kind: 'gust', power: Math.abs(jolt) });
    for (let i = 0; i < 4; i++) spawnGust(w, rng);
    w.rngState = rng.save();
  }

  // rajadas ambiente: sorteio so a cada GUST_ROLL_PERIOD quadros, com a
  // chance multiplicada pelo periodo para a taxa media ficar a mesma.
  if (w.gusts.length < GUST_MAX && w.frame % GUST_ROLL_PERIOD === 0) {
    const rng = new Rng(w.rngState.seed);
    const chance = Math.abs(w.windVis) * GUST_SPAWN_CHANCE_PER_WIND * GUST_ROLL_PERIOD;
    if (rng.chance(chance)) spawnGust(w, rng);
    w.rngState = rng.save();
  }

  // envelhecer e mover as rajadas existentes nao precisa de RNG: roda sempre
  for (let i = w.gusts.length - 1; i >= 0; i--) {
    const g = w.gusts[i];
    if (!g) continue;
    g.x += (w.windVis >= 0 ? 1 : -1) * g.sp;
    if (--g.life <= 0) w.gusts.splice(i, 1);
  }
}

function spawnGust(w: World, rng: Rng): void {
  if (w.gusts.length >= GUST_MAX) return;
  const max = rng.range(50, 90);
  w.gusts.push({
    x: rng.range(0, WORLD_W),
    y: rng.range(6, 60),
    len: rng.range(5, 11),
    life: max,
    max,
    sp: rng.range(1.4, 2.4),
  });
}

/* ------------------------------------------------------------------- aviao */

/** Move os avioes e resolve as entregas (paraquedista ou pecas) ao passarem por cima. */
function stepPlanes(w: World): void {
  for (let i = w.planes.length - 1; i >= 0; i--) {
    const pl = w.planes[i];
    if (!pl) continue;
    pl.x += pl.dir * PLANE_SPEED;

    for (const d of pl.drops) {
      if (d.done) continue;
      const passed = pl.dir === 1 ? pl.x >= d.x : pl.x <= d.x;
      if (!passed) continue;
      d.done = true;

      if (d.kind === 'trooper') {
        const u = makeUnit(w.units.length, d.team, d.role, pl.x, 22, {
          para: true,
          name: `Recruta ${w.units.filter((v) => v.name.startsWith('Recruta')).length + 1}`,
        });
        u.vy = 0.2;
        w.units.push(u);
        emit(w, { kind: 'banner', text: 'PARAQUEDISTA LANÇADO!' });
      } else if (d.kind === 'vest') {
        spawnVest(w, pl.x, 22);
      } else if (d.kind === 'crate') {
        w.crates.push({ x: pl.x, y: 22, vx: 0, vy: 0.2, type: d.type, para: true, alive: true, team: d.team });
      } else {
        w.teams[d.team].inv.parts += d.amount;
      }
    }
    if (w.frame % 22 === 0) emit(w, { kind: 'sfx', name: 'plane' });

    const farGone = pl.x < -40 || pl.x > WORLD_W + 40;
    if (farGone && pl.drops.every((d) => d.done)) w.planes.splice(i, 1);
  }
}

/** Terreno rebaixado pela bala; reexportado para testes. */
export { carve, groundAt, teamDoctrines, propHurt, hideHurt };
