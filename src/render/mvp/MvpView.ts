/* eslint-disable */
// @ts-nocheck
/**
 * Renderizador transcrito do MVP (secoes SPRITES, RENDER e o lado cosmetico do
 * UPDATE). O codigo de desenho e o do MVP, quase linha a linha, para o jogo
 * ficar pixel a pixel igual. Uma camada fina (`sync`) monta, a cada quadro,
 * objetos no formato que o MVP espera (unidades com `inTank` apontando para o
 * tanque, `hide.occ` apontando para a unidade etc.) a partir do World do port.
 *
 * Tudo aqui e so desenho: nada volta para o estado do jogo, exceto o que o MVP
 * tambem fazia direto pela tela (alvo do radio no toque, pular a arrumacao,
 * avancar o briefing).
 */

import { G, TICK_MS, SLOW_FACTOR } from '../../data/constants';
import { ROLES } from '../../data/roles';
import { AIR, DIRT, GRASS, STEEL, SCORCH, SAND, WOOD, TILE, BRICK, MUD } from '../../data/materials';
import { colorFor as coreColorFor } from '../../core/colors';
import { CARRIER } from '../../data/carrier';
import { hash } from '../../core/terrain';
import { drawBgBack, drawBgFront } from '../bgArt';
import { drawBoss } from '../bossArt';
import { drawHandArt, drawKidFaceArt } from '../kidArt';
import { drawContrail, drawF35, drawFlares, drawJetMissile, drawJetShadow, drawJetWreck, drawLaserMark, drawStrikeWarning, drawVaporCone } from '../f35Art';
import { NEW_THEMES, drawDark, drawGadgets, drawGadgetsTop, drawModeMarks, drawRails, drawSceneBack, drawSceneFront } from '../sceneArt';
import { SCALE, drawNineSlice, drawSprite, spritePixels, spritesReady } from '../sprites';
import { drawBackpack, drawBuildGhost, drawBullet, drawCanopy, drawCrateSprite, drawDigMarker, drawLandedChute, drawParaCrate, drawParaSoldier, drawPlaneShadow, drawPlaneSprite, drawProjSprite, drawSoldier, drawSubBuried, drawSubSprite, drawTankBuried, drawTankSprite, drawVehicleUnit, drawWrench } from '../spriteDraw';
import { DECOR, addSfx, drawLandDust, drawLadder, debrisFor, drawAASprite, drawArrow, drawBallSprite, drawBoomSprite, drawCanSprite, drawCarWreck, drawAimReticle, drawCombo, drawDecal, drawDecor, drawEye, drawFlagSprite, drawFlameJet, drawGroundFire, drawHeart, drawMarkSprite, drawMelt, drawPropSprite, drawSfxList, drawSmokeSprite, drawSprinklerSprite, drawTargetMark, drawTuft, drawWaves, stepSfx, texFor, texSample } from '../spriteFx';
import { JETPACK, SHOVEL } from '../../data/items';
import { BOSSES } from '../../data/bosses';
import { aaCovering as coreAaCovering, isMarked as coreIsMarked } from '../../core/combat';
import { activeUnit as coreActive, isCpu, startTurn } from '../../core/turns';
import { muzzle as coreMuzzle, raycast as coreRaycast, makeProj as coreMakeProj, stepProj as coreStepProj } from '../../core/physics';
import { launcherSpot as coreLauncherSpot, subSpot as coreSubSpot } from '../../core/ai';
import { BLUEPRINTS, HEDGE_H, HEDGE_W, skipSetup as coreSkipSetup, step } from '../../core/world';
import type { World, FrameInput } from '../../core/types';
import type { Audio } from '../../audio/sfx';
import type { Controls } from '../../ui/gbaControls';

export interface MvpViewDeps {
  world: World;
  controls: Controls;
  audio: Audio;
  stage: HTMLElement;
  /** Falas do briefing que abre depois da arrumacao (MVP BRIEF/BRIEF2), ou null. */
  brief: [string, string][] | null;
  onOver: (result: 'win' | 'lose' | 'draw') => void;
  onHud: (w: World) => void;
  onBanner: (text: string) => void;
  /** Online: entrada combinada do lockstep; null = esperando o outro jogador. */
  getInput?: () => FrameInput | null;
  /** Online: chamado depois de cada quadro simulado. */
  afterStep?: () => void;
}

export interface MvpView {
  destroy(): void;
  setPaused(on: boolean): void;
}

export function createMvpView(deps: MvpViewDeps): MvpView {
  const w = deps.world;
  const stage = deps.stage;

  // ===================== CONSTANTES =====================
  const VW = 240, W = 512, H = 224;
  const PORT = innerHeight > innerWidth * 1.3, VH = PORT ? 224 : 160;
  const FUEL = 80;
  let WATER = w.water;
  let ponds = w.ponds;
  const cv = document.createElement('canvas');
  cv.id = 'cv';
  cv.width = VW * SCALE;
  cv.height = VH * SCALE;
  stage.insertBefore(cv, stage.firstChild);
  stage.style.aspectRatio = VW + '/' + VH;
  const outCtx = cv.getContext('2d');
  outCtx.imageSmoothingEnabled = false;
  const scene = document.createElement('canvas');
  scene.width = VW * SCALE;
  scene.height = VH * SCALE;
  const ctx = scene.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const $ = (id) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      stage.appendChild(el);
    }
    return el;
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const HW = (u) => u.hw || 2, HH = (u) => u.hh || 16;

  // elementos de DOM do palco (MVP: #kid, #skip, #dialog)
  const kidEl = $('kid');
  const skipEl = $('skip');
  skipEl.textContent = 'TOQUE P/ PULAR ▶▶';
  let dialogEl = document.getElementById('dialog');
  if (!dialogEl) {
    dialogEl = document.createElement('div');
    dialogEl.id = 'dialog';
    dialogEl.className = 'frbox';
    dialogEl.innerHTML = '<span id="dtext"></span><span class="arrow">▼</span>';
    stage.appendChild(dialogEl);
  }
  const dtext = dialogEl.querySelector('#dtext');

  // ===================== TERRENO =====================
  let terr = w.terrain;
  // o chao e pintado em 2x: cada pixel do terreno vira 2x2 da textura desenhada
  const TW = W * 2;
  const tcan = document.createElement('canvas');
  tcan.width = TW;
  tcan.height = H * 2;
  const tctx = tcan.getContext('2d');
  const timg = tctx.createImageData(TW, H * 2);
  let texReady = false;
  function solid(x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || x >= W || y < 0) return false;
    if (y >= H) return true;
    return terr[y * W + x] !== AIR;
  }
  function mat(x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || x >= W || y < 0 || y >= H) return AIR;
    return terr[y * W + x];
  }
  function colorFor(m, x, y) {
    return coreColorFor(w.theme, m, x, y);
  }
  let miniDirty = true;
  function paintTerrain(x0, y0, x1, y1) {
    x0 = clamp(Math.floor(x0), 0, W - 1); x1 = clamp(Math.ceil(x1), 0, W - 1); y0 = clamp(Math.floor(y0), 0, H - 1); y1 = clamp(Math.ceil(y1), 0, H - 1);
    const d = timg.data;
    const tex = texReady, classic = !NEW_THEMES.has(w.theme), c3 = [0, 0, 0];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, m = terr[i];
      if (!m) { for (let k = 0; k < 4; k++) d[((2 * y + (k >> 1)) * TW + 2 * x + (k & 1)) * 4 + 3] = 0; continue; }
      let c = colorFor(m, x, y);
      let tx = null;
      if (tex) {
        let depth = 0; while (depth < 40 && y - depth - 1 >= 0 && terr[i - (depth + 1) * W] !== AIR) depth++;
        let below = 0; while (below < 3 && y + below + 1 < H && terr[i + (below + 1) * W] !== AIR) below++;
        tx = texFor(w.theme, classic, m, depth, y + below + 1 >= H ? 9 : below);
      }
      if (!tx) {
        if (m !== STEEL && m !== SAND && y > 0 && terr[i - W] === AIR) c = [c[0] + 30, c[1] + 30, c[2] + 18];
        else if (m !== STEEL && m !== SAND && y < H - 1 && terr[i + W] === AIR) c = [c[0] - 30, c[1] - 30, c[2] - 20];
        if (m === STEEL && ((x > 0 && terr[i - 1] === AIR) || (y > 0 && terr[i - W] === AIR))) c = [60, 66, 74];
      }
      // ourico de aco do engenheiro: o aco pega a cor do desenho x-hedgehog (atlas no dobro do jogo)
      const hg = m === STEEL && tex && w.hedges ? w.hedges.find((h) => x >= h.x && x < h.x + HEDGE_W && y >= h.y && y < h.y + HEDGE_H + 6) : null;
      const hp = hg ? spritePixels('x-hedgehog') : null;
      const pk = !hg && m === WOOD && tex && w.planks ? w.planks.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y && y < b.y + 3) : null;
      const pp = pk ? spritePixels('plank') : null;
      for (let k = 0; k < 4; k++) {
        const px = 2 * x + (k & 1), py = 2 * y + (k >> 1), o = (py * TW + px) * 4;
        if (pp) {
          // tabua esticada no comprimento da ponte; 3 linhas do jogo = altura do meio da tabua
          const sx = Math.min(pp.w - 1, Math.floor(((px - 2 * pk.x0) * pp.w) / (2 * (pk.x1 - pk.x0 + 1))));
          const sy = Math.min(pp.h - 1, 3 + Math.floor(((py - 2 * pk.y) * (pp.h - 6)) / 6)), j = (sy * pp.w + sx) * 4;
          const on = pp.d[j + 3] > 100;
          d[o] = on ? pp.d[j] : 120; d[o + 1] = on ? pp.d[j + 1] : 80; d[o + 2] = on ? pp.d[j + 2] : 40; d[o + 3] = 255;
          continue;
        }
        if (hp) {
          const sx = px - 2 * hg.x, sy = py - 2 * hg.y, j = (sy * hp.w + sx) * 4;
          const on = sx >= 0 && sy >= 0 && sx < hp.w && sy < hp.h && hp.d[j + 3] > 100;
          d[o] = on ? hp.d[j] : 34; d[o + 1] = on ? hp.d[j + 1] : 70; d[o + 2] = on ? hp.d[j + 2] : 30; d[o + 3] = 255;
          continue;
        }
        const t = tx && texSample(tx.n, px, py, tx.row, c3);
        d[o] = t ? c3[0] : c[0]; d[o + 1] = t ? c3[1] : c[1]; d[o + 2] = t ? c3[2] : c[2]; d[o + 3] = 255;
      }
    }
    tctx.putImageData(timg, 0, 0, x0 * 2, y0 * 2, (x1 - x0 + 1) * 2, (y1 - y0 + 1) * 2);
    miniDirty = true;
  }
  function groundBelow(x, y) { x = Math.round(x); y = Math.floor(y); while (y < H && !terr[y * W + x]) y++; return y; }
  function surfaceAt(x) { x = clamp(Math.round(x), 0, W - 1); for (let y = 0; y < H; y++) if (terr[y * W + x]) return y; return H; }
  function groundAt(x) { x = clamp(Math.round(x), 0, W - 1); for (let y = 0; y < H; y++) { const m = terr[y * W + x]; if (m === DIRT || m === GRASS || m === TILE) return y; } return H; }
  let tufts = [], decor = [];
  function finishLevel() {
    texReady = spritesReady();
    paintTerrain(0, 0, W - 1, H - 1);
    tufts = [];
    if (game.theme === 'yard') for (let x = 1; x < W; x += 2) { const y = surfaceAt(x); if (mat(x, y) === GRASS && hash(x, 3) < 0.8) tufts.push({ x, y, h: 2 + ((hash(x, 9) * 3) | 0), c: hash(x, 5) < 0.5, k: (hash(x, 7) * 4) | 0 }); }
    // brinquedos de enfeite no fundo (so nas telas classicas)
    decor = [];
    const list = DECOR[w.theme];
    if (list) for (let x = 40; x < W - 30; x += 64) {
      const xx = x + Math.round((hash(x, 11) - 0.5) * 30), y = surfaceAt(xx);
      if (hash(x, 13) < 0.45 || y >= WATER - 2 || y >= H) continue;
      decor.push({ x: xx, y, n: list[(hash(x, 17) * list.length) | 0], flip: hash(x, 19) < 0.5 });
    }
  }

  // ===================== SPRITES =====================
  const PAL = [
    { K: '#10281a', S: '#1d4a1d', D: '#2a6427', M: '#3f8f37', L: '#66bd55', H: '#b2ec98' },
    { K: '#42321a', S: '#6a5030', D: '#85663a', M: '#b38f57', L: '#d9bd88', H: '#f6e6c0' },
    { K: '#26281e', S: '#3a3e2c', D: '#4f5640', M: '#6e765a', L: '#959d7c', H: '#c4caa8' }];
  const HEAD = ['...KKKKK...', '..KHLMMMK..', '.KLHLMMMDK.', '.KMLMMMMDK.', 'KDDDDDDDDDK', '...KMMLDK..', '...KSMMDK..'];
  const TORSO = ['..KKMMMDKK.', '.KLMSMMMDDK', '.KLMMSMMDDK', '.KMDMMSMDDK', '..KSSDSSSK.'];
  const LEG_STAND = ['..KMMKMMDK.', '..KMDKMMDK.', '..KMDKKMDK.', '.KDDDKKDDDK'];
  const LEG_A = ['..KMMKKMDK.', '.KMDK.KMDK.', '.KMDK..KMDK', 'KDDK...KDDK'];
  const LEG_B = ['...KMMMDK..', '...KMMDK...', '...KMDDK...', '..KDDDDDK..'];
  const LEG_AIR = ['..KMMKMMDK.', '.KMDK.KMDK.', 'KDDK.KDDK..', '...........'];
  const PACK = ['KKKKK', 'KDDDK', 'KDLDK', 'KDDDK', 'KDHDK', 'KKKKK'];
  function drawRows(g, rows, ox, oy, pal) { for (let y = 0; y < rows.length; y++) { const r = rows[y]; for (let x = 0; x < r.length; x++) { const ch = r[x]; if (ch === '.') continue; g.fillStyle = pal[ch]; g.fillRect(ox + x, oy + y, 1, 1); } } }
  function gline(g, x, y, dx, dy, a, b, col, th) { g.fillStyle = col; th = th || 1; for (let t = a; t <= b; t += 0.5) { g.fillRect(Math.round(x + dx * t - (th > 1 ? th / 2 - 0.5 : 0)), Math.round(y + dy * t - (th > 1 ? th / 2 - 0.5 : 0)), th, th); } }
  function armDraw(g, x0, y0, x1, y1, pal, back) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    g.fillStyle = pal.K; for (let i = 0; i <= n; i++) { const px = Math.round(x0 + (x1 - x0) * i / n), py = Math.round(y0 + (y1 - y0) * i / n); g.fillRect(px - 1, py - 1, 2, 2); }
    g.fillStyle = back ? pal.D : pal.M; for (let i = 0; i <= n; i++) { const px = Math.round(x0 + (x1 - x0) * i / n), py = Math.round(y0 + (y1 - y0) * i / n); g.fillRect(px, py, 1, 1); }
    g.fillStyle = back ? pal.M : pal.L; g.fillRect(Math.round(x1), Math.round(y1), 1, 1);
  }
  const DIG = { '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111', '-': '000000111000000', '+': '000010111010000', '!': '010010010000010', '?': '111001011000010', '/': '001001010100100', '.': '000000000000010' };
  function drawNum(str, x, y, col) {
    str = String(str); const wd = str.length * 4 - 1; x = Math.round(x - wd / 2); y = Math.round(y);
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? col : '#101010';
      [...str].forEach((ch, k) => { const p = DIG[ch]; if (!p) return; for (let i = 0; i < 15; i++) if (p[i] === '1') { const px = x + k * 4 + (i % 3), py = y + ((i / 3) | 0); if (pass) ctx.fillRect(px, py, 1, 1); else ctx.fillRect(px - 1, py - 1, 3, 3); } });
    }
  }
  function disk(cx, cy, r, col, g) { g = g || ctx; g.fillStyle = col; cx = Math.round(cx); cy = Math.round(cy); for (let dy = -r; dy <= r; dy++) { const wd = Math.floor(Math.sqrt(r * r - dy * dy)); g.fillRect(cx - wd, cy + dy, 2 * wd + 1, 1); } }
  function pline(x, y, dx, dy, a, b, col, th) { gline(ctx, x, y, dx, dy, a, b, col, th); }

  function composeUnit(u) {
    const g = u.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.imageSmoothingEnabled = false;
    // origem na base do soldado: meio do quadro 40x32, linha 27
    g.setTransform(SCALE, 0, 0, SCALE, 20 * SCALE, 27 * SCALE);
    if (ROLES[u.role].vehicle) { composeVehicle(u); return; }
    const isAct = activeUnit() === u && (game.phase === 'aim' || game.phase === 'intro' || game.phase === 'fire');
    let tAng = null;
    if (isAct && u.role === 'radio' && game.targetX) { const tX = game.targetX[u.team]; if (tX != null) tAng = Math.atan2((u.y - 16) - surfaceAt(tX), Math.abs(tX - u.x) + 1) * 180 / Math.PI; }
    const dig = w.dig && w.dig.uid === u.id ? (SHOVEL.frames - w.dig.t) * 0.5 : null;
    const nearHurt = u.role === 'medic' && units.some((o) => o !== u && o.alive && o.team === u.team && !ROLES[o.role].vehicle && o.hp < o.max * 0.5 && Math.abs(o.x - u.x) < 28);
    const look = { nearHurt, active: isAct, fired: game.fired, charging: game.charging, power: game.power, frameN, outcome: outcomeOf(u), dig, targetAng: tAng };
    if (drawSoldier(g, u, look)) return;
    g.translate(-14, -26); const P = PAL[u.team];
    const active = activeUnit() === u && !game.fired && (game.phase === 'aim' || game.phase === 'intro');
    const b = (!u.moving && u.alive && Math.floor((frameN + u.id * 23) / 34) % 2) ? 1 : 0;
    const air = !u.grounded && u.alive; const ox = 9;
    g.fillStyle = P.K; g.fillRect(8, 24, 13, 2); g.fillStyle = P.D; g.fillRect(9, 24, 11, 1); g.fillStyle = P.L; g.fillRect(10, 24, 3, 1);
    let aim = u.aim; let pose = 'hold';
    if (u.cheer > 0) { aim = 75 + Math.sin(frameN * 0.4) * 10; pose = 'cheer'; }
    else if (u.para) { aim = 80; pose = 'cheer'; }
    else if (air) aim = 55;
    else if (u.guard) { aim = u.guard.aim; }
    else if (!active && !u.anim) aim = (u.role === 'bazooka' ? 12 : (u.role === 'rifle' || u.role === 'sniper') ? 48 : -60);
    const rad = aim * Math.PI / 180, dx = Math.cos(rad), dy = -Math.sin(rad);
    const rc = u.recoil || 0;
    const shX = 16, shY = 16 + b, bkX = 12, bkY = 16 + b;
    if (u.role === 'radio') {
      drawRows(g, PACK, 5, 14 + b, P); const ax = 7, ay = 14 + b; g.fillStyle = '#2a2a2a';
      for (let i = 0; i <= 10; i++) { const t = i / 10; g.fillRect(Math.round(ax + u.ant * t * t), Math.round(ay - i), 1, 1); }
      g.fillStyle = frameN % 30 < 15 || active ? '#ff3030' : '#802020'; g.fillRect(Math.round(ax + u.ant), ay - 11, 1, 1);
    }
    if (u.role === 'flamer') { g.fillStyle = '#3a3a3a'; g.fillRect(5, 14 + b, 4, 8); g.fillStyle = '#8a8a8a'; g.fillRect(6, 15 + b, 2, 6); g.fillStyle = '#d04020'; g.fillRect(6, 14 + b, 2, 1); }
    if (u.role === 'engineer') { gline(g, 8, 12 + b, -0.25, 1, 0, 10, P.D, 1); g.fillStyle = '#8a929c'; g.fillRect(4, 22 + b, 3, 3); g.fillStyle = P.K; g.fillRect(4, 22 + b, 3, 1); }
    let backHand;
    const longGun = (u.role === 'rifle' || u.role === 'sniper');
    if (u.role === 'bazooka' && pose === 'hold') backHand = [shX + dx * 5 - 1, shY + dy * 5 + 1];
    else if (longGun && pose === 'hold') backHand = [shX + dx * 6 - rc, shY + dy * 6];
    else if (pose === 'cheer') backHand = [bkX - 2, bkY - 6];
    else backHand = [bkX - 1 + (u.moving ? Math.sin(u.hop * 2) : 0), bkY + 4];
    armDraw(g, bkX, bkY, backHand[0], backHand[1], P, true);
    const legs = air && !u.para ? LEG_AIR : u.moving ? (Math.floor(u.hop * 1.2) % 2 ? LEG_A : LEG_B) : LEG_STAND;
    drawRows(g, legs, ox, 20, P); drawRows(g, TORSO, ox, 15 + b, P); drawRows(g, HEAD, ox, 8 + b, P);
    g.fillStyle = P.K; if ((frameN + u.id * 41) % 150 > 4) g.fillRect(16, 13 + b, 1, 1);
    if (u.role === 'medic') { g.fillStyle = '#ffffff'; g.fillRect(11, 9 + b, 3, 3); g.fillStyle = '#e02828'; g.fillRect(12, 9 + b, 1, 3); g.fillRect(11, 10 + b, 3, 1); }
    if (longGun) {
      const L = u.role === 'sniper' ? 15 : 11; const sx = shX - dx * rc, sy = shY - dy * rc;
      gline(g, sx, sy, dx, dy, -4, 0, P.D, 2); gline(g, sx, sy, dx, dy, 0, 7, P.K, 1);
      gline(g, sx - dy * 1, sy + dx * 1, dx, dy, 1, 5, P.S, 1);
      if (u.role === 'sniper') { gline(g, sx + dy * 2, sy - dx * 2, dx, dy, 1, 5, '#1a1a1a', 1); g.fillStyle = '#88ccff'; g.fillRect(Math.round(sx + dx * 5 + dy * 2), Math.round(sy + dy * 5 - dx * 2), 1, 1); }
      else { g.fillStyle = P.K; g.fillRect(Math.round(sx + dx * 3 + dy * 2), Math.round(sy + dy * 3 + 2), 1, 2); }
      gline(g, sx, sy, dx, dy, 7, L, P.K, 1); g.fillStyle = P.L; g.fillRect(Math.round(sx + dx * L), Math.round(sy + dy * L), 1, 1);
      armDraw(g, shX, shY, sx + dx * 2, sy + dy * 2 + 1, P, false);
    } else if (u.role === 'flamer') {
      const sx = shX - dx * rc, sy = shY - dy * rc; gline(g, sx, sy, dx, dy, -2, 7, '#2a2a2a', 2); gline(g, sx, sy, dx, dy, 0, 6, '#7a7a7a', 1); g.fillStyle = frameN % 6 < 3 ? '#ff8020' : '#ffd040'; g.fillRect(Math.round(sx + dx * 8), Math.round(sy + dy * 8), 1, 1); armDraw(g, shX, shY, sx + dx * 3, sy + dy * 3 + 1, P, false); g.fillStyle = '#202020'; for (let i = 0; i < 4; i++) g.fillRect(8 + i, 17 + b + (i % 2), 1, 1);
    } else if (u.role === 'bazooka') {
      const ux = dy, uy = -dx; const cx0 = shX - dx * rc + ux * 2, cy0 = shY - dy * rc + uy * 2;
      gline(g, cx0, cy0, dx, dy, -7, 9, P.K, 3); gline(g, cx0, cy0, dx, dy, -6, 8, P.D, 1); gline(g, cx0 + ux, cy0 + uy, dx, dy, -5, 7, P.L, 1);
      gline(g, cx0, cy0, dx, dy, 9, 10, '#202020', 3); g.fillStyle = P.K; g.fillRect(Math.round(cx0 + dx * 2 + ux * 2), Math.round(cy0 + dy * 2 + uy * 2), 2, 1);
      gline(g, cx0, cy0, dx, dy, -9, -8, P.S, 3); armDraw(g, shX, shY, cx0 + dx * 1 - ux * 1, cy0 + dy * 1 - uy * 1 + 1, P, false);
    } else if (u.role === 'grenade' || u.role === 'medic') {
      let a2 = aim; if (active && game.charging) a2 = aim + game.power * 130;
      if (u.anim && u.anim.type === 'throw') a2 = aim - 60 * (1 - u.anim.t / 12); if (pose === 'cheer') a2 = 80;
      const r2 = a2 * Math.PI / 180, hx = shX + Math.cos(r2) * 5, hy = shY - Math.sin(r2) * 5; armDraw(g, shX, shY, hx, hy, P, false);
      if (!(u.anim && u.anim.type === 'throw')) {
        const X = Math.round(hx), Y = Math.round(hy);
        if (u.role === 'medic') { g.fillStyle = '#202020'; g.fillRect(X - 2, Y - 2, 4, 4); g.fillStyle = '#fff'; g.fillRect(X - 1, Y - 1, 2, 2); g.fillStyle = '#e02828'; g.fillRect(X, Y - 1, 1, 2); }
        else { g.fillStyle = P.K; g.fillRect(X - 1, Y - 2, 3, 4); g.fillStyle = P.D; g.fillRect(X, Y - 1, 1, 2); g.fillStyle = P.H; g.fillRect(X, Y - 1, 1, 1); g.fillStyle = '#b0b0b0'; g.fillRect(X, Y - 3, 1, 1); }
      }
      if (u.role === 'grenade') { g.fillStyle = P.K; g.fillRect(17, 19 + b, 2, 2); g.fillRect(11, 19 + b, 2, 2); }
    } else if (u.role === 'radio') {
      if (active || (u.anim && u.anim.type === 'call')) {
        armDraw(g, shX, shY, 17, 11 + b, P, false); g.fillStyle = '#202020'; g.fillRect(17, 10 + b, 2, 3);
        g.fillStyle = '#404040'; for (let i = 0; i < 5; i++) g.fillRect(Math.round(13 + i * 0.8), Math.round(17 + b + Math.sin(i * 1.6)), 1, 1);
      }
      else if (pose === 'cheer') armDraw(g, shX, shY, shX + 2, shY - 6, P, false); else armDraw(g, shX, shY, shX + 1, shY + 4, P, false);
    } else if (u.role === 'engineer') {
      if (active) { armDraw(g, shX, shY, shX + 4, shY + 1, P, false); g.fillStyle = '#6a5428'; g.fillRect(shX + 3, shY - 1, 4, 3); g.fillStyle = '#c8ac74'; g.fillRect(shX + 4, shY, 2, 1); }
      else if (pose === 'cheer') armDraw(g, shX, shY, shX + 2, shY - 6, P, false); else armDraw(g, shX, shY, shX + 1, shY + 4, P, false);
    }
  }

  function gell(g, cx, cy, rx, ry, col) { g.fillStyle = col; for (let dy = -ry; dy <= ry; dy++) { const wd = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry)))); g.fillRect(Math.round(cx - wd), Math.round(cy + dy), 2 * wd + 1, 1); } }
  function composeVehicle(u) {
    const g = u.g; const P = PAL[u.team]; const loaded = !(activeUnit() === u && game.fired);
    if (drawVehicleUnit(g, u, loaded, frameN)) return;
    g.translate(-14, -26);
    const a = u.aim * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a);
    if (u.role === 'moto') {
      gell(g, 6, 22, 3, 3, '#141414'); gell(g, 22, 22, 3, 3, '#141414'); g.fillStyle = P.K; g.fillRect(6, 16, 16, 4); g.fillStyle = P.M; g.fillRect(7, 17, 14, 2);
      g.fillStyle = P.K; g.fillRect(11, 8, 5, 9); g.fillStyle = P.M; g.fillRect(12, 9, 3, 7); g.fillStyle = P.L; g.fillRect(11, 6, 5, 3); g.fillStyle = '#404040'; g.fillRect(18, 12, 4, 1);
      return;
    }
    if (u.role === 'cannon') {
      gline(g, 15, 20, dx, dy, 0, 12 - u.recoil, '#2a2a2a', 3); gell(g, 12, 22, 4, 4, '#5a3a1a'); g.fillStyle = '#8a6a3a'; g.fillRect(12, 22, 1, 1);
      g.fillStyle = P.K; g.fillRect(4, 18, 9, 4);
      return;
    }
    if (u.role === 'mortar' || u.role === 'mg') {
      // desenho simples sem o atlas: base, cano na mira e o atirador agachado
      const mg = u.role === 'mg', px = mg ? 16 : 13, py = mg ? 19 : 22;
      g.fillStyle = '#3a3a3a'; if (mg) { g.fillRect(13, 20, 1, 6); g.fillRect(16, 20, 1, 6); g.fillRect(19, 20, 1, 6); } else g.fillRect(8, 24, 11, 2);
      gline(g, px, py, dx, dy, 0, mg ? 10 - u.recoil : 9, '#202020', mg ? 2 : 3);
      g.fillStyle = P.K; g.fillRect(5, 15, 6, 11); g.fillStyle = P.M; g.fillRect(6, 16, 4, 9); g.fillStyle = P.L; g.fillRect(6, 13, 4, 3); g.fillStyle = P.K; g.fillRect(5, 12, 6, 2);
      return;
    }
    if (u.role === 'launcher') {
      const px = 12, py = 14; gline(g, px, py, dx, dy, -3, 10 - u.recoil, P.K, 3); gline(g, px, py, dx, dy, -2, 9 - u.recoil, P.D, 1); gline(g, px + dy, py - dx, dx, dy, -1, 8 - u.recoil, P.L, 1);
      if (loaded) { g.fillStyle = '#f0f0f0'; g.fillRect(Math.round(px + dx * 9), Math.round(py + dy * 9) - 1, 2, 2); g.fillStyle = '#d03030'; g.fillRect(Math.round(px + dx * 11), Math.round(py + dy * 11) - 1, 1, 2); }
      g.fillStyle = P.K; g.fillRect(9, 14, 6, 3);
      g.fillStyle = P.K; g.fillRect(4, 16, 21, 6); g.fillStyle = P.M; g.fillRect(5, 17, 19, 4); g.fillStyle = P.L; g.fillRect(5, 17, 19, 1); g.fillStyle = P.D; g.fillRect(5, 20, 19, 1);
      g.fillStyle = P.K; g.fillRect(18, 11, 7, 6); g.fillStyle = P.M; g.fillRect(19, 12, 5, 4); g.fillStyle = '#88ccff'; g.fillRect(21, 12, 3, 2); g.fillStyle = P.H; g.fillRect(19, 12, 1, 1);
      g.fillStyle = '#ffe080'; g.fillRect(24, 18, 1, 1);
      for (const wx of [7, 11, 17, 21]) { gell(g, wx, 22, 2, 2, '#141414'); g.fillStyle = '#6a6a6a'; g.fillRect(wx, 22, 1, 1); const sa = u.hop * 2 + wx; g.fillStyle = '#3a3a3a'; g.fillRect(Math.round(wx + Math.cos(sa) * 1.5), Math.round(22 + Math.sin(sa) * 1.5), 1, 1); }
    } else {
      gell(g, 14, 19, 10, 4, P.K); gell(g, 14, 19, 9, 3, P.M); g.fillStyle = P.L; g.fillRect(7, 16, 14, 1); g.fillStyle = P.D; g.fillRect(6, 21, 16, 1);
      g.fillStyle = P.K; g.fillRect(11, 12, 7, 5); g.fillStyle = P.M; g.fillRect(12, 13, 5, 3); g.fillStyle = P.H; g.fillRect(12, 13, 1, 1);
      g.fillStyle = '#2a2a2a'; g.fillRect(15, 7, 1, 5); g.fillRect(15, 7, 3, 1); g.fillStyle = '#88ccff'; g.fillRect(17, 7, 1, 1);
      g.fillStyle = '#88ccff'; g.fillRect(9, 18, 1, 1); g.fillRect(13, 18, 1, 1); g.fillRect(17, 18, 1, 1);
      const pr = Math.floor(u.hop * 2) % 2; g.fillStyle = '#4a4a4a'; g.fillRect(3, 17 + pr, 1, 3 - pr);
      if (activeUnit() === u && !game.fired) { gline(g, 14, 13, dx, dy, 0, 6, P.K, 1); }
    }
  }

  // ===================== ESTADO (espelho do World no formato do MVP) =====================
  const BOMBER_V = 3, BOMBER_Y = 36; let bombers = [], bomberSeen = new Map();
  // caca explodido no convoo: o destroco fica um tempo (so desenho)
  let jetWrecks = []; const jetPrev = [0, 0];
  let units = [], structs = [], projs = [], tanks = [], crates = [], vest = null, planes = [], balls = [], wets = [], hide = null, boss = null, flames = [], fires = [], props = [], flags = [];
  const fx = w.fx;
  let parts = fx.parts, booms = fx.booms, tracers = fx.tracers, pops = fx.pops, smokes = fx.smokes;
  let clouds = [], streaks = [], leaves = [], rain = [];
  const cam = { x: 0, y: 60, manual: false, shake: 0, focus: null, zoom: 1, zx: VW / 2, zy: VH / 2 };
  function punch(x, y, z) { cam.zoom = Math.max(cam.zoom, z); cam.zx = x - cam.x; cam.zy = y - cam.y; }
  let game = {};
  let frameN = 0;
  const isCPU = (t) => isCpu(w, t);
  function activeUnit() { return units[game.active[game.cur]]; }
  function outcomeOf(u) { if (game.phase !== 'over' || !game.result || game.result === 'draw' || w.boss) return 0; return (game.result === 'win') === (u.team === 0) ? 1 : -1; }
  function isMarked(e, team) { const cu = w.units[e.id]; return cu ? coreIsMarked(w, cu, team) : false; }
  function aimDir(facing, aim) { const a = aim * Math.PI / 180; return { dx: Math.cos(a) * facing, dy: -Math.sin(a) }; }
  function muzzle(u, facing, aim, len) { return coreMuzzle(u, facing, aim, len); }
  function tankMuzzle(t) { const { dx, dy } = aimDir(t.facing, t.aim); if (t.kind === 'sub') return { x: t.x + t.facing * 3 + dx * 8, y: t.y - 14 + dy * 8, dx, dy }; return { x: t.x + t.facing * 4 + dx * 16, y: t.y - 13 + dy * 16, dx, dy }; }
  function raycast(sx, sy, dx, dy, range, ignore) { return coreRaycast(w, sx, sy, dx, dy, range, ignore); }
  function aaCovering(x, team) { const i = coreAaCovering(w, x, team); return i >= 0 ? structs[i] : undefined; }
  function launcherSpot(u) { return coreLauncherSpot(w, w.units[u.id]); }
  function subSpot(u) { return coreSubSpot(w, w.units[u.id]); }
  const BP = BLUEPRINTS;
  function part(x, y, vx, vy, col, life, grav, size, kind) { if (parts.length > 800) parts.shift(); parts.push({ x, y, vx, vy, col, life, max: life, grav: grav ?? G, size: size || 1, kind: kind || 0 }); }
  function rgb(c) { return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; }
  function newStreak(init) { return { x: rand(0, VW), y: rand(6, VH - 10), len: rand(3, 9) | 0, life: init ? rand(0, 120) : 0, max: rand(90, 160), sp: rand(.7, 1.3) }; }

  const UW = new Map();
  const prevTread = [];
  // efeitos soltos desenhados (detritos, respingos, brilhos), manchas no chao e paraquedas murchos
  const sfxs = [], decals = [], chutes = [];
  const seenBoom = new WeakSet(), tracerT0 = new WeakMap(), propHp = new WeakMap();
  const SW = [];
  function sync() {
    WATER = w.water; ponds = w.ponds; terr = w.terrain;
    const tk = w.tanks.map((t, i) => { const mv = prevTread[i] !== undefined && prevTread[i] !== t.tread; prevTread[i] = t.tread; return Object.assign({}, t, { driver: null, moving: mv }); });
    units = w.units.map((u) => {
      let o = UW.get(u.id);
      if (!o) {
        const c = document.createElement('canvas'); c.width = 40 * SCALE; c.height = 32 * SCALE;
        const wc = document.createElement('canvas'); wc.width = 40 * SCALE; wc.height = 32 * SCALE;
        o = { c, g: c.getContext('2d'), w: wc, wg: wc.getContext('2d') };
        UW.set(u.id, o);
      }
      Object.assign(o, u);
      o.inTank = u.inTank >= 0 ? tk[u.inTank] || null : null;
      o.rope = null;
      return o;
    });
    w.tanks.forEach((t, i) => { if (t.driver >= 0) tk[i].driver = units[t.driver] || null; });
    tanks = tk;
    structs = w.structs.map((s, i) => (SW[i] = Object.assign(SW[i] || {}, s)));
    SW.length = structs.length;
    projs = w.projs.map((p) => Object.assign({}, p, { lock: p.lock !== undefined ? structs[p.lock] : undefined }));
    crates = w.crates.filter((c) => c.alive);
    vest = w.vest && w.vest.holder < 0 ? w.vest : null;
    boss = w.boss && (w.boss.alive || w.boss.t < 240) ? w.boss : null;
    planes = w.planes; balls = w.balls; wets = w.wets; flames = w.flames; fires = w.fires; props = w.props; flags = w.flags;
    hide = w.hide ? Object.assign({}, w.hide, { occ: w.hide.occ >= 0 ? units[w.hide.occ] || null : null }) : null;
    const S = w.setup;
    game = {
      phase: w.phase, cur: w.cur, active: w.active, fuel: w.fuel, power: w.power, charging: w.charging, fired: w.fired,
      wind: w.wind, windVis: w.windVis, targetX: w.targetX, turnN: w.turnN, slow: w.slow, theme: w.theme, weatherNow: w.weather,
      paraMode: false, paraX: 0, shaken: w.shakenAim, trails: w.trails, tool: null, toolAng: 0,
      mode: w.matchKind === 'hot' ? 'hot' : 'cpu',
      setup: S ? Object.assign({}, S, { held: S.held >= 0 ? units[S.held] || null : null }) : null,
      result: w.result,
    };
  }

  // ===================== CRIANCA / MAO =====================
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  let kidT = 0;
  function kidSay(t) { kidEl.textContent = t; kidEl.style.display = 'block'; kidEl.classList.remove('pop'); void kidEl.offsetWidth; kidEl.classList.add('pop'); kidT = 80; }
  function drawHand(cx, cy) { const S = game.setup; if (!S) return; drawHandAt(Math.round(S.hx - cx), Math.round(S.hy - cy), S.open, S.hx, false, S.side < 0); }
  function ell(cx, cy, rx, ry, col) { ctx.fillStyle = col; for (let dy = -ry; dy <= ry; dy++) { const wd = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry)))); ctx.fillRect(Math.round(cx - wd), Math.round(cy + dy), 2 * wd + 1, 1); } }
  function drawHandAt(px, py, o, wx, hose, flip) {
    const SK = '#f6c9a2', SH = '#dea17a', SD = '#c4825e', OL = '#6a3e26', NL = '#fde6d6', HL = '#ffe2c8';
    if (wx != null) { const gy = surfaceAt(clamp(Math.round(wx), 0, W - 1)) - cam.y; const dist = gy - py; if (dist > 0 && dist < 120) { ctx.globalAlpha = 0.28 * (1 - dist / 120); ell(px + 4, gy, 14 - dist * 0.06, 3, '#000'); ctx.globalAlpha = 1; } }
    // mao desenhada (folha maos.jpg): a manga sobe ate fora da tela
    if (hose ? drawHandArt(ctx, 'hose', px - 1, py + 6, { hoseTo: VH + 2 }) : drawHandArt(ctx, o > 0.5 ? 'open' : 'grab', px, py - 4, { flip: !!flip })) return;
    const cap = (cx, y0, y1, r, f) => {
      disk(cx, y0, r + 1, OL); disk(cx, y1, r + 1, OL); ctx.fillStyle = OL; ctx.fillRect(cx - r - 1, y0, 2 * r + 3, y1 - y0); disk(cx, y0, r, f); disk(cx, y1, r, f); ctx.fillStyle = f; ctx.fillRect(cx - r, y0, 2 * r + 1, y1 - y0);
      ctx.fillStyle = SH; ctx.fillRect(cx + r - 1, y0, 1, y1 - y0 + 1); ctx.fillStyle = HL; ctx.fillRect(cx - r + 1, y0, 1, Math.round((y1 - y0) * 0.6));
    };
    const ay = py - 52;
    if (ay > -2) {
      for (let y = -2; y < ay; y++) {
        const st = (Math.floor((y - ay) / 5) % 2) !== 0; ctx.fillStyle = st ? '#e04848' : '#f8f0e0'; ctx.fillRect(px - 8, y, 30, 1);
        ctx.fillStyle = st ? '#b83030' : '#d8d0c0'; ctx.fillRect(px + 18, y, 4, 1); ctx.fillRect(px - 8, y, 2, 1); if ((y - ay) % 11 === 0) { ctx.fillRect(px - 2, y, 10, 1); }
      }
      ctx.fillStyle = OL; ctx.fillRect(px - 9, -2, 1, ay + 2); ctx.fillRect(px + 22, -2, 1, ay + 2); ctx.fillStyle = '#a02828'; ctx.fillRect(px - 8, ay - 3, 30, 3); ctx.fillStyle = '#c84040'; for (let x = px - 8; x < px + 22; x += 2) ctx.fillRect(x, ay - 3, 1, 3);
    }
    for (let y = py - 52; y < py - 32; y++) { const k = (y - (py - 52)) / 20; const wd = Math.round(11 - k * 2); ctx.fillStyle = OL; ctx.fillRect(px + 6 - wd - 1, y, 2 * wd + 2, 1); ctx.fillStyle = SK; ctx.fillRect(px + 6 - wd, y, 2 * wd, 1); ctx.fillStyle = SH; ctx.fillRect(px + 6 + wd - 3, y, 3, 1); ctx.fillStyle = HL; ctx.fillRect(px + 6 - wd + 1, y, 1, 1); }
    ctx.fillStyle = OL; ctx.fillRect(px - 8, py - 34, 28, 18); ctx.fillRect(px - 7, py - 35, 26, 20); ctx.fillStyle = SK; ctx.fillRect(px - 7, py - 34, 26, 18); ctx.fillStyle = SH; ctx.fillRect(px + 15, py - 34, 4, 18); ctx.fillRect(px - 7, py - 18, 26, 2); ctx.fillStyle = HL; ctx.fillRect(px - 6, py - 33, 8, 1);
    ctx.fillStyle = SD; ctx.fillRect(px + 2, py - 26, 10, 1);
    for (let i = 0; i < 3; i++) { const fx2 = px + 7 + i * 4; cap(fx2, py - 19, py - 14, 2, SK); ctx.fillStyle = SD; ctx.fillRect(fx2 - 1, py - 17, 3, 1); }
    const ix = px - 4 - Math.round(o * 4), tx = px + 3 + Math.round(o * 4);
    cap(ix, py - 22, py - 3, 2, SK); ctx.fillStyle = SD; ctx.fillRect(ix - 1, py - 13, 3, 1); ctx.fillRect(ix - 1, py - 8, 3, 1); ctx.fillStyle = NL; ctx.fillRect(ix - 1, py - 4, 3, 2); ctx.fillStyle = '#fff'; ctx.fillRect(ix - 1, py - 4, 1, 1);
    cap(tx, py - 24, py - 5, 2, SK); ctx.fillStyle = SD; ctx.fillRect(tx - 1, py - 14, 3, 1); ctx.fillStyle = NL; ctx.fillRect(tx - 1, py - 6, 3, 2); ctx.fillStyle = '#fff'; ctx.fillRect(tx - 1, py - 6, 1, 1);
    if (hose) { ctx.fillStyle = '#1e6a2a'; ctx.fillRect(ix - 1, py - 2, tx - ix + 3, 4); ctx.fillStyle = '#8a929c'; ctx.fillRect(ix - 3, py + 1, tx - ix + 7, 5); ctx.fillStyle = '#c8d0d8'; ctx.fillRect(ix - 2, py + 1, tx - ix + 5, 1); ctx.fillStyle = '#3a8a3a'; for (let y = -2; y < py - 20; y += 1) ctx.fillRect(px + 20 + Math.round(Math.sin(y * 0.08) * 3), y, 4, 1); }
  }
  // mao do irmao mais velho (a mesma arte da mao do setup); pisca quando apanha
  function drawBigHand(cx, cy) {
    const b = boss; if (b.flash > 0 && b.flash % 4 < 2) ctx.globalAlpha = 0.55;
    drawHandAt(Math.round(b.x - cx - 7), Math.round(b.y - cy + 1), b.held >= 0 ? 0 : 1, b.x);
    ctx.globalAlpha = 1;
  }
  // letras 3x5 para o nome do chefe (sem acento)
  const ABC = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '111101111100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', ' ': '000000000000000' };
  function drawWord(str, x, y, col) {
    const txt = str.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase();
    ctx.fillStyle = col;
    [...txt].forEach((ch, k) => { const p = ABC[ch]; if (!p) return; for (let i = 0; i < 15; i++) if (p[i] === '1') ctx.fillRect(x + k * 4 + (i % 3), y + ((i / 3) | 0), 1, 1); });
  }
  // vida do chefe no alto da tela
  function drawBossBar() {
    const b = boss, d = BOSSES[b.id], wd = 104, X = Math.round(VW / 2 - wd / 2 - 24), Y = 14;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(X - 2, Y - 3, wd + 4, 13);
    ctx.fillStyle = '#3a1010'; ctx.fillRect(X, Y + 5, wd, 4);
    const k = Math.max(0, b.hp / b.max); ctx.fillStyle = k > 0.5 ? '#e83a3a' : k > 0.25 ? '#f08a20' : (frameN % 20 < 10 ? '#ffd040' : '#e83a3a'); ctx.fillRect(X, Y + 5, Math.round(wd * k), 4);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(X, Y + 5, Math.round(wd * k), 1);
    if (b.id === 'robo' && !b.open) { ctx.fillStyle = '#5a8ad0'; ctx.fillRect(X, Y + 9, Math.round(wd * b.armor / 60), 1); }
    drawWord(d.nome, X, Y - 1, '#ffe8a0');
  }
  let handFx = null;
  // joinha da crianca: a mao desce do alto, segura e sobe (so com o atlas)
  let thumbFx = null;
  function drawThumb() {
    const F = thumbFx; if (!F) return; F.t++;
    const k = F.t < 18 ? ease(F.t / 18) : F.t < 78 ? 1 : 1 - ease(Math.min(1, (F.t - 78) / 18));
    const y = Math.round(-30 + k * 74 + (F.t >= 18 && F.t < 78 ? Math.sin(F.t * 0.3) * 1.5 : 0));
    drawHandArt(ctx, 'thumb', Math.round(F.x), y, { flip: F.x > VW / 2 });
    if (F.t >= 96) thumbFx = null;
  }
  function startWinFx(uid, cb) {
    const u = units[uid]; if (!u) { cb(); return; }
    handFx = { type: 'win', u, t: 0, cb, hx: u.x, hy: cam.y - 60 };
    w.units[uid].placed = false;
    kidMood('happy', 300); kidSay(u.team === 0 ? 'O VERDE VENCEU!!!' : 'OS CÁQUI VENCERAM!');
    deps.audio.play(w.matchKind === 'hot' || u.team === 0 ? 'winJingle' : 'loseJingle', 0);
  }
  function updateHandFx() {
    if (!handFx) return; const F = handFx; F.t++;
    if (F.type === 'hose') {
      const wx = cam.x + VW * 0.58, wy = cam.y + 58 + Math.sin(F.t * 0.05) * 6; F.wx = wx; F.wy = wy;
      if (F.t < 220) { for (let i = 0; i < 3; i++) part(wx + rand(-1, 1), wy + 6, rand(-2.4, -1.2), rand(-.5, .6), i % 2 ? [150, 200, 255] : [200, 230, 255], rand(40, 70), G, 1, 0); }
      if (F.t > 260) handFx = null;
    } else if (F.type === 'win') {
      const u = F.u;
      if (F.t < 34) { const k = ease(F.t / 34); F.hx = u.x; F.hy = (cam.y - 60) + ((u.y - 16) - (cam.y - 60)) * k; F.open = 1 - k * 0.2; }
      else if (F.t < 40) { F.open = Math.max(0, 1 - (F.t - 34) / 6); }
      else {
        const k = Math.min(1, (F.t - 40) / 60); F.open = 0; F.hy = (u.y0 ?? (F.u0y = F.u0y ?? u.y)) - 16 - k * 70; F.hx = u.x + Math.sin(F.t * 0.2) * 4;
        if (F.t % 3 === 0) part(F.hx + rand(-20, 20), F.hy + rand(-10, 30), rand(-1.5, 1.5), rand(-2, 0), pick([[255, 80, 80], [255, 220, 60], [80, 200, 255], [120, 255, 120]]), rand(40, 70), 0.05, 1, 0);
      }
      if (F.t === 120) { const cb = F.cb; F.cb = null; cb && cb(); }
    }
  }
  function drawHandFx(cx, cy) {
    if (!handFx) return; const F = handFx;
    if (F.type === 'hose') { const px = Math.round(F.wx - cx), py = Math.round(F.wy - cy) - (F.t > 220 ? (F.t - 220) * 3 : 0) + (F.t < 30 ? (30 - F.t) * -3 : 0); drawHandAt(px, py, 0, null, true); }
    else if (F.type === 'win') {
      if (F.t >= 40) { const u = F.u; u.cheer = 10; composeUnit(u); ctx.save(); ctx.translate(Math.round(F.hx - cx), Math.round(F.hy - cy)); ctx.rotate(Math.sin(frameN * 0.2) * 0.15); ctx.scale(u.facing, 1); ctx.drawImage(u.c, -20, -9, 40, 32); ctx.restore(); }
      drawHandAt(Math.round(F.hx - cx), Math.round(F.hy - cy), F.open, F.hx);
    }
  }

  // ===================== RENDER =====================
  const sky = ctx.createLinearGradient(0, 0, 0, VH); sky.addColorStop(0, '#6aaeea'); sky.addColorStop(0.6, '#a8d6f6'); sky.addColorStop(1, '#e2f4ff');
  const skyN = ctx.createLinearGradient(0, 0, 0, VH); skyN.addColorStop(0, '#0a1030'); skyN.addColorStop(1, '#2a3c70');
  const skyR = ctx.createLinearGradient(0, 0, 0, VH); skyR.addColorStop(0, '#6a7a8e'); skyR.addColorStop(1, '#a8b4c4');
  const vign = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.45, VW / 2, VH / 2, VW * 0.75); vign.addColorStop(0, 'rgba(0,0,0,0)'); vign.addColorStop(1, 'rgba(10,10,40,.28)');
  const SKYT = [168, 212, 244];
  function tint(hex, k) { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; return `rgb(${Math.round(r + (SKYT[0] - r) * k)},${Math.round(g + (SKYT[1] - g) * k)},${Math.round(b + (SKYT[2] - b) * k)})`; }
  const KF = {};
  [['skin', '#f2c6a0'], ['skinS', '#dca27c'], ['hair', '#4a2610'], ['hairL', '#7a4a24'], ['white', '#ffffff'], ['iris', '#4a3020'], ['dark', '#2a1a12'], ['blush', '#f08a8a'], ['mouth', '#a03a3a'], ['tongue', '#e06a6a'], ['brow', '#4a2e1a'], ['shirt', '#e04848'], ['shirtW', '#f8f0e0']].forEach(([k, v]) => (KF[k] = tint(v, 0.3)));
  let kidState = { mood: 'idle', t: 0, lx: 0, ly: 0, blink: 0, tongue: 0 };
  function kidMood(m, t) { if (m === 'tense' && kidState.t > 0 && kidState.mood !== 'tense') return; kidState.mood = m; kidState.t = t; }
  function drawKidFace(cx, cy) {
    const fy = Math.round(92 - cy * 0.5); const X = Math.round(VW / 2 + ((W / 2) - (cam.x + VW / 2)) * 0.12), Y = fy - 36; const K = kidState; const m = K.t > 0 ? K.mood : 'idle';
    // rosto desenhado (folhas crianca-rosto e crianca-expressoes)
    if (drawKidFaceArt(ctx, X, Y, { mood: m, blink: K.blink > 0, lx: K.lx, laugh: !!(handFx && handFx.type === 'win'), tongue: K.tongue > 0, blow: !!(game.setup && game.setup.stage === 'hop') })) { drawKidClap(X, Y); return; }
    for (let y = Y + 48; y < Y + 100; y++) { const wd = Math.round(70 + (y - Y - 40) * 1.2); ctx.fillStyle = (Math.floor((y - Y) / 6) % 2) ? KF.shirt : KF.shirtW; ctx.fillRect(X - wd, y, 2 * wd, 1); }
    ell(X - 60, Y + 4, 10, 13, KF.skinS); ell(X + 60, Y + 4, 10, 13, KF.skinS); ell(X - 60, Y + 4, 6, 8, KF.skin); ell(X + 60, Y + 4, 6, 8, KF.skin);
    ell(X, Y + 2, 58, 56, KF.skinS); ell(X - 3, Y, 55, 53, KF.skin);
    for (let x = -60; x <= 60; x++) {
      const top = Y + 2 - Math.round(Math.sqrt(Math.max(0, 60 * 60 - x * x)) * 0.98); const bot = Y - 26 + Math.round(Math.abs(((x + 60) % 14) - 7) * 1.3) - (Math.abs(x) > 44 ? -14 : 0);
      ctx.fillStyle = KF.hair; ctx.fillRect(X + x, top, 1, Math.max(0, bot - top)); if ((x + 60) % 9 === 0) { ctx.fillStyle = KF.hairL; ctx.fillRect(X + x, top + 4, 1, Math.max(0, bot - top - 10)); }
    }
    const eo = m === 'wow' || m === 'tense' ? 11 : 9; const lx = K.lx, ly = K.ly;
    for (const s of [-1, 1]) {
      const ex = X + s * 22, ey = Y - 4;
      if (m === 'happy') { ctx.fillStyle = KF.dark; for (let i = -7; i <= 7; i++) { ctx.fillRect(ex + i, ey - Math.round(Math.sqrt(49 - i * i) * 0.5), 1, 2); } }
      else if (K.blink > 0) { ctx.fillStyle = KF.dark; ctx.fillRect(ex - 8, ey, 17, 2); }
      else { ell(ex, ey, eo, Math.round(eo * 0.85), KF.dark); ell(ex, ey, eo - 1, Math.round(eo * 0.85) - 1, KF.white); const pr = m === 'wow' ? 4 : 5; ell(ex + lx, ey + ly, pr, pr, KF.iris); ell(ex + lx, ey + ly, 2, 2, KF.dark); ctx.fillStyle = KF.white; ctx.fillRect(ex + lx - 2, ey + ly - 3, 2, 2); }
      const by = ey - 14 - (m === 'wow' ? 5 : 0) - (m === 'tense' ? 2 : 0); ctx.fillStyle = KF.brow;
      for (let i = -7; i <= 7; i++) { const tilt = m === 'sad' ? -s * i * 0.25 : m === 'tense' ? s * i * 0.25 : 0; ctx.fillRect(ex + i, Math.round(by + tilt + Math.abs(i) * 0.15), 1, 3); }
    }
    ell(X - 36, Y + 14, 8, 4, KF.blush); ell(X + 30, Y + 14, 8, 4, KF.blush);
    ctx.fillStyle = KF.skinS; ctx.fillRect(X - 3, Y + 8, 6, 3); ctx.fillRect(X - 1, Y + 4, 3, 4);
    ctx.fillStyle = KF.skinS; [[-28, 8], [-24, 12], [26, 9], [31, 12]].forEach(([a, b]) => ctx.fillRect(X + a, Y + b, 1, 1));
    drawKidClap(X, Y);
    const my = Y + 24;
    if (m === 'wow') { ell(X, my + 3, 7, 8, KF.dark); ell(X, my + 5, 5, 4, KF.tongue); }
    else if (m === 'happy') { ell(X, my, 18, 11, KF.dark); ctx.fillStyle = KF.skin; ctx.fillRect(X - 19, my - 12, 39, 12); ell(X, my + 4, 12, 5, KF.tongue); ctx.fillStyle = KF.white; ctx.fillRect(X - 12, my, 25, 2); }
    else if (m === 'sad') { ctx.fillStyle = KF.dark; for (let i = -9; i <= 9; i++) ctx.fillRect(X + i, my + 5 - Math.round(Math.sqrt(81 - i * i) * 0.5), 1, 2); }
    else if (m === 'tense') { ctx.fillStyle = KF.dark; ctx.fillRect(X - 8, my + 2, 17, 2); ctx.fillStyle = KF.white; ctx.fillRect(X - 6, my + 1, 13, 1); }
    else { ctx.fillStyle = KF.dark; for (let i = -10; i <= 10; i++) ctx.fillRect(X + i, my + Math.round(Math.sqrt(100 - i * i) * 0.35), 1, 2); }
  }
  function drawKidClap(X, Y) { if (!(handFx && handFx.type === 'win')) return; const k = Math.abs(Math.sin(frameN * 0.35)); for (const s of [-1, 1]) { const hx = X + s * (8 + k * 12); ell(hx, Y + 46, 9, 11, KF.skinS); ell(hx, Y + 46, 7, 9, KF.skin); } }
  function drawBeachBack(cx, cy) {
    const bx = -cx * 0.3, by = -cy * 0.3;
    [[60, 46], [330, 40]].forEach(([x, y], i) => { const X = Math.round(x + bx), Y = Math.round(y + by); ctx.fillStyle = i ? '#b8d4ec' : '#a8c8e8'; ctx.fillRect(X, Y, 36, 40); ctx.fillRect(X - 4, Y, 44, 5); ctx.strokeStyle = i ? '#b8d4ec' : '#a8c8e8'; ctx.beginPath(); ctx.arc(X + 18, Y, 16, Math.PI, 0); ctx.stroke(); });
    { const X = Math.round(200 + bx), Y = Math.round(30 + by); ctx.fillStyle = '#b0cce6'; ctx.fillRect(X, Y, 6, 50); ctx.fillRect(X - 8, Y + 48, 22, 16); }
  }
  function drawIndoorBack(cx, cy) {
    // parede desenhada (prévia do mapa); sem ela, a parede feita por código
    if (drawBgBack(ctx, game.theme, cx, Math.round(92 - cy * 0.5), VW)) return;
    const k = game.theme === 'kitchen'; const px = -cx * 0.3, py = -cy * 0.3;
    ctx.fillStyle = k ? '#e9e1cf' : '#cbbbe6'; ctx.fillRect(0, 0, VW, VH);
    if (k) {
      ctx.fillStyle = '#d6ccb8'; for (let x = Math.floor(px % 12) - 12; x < VW; x += 12) ctx.fillRect(x, 0, 1, VH); for (let y = Math.floor(py % 12) - 12; y < VH; y += 12) ctx.fillRect(0, y, VW, 1);
      for (let i = 0; i < 5; i++) { const X = Math.round(i * 70 + px * 1.2), Y = Math.round(py); ctx.fillStyle = '#8a5a34'; ctx.fillRect(X, Y, 62, 26); ctx.fillStyle = '#a8724a'; ctx.fillRect(X + 2, Y, 28, 24); ctx.fillRect(X + 32, Y, 28, 24); ctx.fillStyle = '#e0c060'; ctx.fillRect(X + 26, Y + 14, 2, 4); ctx.fillRect(X + 34, Y + 14, 2, 4); }
    } else {
      ctx.fillStyle = '#dccdf2'; for (let i = 0; i < 30; i++) { const X = Math.round((hash(i, 5) * 600 + px) % VW + VW) % VW, Y = Math.round(hash(i, 6) * 120 + py); ctx.fillRect(X, Y - 2, 1, 5); ctx.fillRect(X - 2, Y, 5, 1); }
      { const X = Math.round(330 + px), Y = Math.round(40 + py); ctx.fillStyle = '#8a6a40'; ctx.fillRect(X, Y + 30, 70, 4); ctx.fillStyle = '#e04848'; ctx.fillRect(X + 4, Y + 14, 8, 16); ctx.fillStyle = '#4878e0'; ctx.fillRect(X + 13, Y + 18, 7, 12); ctx.fillStyle = '#f0c040'; ctx.fillRect(X + 21, Y + 12, 9, 18); }
    }
    const wx = Math.round(150 + px), wy = Math.round(22 + py); ctx.fillStyle = '#ffffff'; ctx.fillRect(wx - 3, wy - 3, 66, 52); ctx.fillStyle = game.weatherNow === 'noite' ? '#1a2450' : '#9ad0f6'; ctx.fillRect(wx, wy, 60, 46);
    ctx.fillStyle = game.weatherNow === 'noite' ? '#f4f0d8' : '#ffffff'; if (game.weatherNow === 'noite') { disk(wx + 44, wy + 12, 5, '#f4f0d8'); } else { ctx.fillRect(wx + 8, wy + 10, 16, 4); ctx.fillRect(wx + 30, wy + 22, 20, 4); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(wx + 29, wy, 2, 46); ctx.fillRect(wx, wy + 22, 60, 2);
    if (!k) { ctx.fillStyle = 'rgba(255,140,170,.5)'; ctx.fillRect(wx - 10, wy - 4, 10, 56); ctx.fillRect(wx + 60, wy - 4, 10, 56); }
  }
  function drawThemeFront(cx, cy) {
    const fy = Math.round(92 - cy * 0.5); const fx2 = -cx * 0.55;
    if (game.theme === 'sand' && drawBgFront(ctx, 'sand', cx, fy, VW, VH)) { /* borda de tabua desenhada */ }
    else if (game.theme === 'sand') {
      ctx.fillStyle = '#8a5a30'; ctx.fillRect(0, fy, VW, 10); ctx.fillStyle = '#b07840'; ctx.fillRect(0, fy + 1, VW, 7); ctx.fillStyle = '#d09a58'; ctx.fillRect(0, fy + 1, VW, 1); ctx.fillStyle = '#7a4a24'; for (let x = Math.floor(fx2 % 30) - 30; x < VW; x += 30) ctx.fillRect(x, fy + 2, 1, 6);
      ctx.fillStyle = 'rgba(176,140,90,.35)'; ctx.fillRect(0, fy + 10, VW, VH);
    } else if (game.theme === 'kitchen') {
      ctx.fillStyle = '#4a6a80'; ctx.fillRect(0, fy - 2, VW, 6); ctx.fillStyle = '#7aa0b8'; ctx.fillRect(0, fy - 2, VW, 2); ctx.fillStyle = '#e8e2d4'; ctx.fillRect(0, fy + 4, VW, VH); ctx.fillStyle = '#c8c0b0';
      for (let x = Math.floor(fx2 % 60) - 60; x < VW; x += 60) { ctx.fillRect(x, fy + 4, 2, VH); ctx.fillRect(x + 24, fy + 16, 12, 2); }
    } else { ctx.fillStyle = '#f4f4ff'; ctx.fillRect(0, fy - 4, VW, 8); ctx.fillStyle = '#5a7ad0'; ctx.fillRect(0, fy + 4, VW, VH); ctx.fillStyle = '#7a9ae8'; for (let x = Math.floor(fx2 % 16) - 16; x < VW; x += 16) ctx.fillRect(x, fy + 4, 8, VH); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, fy - 4, VW, 1); }
  }
  function drawKidFingers(cx, cy) {
    // o rosto desenhado (como a referencia) nao segura a cerca
    if (spritesReady()) return;
    const fy = Math.round(92 - cy * 0.5); const X = Math.round(VW / 2 + ((W / 2) - (cam.x + VW / 2)) * 0.12);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const fx2 = X + s * (46 + i * 7), h = i === 0 ? 7 : 10; ctx.fillStyle = KF.skinS; ctx.fillRect(fx2 - 3, fy - h + 4, 7, h + 2); ctx.fillStyle = KF.skin; ctx.fillRect(fx2 - 2, fy - h + 4, 5, h); ctx.fillStyle = tint('#fbe2d0', 0.32); ctx.fillRect(fx2 - 1, fy - h + 5, 3, 2); }
  }
  const mini = document.createElement('canvas'); mini.width = 64; mini.height = 28; const mctx = mini.getContext('2d');
  function render() {
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    const sx = (Math.random() - .5) * cam.shake * 2, sy = (Math.random() - .5) * cam.shake * 2;
    const cx = Math.round(cam.x + sx), cy = Math.round(cam.y + sy);
    ctx.fillStyle = game.weatherNow === 'noite' ? skyN : game.weatherNow === 'chuva' ? skyR : sky; ctx.fillRect(0, 0, VW, VH);
    if (game.weatherNow === 'noite') { ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { const x = (hash(i, 1) * VW * 1.3 - cx * 0.05) % VW, y = hash(i, 2) * VH * 0.5; if ((frameN + i * 13) % 90 > 3) ctx.fillRect(x | 0, y | 0, 1, 1); } disk(VW - 40, 22, 9, '#f4f0d8'); disk(VW - 37, 20, 8, '#1a2050'); }
    ctx.fillStyle = '#ffffff'; for (const c of clouds) { const x = Math.round(c.x - cx * 0.2), y = Math.round(c.y - cy * 0.2); ctx.fillRect(x, y, c.w, 5); ctx.fillRect(x + 4, y - 3, c.w - 10, 3); ctx.fillRect(x + 8, y - 5, c.w * 0.4, 2); ctx.fillStyle = '#e4f2ff'; ctx.fillRect(x + 2, y + 4, c.w - 4, 1); ctx.fillStyle = '#fff'; }
    const bx = -cx * 0.3, by = -cy * 0.3;
    if (game.weatherNow === 'sol' || game.weatherNow === 'vendaval') { const sx2 = Math.round(VW - 40 - cx * 0.03), sy2 = Math.round(26 - cy * 0.1); ctx.globalAlpha = 0.25; disk(sx2, sy2, 16, '#fff8c8'); ctx.globalAlpha = 0.5; disk(sx2, sy2, 11, '#fff4b0'); ctx.globalAlpha = 1; disk(sx2, sy2, 8, '#fff8d8'); }
    if (game.theme === 'kitchen' || game.theme === 'bedroom') drawIndoorBack(cx, cy);
    else if (game.theme === 'sand') { if (!drawBgBack(ctx, 'sand', cx, Math.round(92 - cy * 0.5), VW)) drawBeachBack(cx, cy); }
    else if (NEW_THEMES.has(game.theme)) drawSceneBack(ctx, game.theme, cx, cy, VW, VH, frameN);
    if (game.theme === 'yard') {
      [[40, 40, '#a8c8e8', 'A'], [150, 30, '#b8d0ea', 'B'], [300, 46, '#a8c8e8', 'C'], [420, 36, '#b8d0ea', 'D']].forEach(([x, y, c, l]) => {
        const X = Math.round(x + bx), Y = Math.round(y + by);
        ctx.fillStyle = c; ctx.fillRect(X, Y, 44, 44); ctx.fillStyle = '#98b8d8'; ctx.fillRect(X + 4, Y + 4, 36, 36); ctx.fillStyle = c; ctx.font = 'bold 26px monospace'; ctx.fillText(l, X + 15, Y + 32);
      });
      drawKidFace(cx, cy);
      const fx2 = -cx * 0.55, fy = Math.round(92 - cy * 0.5);
      for (let x = Math.floor(-fx2 / 14) * 14 - 14; x < VW - fx2 + 14; x += 14) { const X = Math.round(x + fx2); ctx.fillStyle = '#d9b88a'; ctx.fillRect(X, fy, 12, 140); ctx.fillRect(X + 2, fy - 3, 8, 3); ctx.fillRect(X + 4, fy - 5, 4, 2); ctx.fillStyle = '#c4a274'; ctx.fillRect(X + 10, fy, 2, 140); }
      ctx.fillStyle = '#c4a274'; ctx.fillRect(0, fy + 14, VW, 3); ctx.fillRect(0, fy + 50, VW, 3);
      ctx.fillStyle = '#8a7050'; for (let x = Math.floor(-fx2 / 14) * 14 - 14; x < VW - fx2 + 14; x += 14) { const X = Math.round(x + fx2); ctx.fillRect(X + 5, fy + 15, 1, 1); ctx.fillRect(X + 5, fy + 51, 1, 1); }
    } else { drawKidFace(cx, cy); if (NEW_THEMES.has(game.theme)) drawSceneFront(ctx, game.theme, cx, cy, VW, VH); else drawThemeFront(cx, cy); }
    drawKidFingers(cx, cy);
    for (const p of planes) drawPlane(p, cx, cy);
    for (const p of projs) if (p.delay > 0 && p.bomberDir) drawBomber(p.x - p.bomberDir * BOMBER_V * p.delay, p.bomberDir, cx, cy, true, p.delay);
    for (const b of bombers) drawBomber(b.x, b.dir, cx, cy, false, b.t);
    drawStreaks(0.35);
    for (const t of tanks) drawTank(t, cx, cy, true);
    for (const o of decor) { const X = o.x - cx; if (X > -40 && X < VW + 40) drawDecor(ctx, o.n, X, o.y - cy, o.flip); }
    ctx.drawImage(tcan, -cx, -cy, W, H);
    for (const d of decals) { const X = d.x - cx; if (X > -40 && X < VW + 40 && solid(d.x, d.y) && !solid(d.x, d.y - 3)) drawDecal(ctx, d.n, X, d.y - cy, d.r, Math.min(0.85, d.life / 120)); }
    for (const p of w.crumbs) { ctx.fillStyle = rgb(colorFor(p.m, Math.round(p.x), Math.round(p.y))); ctx.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 1, 1); }
    drawGrass(cx, cy);
    drawRails(ctx, w, cx, cy, VW);
    for (const f of flags) drawFlag(f, cx, cy);
    for (const z of wets) drawSprinkler(z, cx, cy);
    if (hide) drawHide(cx, cy);
    for (const s of structs) drawAA(s, cx, cy);
    for (const t of tanks) drawTank(t, cx, cy);
    drawJets(cx, cy);
    drawLadders(cx, cy);
    drawProps(cx, cy);
    drawGadgets(ctx, w, cx, cy, frameN);
    for (const c of crates) drawCrate(c, cx, cy);
    if (boss && boss.id !== 'irmao' && !(boss.id === 'carrinho' && !boss.alive && drawCarWreck(ctx, boss.x - cx, boss.y - cy, frameN))) drawBoss(ctx, boss, boss.x - cx, boss.y - cy + 1, frameN);
    if (vest) drawVest(vest, cx, cy);
    for (const c of chutes) drawLandedChute(ctx, c.x - cx - c.facing * 9, c.y - cy, c.team, c.facing, Math.min(1, c.t / 60));
    for (const u of units) drawUnit(u, cx, cy);
    drawGear(cx, cy);
    drawGadgetsTop(ctx, w, cx, cy, frameN);
    for (const b of balls) drawBall(b, cx, cy);
    drawFireStuff(cx, cy); drawTools(cx, cy);
    if (game.setup && game.setup.held) { const u = game.setup.held; composeUnit(u); const X = Math.round(u.x - cx), Y = Math.round(u.y - 16 - cy); ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.sin(frameN * 0.15) * 0.12); ctx.scale(u.facing, 1); ctx.drawImage(u.c, -20, -9, 40, 32); ctx.restore(); }
    if (boss && boss.id === 'irmao') drawBigHand(cx, cy);
    drawHand(cx, cy);
    drawHandFx(cx, cy);
    drawThumb();
    drawTargeting(cx, cy);
    drawPreview(cx, cy);
    for (const p of projs) {
      if (p.delay > 0) { if (p.bomberDir) drawStrikeWarning(ctx, Math.round(p.x - cx), surfaceAt(p.x) - cy - 12, frameN); continue; } const X = Math.round(p.x - cx), Y = Math.round(p.y - cy);
      if ((p.bomberDir || p.jet) && drawJetMissile(ctx, X, Y, p.vx, p.vy, p.age, frameN)) continue;
      if (p.type !== 'grenade' && drawProjSprite(ctx, p.bomberDir ? 'bomb' : p.type, X, Y, p.vx, p.vy, frameN)) continue;
      if (p.type === 'grenade') {
        if (!drawProjSprite(ctx, 'grenade', X, Y, p.vx, p.vy, frameN)) { ctx.fillStyle = '#10281a'; ctx.fillRect(X - 1, Y - 1, 3, 4); ctx.fillStyle = '#3f8f37'; ctx.fillRect(X, Y, 1, 2); ctx.fillStyle = '#b2ec98'; ctx.fillRect(X, Y, 1, 1); ctx.fillStyle = '#aaa'; ctx.fillRect(X, Y - 2, 1, 1); }
        if (p.fuse % 20 < 10) { ctx.fillStyle = '#ff4020'; ctx.fillRect(X, Y - 3, 1, 1); } drawNum(Math.ceil(p.fuse / 60), X, Y - 10, '#ffffff');
      }
      else if (p.type === 'medkit') { ctx.fillStyle = '#202020'; ctx.fillRect(X - 2, Y - 2, 5, 5); ctx.fillStyle = '#fff'; ctx.fillRect(X - 1, Y - 1, 3, 3); ctx.fillStyle = '#e02828'; ctx.fillRect(X, Y - 1, 1, 3); ctx.fillRect(X - 1, Y, 3, 1); }
      else if (p.type === 'rocket' || p.type === 'tshell') {
        const a = Math.atan2(p.vy, p.vx), c = Math.cos(a), s = Math.sin(a); pline(X, Y, c, s, -5, 1, '#2a3a20', 2); pline(X, Y, c, s, -4, 0, p.type === 'tshell' ? '#888' : '#5a7a40', 1); ctx.fillStyle = '#c03030'; ctx.fillRect(Math.round(X + c * 2), Math.round(Y + s * 2), 1, 1);
        ctx.fillStyle = frameN % 4 < 2 ? '#ffd040' : '#ff7020'; ctx.fillRect(Math.round(X - c * 7) - 1, Math.round(Y - s * 7) - 1, 2, 2);
      }
      else if (p.type === 'shell') { disk(X, Y, 2, '#303030'); ctx.fillStyle = '#ff6020'; ctx.fillRect(X, Y, 1, 1); }
      else { ctx.fillStyle = '#3a4048'; ctx.fillRect(X - 2, Y - 8, 5, 9); ctx.fillStyle = '#7a828c'; ctx.fillRect(X - 1, Y - 8, 1, 9); ctx.fillStyle = '#c03030'; ctx.fillRect(X - 1, Y + 1, 3, 2); ctx.fillStyle = '#202428'; ctx.fillRect(X - 3, Y - 9, 7, 2); ctx.fillStyle = frameN % 4 < 2 ? '#ffd040' : '#ff7020'; ctx.fillRect(X - 1, Y - 13, 3, 4); ctx.fillStyle = '#fff'; ctx.fillRect(X, Y - 12, 1, 2); }
    }
    for (const t of tracers) {
      ctx.strokeStyle = t.col || '#fff8b0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(t.x1 - cx + .5, t.y1 - cy + .5); ctx.lineTo(t.x2 - cx + .5, t.y2 - cy + .5); ctx.stroke();
      // a bala correndo pelo risco
      const t0 = tracerT0.get(t) || t.t, k = Math.min(1, (1 - t.t / t0) * 1.6);
      drawBullet(ctx, t.x1 + (t.x2 - t.x1) * k - cx, t.y1 + (t.y2 - t.y1) * k - cy, Math.atan2(t.y2 - t.y1, t.x2 - t.x1));
    }
    for (const p of parts) {
      const X = Math.round(p.x - cx), Y = Math.round(p.y - cy);
      if (p.kind === 3) { const a = p.life / p.max; if (drawSmokeSprite(ctx, X, Y, p.size, a, p.col[0] === 90)) continue; ctx.globalAlpha = a * 0.7; disk(X, Y, Math.round(p.size * (1.6 - a)), rgb(p.col)); ctx.globalAlpha = 1; }
      else if (p.kind === 2) { const a = p.life / p.max; ctx.fillStyle = a > 0.6 ? '#fff6c0' : a > 0.3 ? rgb(p.col) : '#c04010'; ctx.fillRect(X, Y, p.size, p.size); }
      else { ctx.fillStyle = rgb(p.col); ctx.fillRect(X, Y, p.size, p.size); }
    }
    drawSfxList(ctx, sfxs, cx, cy);
    for (const b of booms) {
      const X = b.x - cx, Y = b.y - cy, k = b.t / 18;
      if (drawBoomSprite(ctx, X, Y, b.r, b.t)) continue;
      if (b.r >= 10 && b.t > 1) { ctx.strokeStyle = `rgba(255,255,255,${(1 - k) * 0.7})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X + .5, Y + .5, b.r * (0.9 + k * 1.6), 0, Math.PI * 2); ctx.stroke(); }
      if (b.t < 3) disk(X, Y, Math.round(b.r * 1.15), '#ffffff');
      else { disk(X, Y, Math.round(b.r * (1 - k * 0.6)), k < 0.5 ? '#ffdd55' : '#ff8a20'); disk(X, Y, Math.round(b.r * (0.6 - k * 0.5)), '#fff2b0'); }
    }
    if (booms.some((b) => b.t < 2 && b.r > 14)) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(0, 0, VW, VH); }
    for (const p of ponds) {
      if (p.level >= WATER) continue;
      for (let x = p.x0; x <= p.x1; x++) {
        const X = x - cx; if (X < 0 || X >= VW) continue;
        const top = solid(x, p.level); if (top && !p.deep) continue; let y = p.level;
        ctx.fillStyle = 'rgba(52,110,200,.82)';
        while (y < H) { while (y < H && solid(x, y)) y++; const y0 = y; while (y < H && !solid(x, y)) y++; if (y > y0) ctx.fillRect(X, y0 - cy + (y0 === p.level ? 1 : 0), 1, y - y0); if (!p.deep) break; }
        if (top) continue;
        ctx.fillStyle = (x + (frameN >> 3)) % 7 < 3 ? '#c8ecff' : '#8ccaf8'; ctx.fillRect(X, p.level - cy + Math.round(Math.sin(x * 0.4 + frameN * 0.08) * 0.6), 1, 1);
      }
    }
    const wy = WATER - cy; ctx.fillStyle = 'rgba(52,110,200,.85)'; ctx.fillRect(0, wy + 1, VW, VH);
    for (let x = (frameN >> 2) % 9; x < VW; x += 9) { if (hash(x + cx, frameN >> 4) > 0.6) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x, wy + 3 + ((x * 7) % 5), 2, 1); } }
    if (!drawWaves(ctx, wy, cx, frameN, VW)) for (let x = 0; x < VW; x += 2) { ctx.fillStyle = '#a8d8ff'; const yy = Math.round(wy + Math.sin((x + cx) * 0.15 + frameN * 0.06 + game.windVis * frameN * 0.02) * 1.2); ctx.fillRect(x, yy, 2, 1); }
    drawStreaks(0.6);
    drawWeatherFront(cx, cy);
    for (const l of leaves) { ctx.fillStyle = l.c; const X = Math.round(l.x), Y = Math.round(l.y); if (Math.sin(l.p * 2) > 0) ctx.fillRect(X, Y, 2, 1); else ctx.fillRect(X, Y, 1, 2); }
    drawDark(ctx, w, cx, cy, VW, VH, w.matchKind === 'hot' ? w.cur : 0);
    drawModeMarks(ctx, w, cx, cy, frameN, VW, VH, drawWord);
    for (const p of pops) {
      if (!p.txt) continue;
      // dano grande ganha a estrela de impacto atras
      const dmg = p.txt[0] === '-' ? parseInt(p.txt.slice(1), 10) : 0;
      if (dmg >= 25) drawCombo(ctx, p.x - cx, p.y - cy, dmg >= 40, p.t);
      drawNum(p.txt, p.x - cx, p.y - cy, p.col);
    }
    ctx.fillStyle = vign; ctx.fillRect(0, 0, VW, VH);
    drawMini(cx, cy);
    if (boss && boss.alive) drawBossBar();
    if (game.slow > 0) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, VW, 7); ctx.fillRect(0, VH - 7, VW, 7); }
  }
  function drawTargeting(cx, cy) {
    const au = activeUnit(); if (!au || !au.alive || game.fired || !(game.phase === 'aim' || game.phase === 'intro')) return;
    let tX = null, col = '#ffe040';
    if (game.paraMode) { tX = game.paraX; col = '#60c0ff'; }
    else if (au.role === 'radio' && !au.inTank && !au.hidden) {
      tX = game.targetX[au.team]; const blocked = aaCovering(tX, au.team); col = blocked ? '#ff4040' : '#ffe040';
      for (const s of structs) if (s.alive && s.team !== au.team) { ctx.fillStyle = 'rgba(255,60,60,.12)'; ctx.fillRect(Math.round(s.x - 230 - cx), 0, 460, VH); }
    }
    if (tX == null) return; const tx = Math.round(tX - cx);
    ctx.fillStyle = col; for (let y = 0; y < VH; y += 6) ctx.fillRect(tx, y + (frameN >> 2) % 6, 1, 3);
    const ty = surfaceAt(tX) - cy; if (!game.paraMode && drawLaserMark(ctx, tx, ty - 5, frameN)) return; if (drawTargetMark(ctx, tx, ty, frameN)) return; ctx.fillRect(tx - 3, ty - 8, 7, 1); ctx.fillRect(tx - 2, ty - 7, 5, 1); ctx.fillRect(tx - 1, ty - 6, 3, 1); ctx.fillRect(tx, ty - 5, 1, 1);
    const r = 4 + ((frameN >> 2) % 3); ctx.strokeStyle = col; ctx.strokeRect(tx - r + .5, ty - r + .5 - 1, r * 2, r * 2);
  }
  // mochila a jato (nas costas, chama ao subir, combustivel e a linha do meio) e a pa cavando
  function drawGear(cx, cy) {
    const F = w.flight;
    if (F) {
      const u = units[F.uid];
      if (u && u.alive && !u.inTank) {
        const X = Math.round(u.x - cx), Y = Math.round(u.y - cy), bx = X - u.facing * 5;
        if (!drawBackpack(ctx, bx, Y - 6, u.facing)) {
        ctx.fillStyle = '#20242a'; ctx.fillRect(bx - 3, Y - 17, 6, 10); ctx.fillStyle = '#7a828c'; ctx.fillRect(bx - 2, Y - 16, 4, 8);
        ctx.fillStyle = '#d03030'; ctx.fillRect(bx - 2, Y - 16, 2, 7); ctx.fillStyle = '#ff8a8a'; ctx.fillRect(bx - 2, Y - 16, 1, 5);
        }
        if (F.thrust && !F.glide) {
          const fl = 3 + (frameN % 4);
          ctx.fillStyle = '#ff7020'; ctx.fillRect(bx - 1, Y - 7, 3, fl); ctx.fillStyle = '#ffe080'; ctx.fillRect(bx, Y - 7, 1, fl - 1);
        }
        if (!F.glide) {
          // combustivel
          const k = Math.max(0, F.fuel / JETPACK.fuel);
          ctx.fillStyle = '#000'; ctx.fillRect(X - 9, Y - 34, 19, 3);
          ctx.fillStyle = k > 0.5 ? '#60e060' : k > 0.2 ? '#f8d030' : (frameN % 10 < 5 ? '#f04030' : '#802010'); ctx.fillRect(X - 8, Y - 33, Math.round(17 * k), 1);
          // limite: a metade do mapa
          const mx = Math.round(W / 2 - cx);
          if (mx > -2 && mx < VW + 2) {
            ctx.fillStyle = 'rgba(255,80,80,.55)'; for (let y = (frameN >> 1) % 8; y < VH; y += 8) ctx.fillRect(mx, y, 1, 4);
          }
        }
      }
    }
    const D = w.dig;
    if (D) {
      const u = units[D.uid];
      if (u && u.alive) {
        const X = Math.round(u.x - cx), Y = Math.round(u.y - cy), f = u.facing, a = Math.sin((SHOVEL.frames - D.t) * 0.5);
        const hx = X + f * Math.round(6 + a * 2), hy = Y - 10 + Math.round(a * 3);
        // com sprite, a pa esta no braco do soldado; aqui so a terra voando
        if (spritesReady()) { if (frameN % 9 === 0 && !drawnTick) addSfx(sfxs, { seq: ['d-clods'], x: u.x + f * 8, y: u.y - 2, vx: f * rand(0.3, 0.9), vy: -1.6, grav: 0.12, life: 40, scale: 0.22, land: true }); return; }
        ctx.fillStyle = '#5a3a18'; for (let i = 0; i < 8; i++) ctx.fillRect(hx + f * Math.round(i * 0.6), hy + i, 1, 1);
        ctx.fillStyle = '#a8b0b8'; ctx.fillRect(hx + f * 5 - 2, hy + 7, 4, 3); ctx.fillStyle = '#30343a'; ctx.fillRect(hx + f * 5 - 2, hy + 10, 4, 1);
      }
    }
  }
  function drawTools(cx, cy) {
    const u = activeUnit(); if (!u || !u.alive || game.phase !== 'aim' || isCPU(game.cur)) return;
    const tr = game.trails && game.trails[game.cur];
    if (tr && !game.fired) {
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      if (tr.length === 4) { const L = Math.hypot(tr[2] - tr[0], tr[3] - tr[1]); for (let t = 0; t < L; t += 5) ctx.fillRect(Math.round(tr[0] + (tr[2] - tr[0]) * t / L - cx), Math.round(tr[1] + (tr[3] - tr[1]) * t / L - cy), 1, 1); }
      else for (let i = 0; i < tr.length; i += 6) ctx.fillRect(Math.round(tr[i] - cx), Math.round(tr[i + 1] - cy), 1, 1);
      if (tr.length >= 2) { const ex = tr[tr.length - 2], ey = tr[tr.length - 1]; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(Math.round(ex - cx) - 2, Math.round(ey - cy), 5, 1); ctx.fillRect(Math.round(ex - cx), Math.round(ey - cy) - 2, 1, 5); }
    }
  }
  function updateWeather() {
    if (game.weatherNow === 'chuva') for (const r of rain) { r.y += r.s; r.x += game.windVis * 1.5 - 0.6; if (r.y > VH) { r.y = -4; r.x = rand(-10, VW + 10); } if (r.x < -10) r.x = VW + 5; if (r.x > VW + 10) r.x = -5; }
  }
  function drawWeatherFront(cx, cy) {
    const wt = game.weatherNow;
    if (wt === 'chuva') { ctx.fillStyle = 'rgba(30,40,70,.22)'; ctx.fillRect(0, 0, VW, VH); ctx.strokeStyle = 'rgba(200,220,255,.55)'; ctx.beginPath(); for (const r of rain) { ctx.moveTo(r.x + .5, r.y); ctx.lineTo(r.x + .5 - game.windVis * 1.5 + 0.6, r.y - 4); } ctx.stroke(); }
    if (wt === 'noite') drawNight(cx, cy);
  }
  const dark = document.createElement('canvas'); dark.width = VW; dark.height = VH; const dctx = dark.getContext('2d');
  function lightAt(x, y, r, a) { const g = dctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a || 1})`); g.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = g; dctx.fillRect(x - r, y - r, r * 2, r * 2); }
  function drawNight(cx, cy) {
    dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, VW, VH); dctx.fillStyle = 'rgba(6,10,40,.8)'; dctx.fillRect(0, 0, VW, VH); dctx.globalCompositeOperation = 'destination-out';
    lightAt(VW - 40, 22, 30, 0.6);
    for (const u of units) { if (!u.alive || u.placed === false) continue; const X = u.x - cx, Y = u.y - 8 - cy; lightAt(X, Y, u.team === game.cur ? 40 : 16, u.team === game.cur ? 1 : 0.55); if (isMarked(u, 1 - u.team)) lightAt(X, Y, 30, 1); }
    for (const f of fires) lightAt(f.x - cx, f.y - 4 - cy, 24, 0.9); for (const f of flames) lightAt(f.x - cx, f.y - cy, 10, 0.6);
    for (const b of booms) lightAt(b.x - cx, b.y - cy, b.r * 4, 1); for (const p of projs) if (!(p.delay > 0)) lightAt(p.x - cx, p.y - cy, 18, 0.9);
    for (const s of structs) if (s.alive) lightAt(s.x - cx, s.y - 12 - cy, 8, 0.6);
    if (game.setup) lightAt(game.setup.hx - cx, game.setup.hy - cy, 40, 0.9);
    ctx.drawImage(dark, 0, 0);
  }
  function drawPreview(cx, cy) {
    const u = activeUnit(); if (!u || !u.alive || game.fired || isCPU(game.cur) || game.phase !== 'aim' || u.hidden) return;
    if (!units.some((e) => e.alive && isMarked(e, u.team))) return;
    if (u.inTank || !(u.role === 'grenade' || u.role === 'bazooka')) return;
    const pw = game.charging ? Math.max(0.15, game.power) : 0.7;
    const keepId = w.nextProjId;
    const p = coreMakeProj(w, w.units[u.id], ROLES[u.role].proj, u.facing, u.aim, pw, false);
    w.nextProjId = keepId;
    ctx.fillStyle = game.charging ? '#ff8080' : 'rgba(255,255,255,.7)';
    for (let k = 0; k < 260; k++) { const ev = coreStepProj(w, p, game.wind); if (k % 4 === 0) ctx.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 1, 1); if (ev) break; }
  }
  function drawStreaks(alphaMul) {
    const wv = Math.abs(game.windVis); const strength = 0.15 + wv * 0.85;
    for (let i = 0; i < streaks.length; i++) {
      const s = streaks[i]; if ((i % 2 === 0) !== (alphaMul > 0.5)) continue;
      const t = s.life / s.max, a = Math.sin(t * Math.PI) * alphaMul * strength; if (a <= 0.02) continue;
      ctx.globalAlpha = a; ctx.fillStyle = '#ffffff'; const len = Math.round(s.len * (0.5 + wv)); const X = Math.round(s.x), Y = Math.round(s.y);
      if (wv < 0.1) ctx.fillRect(X, Y, 1, 1); else { ctx.fillRect(game.windVis > 0 ? X - len : X, Y, len, 1); if (s.len > 6) ctx.fillRect(game.windVis > 0 ? X - len + 2 : X + 2, Y + 1, len - 4, 1); }
    }
    ctx.globalAlpha = 1;
  }
  function drawGrass(cx, cy) {
    const wv = game.windVis;
    for (const t of tufts) {
      const X = t.x - cx; if (X < -3 || X > VW + 3) continue; if (mat(t.x, t.y) !== GRASS || solid(t.x, t.y - 1)) continue;
      const sway = wv * 1.6 + Math.sin(frameN * 0.06 + t.x * 0.21) * (0.4 + Math.abs(wv) * 0.6); const Y = t.y - cy;
      if (spritesReady()) { if (t.x % 4 === 1) drawTuft(ctx, X, Y, t.k, sway); continue; }
      for (let i = 1; i <= t.h; i++) { const k = i / t.h; ctx.fillStyle = i === t.h ? (t.c ? '#b4e06a' : '#9ccc58') : '#5a9a34'; ctx.fillRect(Math.round(X + sway * k * k), Y - i, 1, 1); }
      if (t.c) { ctx.fillStyle = '#5a9a34'; ctx.fillRect(Math.round(X + 1 + sway * 0.3), Y - 1, 1, 1); }
    }
  }
  function drawFlag(f, cx, cy) {
    const sy = surfaceAt(f.x); if (sy >= WATER) return; const X = f.x - cx, Y = sy - cy; if (X < -20 || X > VW + 20) return;
    if (drawFlagSprite(ctx, X, Y, f.team, game.windVis, frameN)) return;
    ctx.fillStyle = '#5a4630'; ctx.fillRect(X, Y - 24, 1, 24); ctx.fillStyle = '#e0c060'; ctx.fillRect(X, Y - 25, 1, 1);
    const wv = game.windVis, dir = wv >= 0 ? 1 : -1, str = Math.min(1, Math.abs(wv) + 0.15); const P = PAL[f.team];
    for (let i = 1; i <= 10; i++) {
      const k = i / 10; const wave = Math.sin(frameN * (0.12 + str * 0.15) - i * 0.7) * (1 + k * 1.5) * str; const droop = (1 - str) * i * 0.9;
      const px = Math.round(X + dir * i * (0.35 + str * 0.65)), py = Math.round(Y - 23 + wave + droop);
      for (let j = 0; j < 6; j++) { ctx.fillStyle = j === 0 || j === 5 ? P.K : (j < 3 ? P.L : P.M); ctx.fillRect(px, py + j, 1, 1); }
      if (i === 4 || i === 5) { ctx.fillStyle = '#fff'; ctx.fillRect(px, py + 2, 1, 2); }
    }
  }
  function drawPlane(p, cx, cy) {
    const X = Math.round(p.x - cx), Y = Math.round(16 - cy * 0.6); const d = p.dir;
    // sombra no chao e porta aberta logo antes de soltar a carga
    const gy = surfaceAt(p.x); if (gy < WATER) drawPlaneShadow(ctx, X, gy - cy, d, frameN, 0.22);
    const dropping = p.drops && p.drops.some((q) => !q.done && (q.x - p.x) * d >= 0 && (q.x - p.x) * d < 26);
    if (drawPlaneSprite(ctx, X, Y, d, frameN, dropping ? 'drop' : 'fly')) return;
    ctx.save(); ctx.translate(X, Y); ctx.scale(d, 1);
    ctx.fillStyle = '#2e3626'; ctx.fillRect(-13, -3, 26, 7); ctx.fillStyle = '#7a8a5a'; ctx.fillRect(-12, -2, 24, 5); ctx.fillStyle = '#9aab74'; ctx.fillRect(-12, -2, 24, 1);
    ctx.fillStyle = '#2e3626'; ctx.fillRect(-4, 0, 11, 2); ctx.fillStyle = '#6a7a4a'; ctx.fillRect(-3, 0, 9, 1);
    ctx.fillStyle = '#2e3626'; ctx.fillRect(-14, -7, 4, 5); ctx.fillStyle = '#7a8a5a'; ctx.fillRect(-13, -6, 2, 4);
    ctx.fillStyle = '#88ccff'; ctx.fillRect(8, -2, 3, 2); ctx.fillStyle = '#d03030'; ctx.fillRect(-1, -1, 2, 2);
    ctx.fillStyle = frameN % 4 < 2 ? '#cccccc' : '#888888'; ctx.fillRect(13, -5 + (frameN % 3), 1, 9 - (frameN % 3) * 2);
    ctx.restore();
  }
  /**
   * Caca do ataque aereo do radio (F-35). `t`: com o missil ainda no caca, os
   * quadros que faltam para soltar; depois, os quadros desde que soltou.
   * Vem nivelado com o rastro, mergulha, abre o compartimento, solta e arremete
   * com pos-combustao e cone de vapor; passando pela antiaerea, solta flares.
   */
  function drawStrikeJet(x, d, cx, cy, loaded, t) {
    let yy = BOMBER_Y, pose, burner = 0, vapor = 0;
    if (loaded) pose = t > 30 ? 'level' : t > 14 ? 'dive' : t > 4 ? 'bay' : 'drop';
    else {
      pose = t < 8 ? 'dive' : t < 40 ? 'climb' : 'ascend';
      const up = Math.max(0, t - 8); yy -= up * 0.35 + up * up * 0.01;
      burner = t >= 8 ? 1 : 0; vapor = t >= 8 && t < 26 ? 1 - (t - 8) / 18 : 0;
    }
    const X = Math.round(x - cx), Y = Math.max(Math.round(yy - cy), -20); if (X < -50 || X > VW + 50) return true;
    const gy = surfaceAt(x); drawJetShadow(ctx, X, gy - cy, d, 0.3 * Math.max(0.35, 1 - (gy - yy) / 260));
    if (pose === 'level') drawContrail(ctx, X, Y + 1, d, 46, 0.55);
    if (!loaded && structs.some((s) => s.alive && Math.abs(s.x - x) < 90)) drawFlares(ctx, X, Y, d, frameN);
    if (!drawF35(ctx, pose, X, Y, d, frameN, { burner })) return false;
    if (vapor > 0) drawVaporCone(ctx, X, Y, d, vapor);
    return true;
  }
  function drawBomber(x, d, cx, cy, loaded, t) {
    if (drawStrikeJet(x, d, cx, cy, loaded, t)) return;
    const X = Math.round(x - cx), Y = Math.round(BOMBER_Y - cy); if (X < -40 || X > VW + 40) return;
    if (spritesReady()) {
      const YY = Math.max(Y, -20);
      // bomba pendurada ate soltar; depois de passar pelo antiaereo inimigo, sai pegando fogo
      if (loaded) drawProjSprite(ctx, 'bomb', X, YY + 6, d, 0.01, frameN);
      const hot = !loaded && structs.some((s) => s.alive && Math.abs(s.x - x) < 90);
      drawPlaneSprite(ctx, X, YY, d, frameN, hot ? 'burn' : 'fly', 1.1);
      return;
    }
    ctx.save(); ctx.translate(X, Math.max(Y, -20)); ctx.scale(d, 1);
    // fuselagem
    ctx.fillStyle = '#23291c'; ctx.fillRect(-18, -4, 36, 8); ctx.fillStyle = '#5c6b44'; ctx.fillRect(-17, -3, 34, 6); ctx.fillStyle = '#7d8e5c'; ctx.fillRect(-17, -3, 34, 1);
    ctx.fillStyle = '#23291c'; ctx.fillRect(16, -3, 4, 6); ctx.fillStyle = '#88ccff'; ctx.fillRect(13, -3, 4, 2);
    // asa e motores
    ctx.fillStyle = '#23291c'; ctx.fillRect(-6, -1, 16, 3); ctx.fillStyle = '#4a5838'; ctx.fillRect(-5, 0, 14, 1);
    ctx.fillStyle = '#23291c'; ctx.fillRect(-2, 2, 4, 3); ctx.fillRect(5, 2, 4, 3);
    ctx.fillStyle = frameN % 4 < 2 ? '#cccccc' : '#777777'; ctx.fillRect(2, 1 + (frameN % 3), 1, 6 - (frameN % 3) * 2); ctx.fillRect(9, 1 + (frameN % 3), 1, 6 - (frameN % 3) * 2);
    // cauda
    ctx.fillStyle = '#23291c'; ctx.fillRect(-19, -9, 5, 6); ctx.fillStyle = '#5c6b44'; ctx.fillRect(-18, -8, 3, 5);
    ctx.fillStyle = '#f0f0f0'; ctx.fillRect(-11, -2, 3, 3); ctx.fillStyle = '#d03030'; ctx.fillRect(-10, -1, 1, 1);
    // missil pendurado ate a hora de soltar
    if (loaded) { ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-4, 4, 9, 3); ctx.fillStyle = '#d03030'; ctx.fillRect(4, 4, 2, 3); ctx.fillStyle = '#888'; ctx.fillRect(-5, 4, 1, 3); }
    ctx.restore();
  }
  /** Colete salva-vidas laranja com faixa refletiva (o mesmo desenho vestido). */
  function vestShape(X, Y) {
    ctx.fillStyle = '#7a2e00'; ctx.fillRect(X - 4, Y - 7, 9, 8);
    ctx.fillStyle = '#ff7a1a'; ctx.fillRect(X - 3, Y - 6, 7, 6);
    ctx.fillStyle = '#ffb060'; ctx.fillRect(X - 3, Y - 6, 7, 1);
    ctx.fillStyle = '#7a2e00'; ctx.fillRect(X, Y - 7, 1, 3);
    ctx.fillStyle = '#f4f4f4'; ctx.fillRect(X - 3, Y - 3, 7, 1);
  }

  function drawVest(v, cx, cy) {
    const X = Math.round(v.x - cx); let Y = Math.round(v.y - cy); if (X < -20 || X > VW + 20) return;
    let wl = WATER; for (const p of ponds) if (v.x >= p.x0 && v.x <= p.x1 && p.level < wl) wl = p.level;
    const float = !v.para && v.y >= wl - 0.5;
    if (float) Y += Math.round(Math.sin(frameN * 0.08) * 1);
    if (v.para) {
      ctx.strokeStyle = '#e8e8e8'; ctx.beginPath(); ctx.moveTo(X - 3 + .5, Y - 7); ctx.lineTo(X - 7 + .5, Y - 16); ctx.moveTo(X + 3 + .5, Y - 7); ctx.lineTo(X + 7 + .5, Y - 16); ctx.stroke();
      for (let i = -8; i <= 8; i++) { const h = Math.round(Math.sqrt(64 - i * i) * 0.6); ctx.fillStyle = (Math.floor((i + 8) / 3) % 2) ? '#ffd040' : '#ff7a1a'; ctx.fillRect(X + i, Y - 17 - h, 1, h + 1); }
    }
    vestShape(X, Y + (float ? 2 : 0));
    if (!v.para && frameN % 50 < 25) drawNum('!', X, Y - 14, '#ff9a30');
  }

  /** Caca de brinquedo (cinza, faixa do time), virado para dir. */
  function jetSprite(X, Y, dir, team, ghost, parked) {
    ctx.save(); ctx.translate(X, Y); ctx.scale(dir, 1); if (ghost) ctx.globalAlpha = 0.4;
    const P = PAL[team], R = (x, y, w2, h2, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w2, h2); };
    // contorno
    R(-14, -6, 28, 6, '#2a2e36'); R(14, -5, 2, 4, '#2a2e36'); R(16, -4, 1, 2, '#2a2e36');
    R(-14, -13, 6, 8, '#2a2e36'); R(4, -9, 7, 4, '#2a2e36'); R(-5, -1, 12, 3, '#2a2e36'); R(-16, -3, 7, 3, '#2a2e36');
    // corpo, deriva, asa e profundor
    R(-13, -5, 27, 4, '#c4ccd6'); R(14, -4, 2, 2, '#c4ccd6'); R(-13, -5, 27, 1, '#e6ecf2');
    R(-13, -12, 4, 7, '#aab2bc'); R(-12, -12, 2, 1, P.L);
    R(-4, 0, 10, 1, '#8a929c'); R(-15, -2, 5, 1, '#8a929c');
    // cabine, faixa do time e bocal do motor
    R(5, -8, 5, 3, '#7ad0ff'); R(6, -8, 2, 1, '#e8f8ff');
    R(-7, -5, 4, 4, P.M); R(-13, -9, 4, 2, P.M);
    R(-14, -5, 1, 4, '#1c1c1c');
    if (parked) { R(-7, 0, 2, 2, '#1c1c1c'); R(8, 0, 2, 2, '#1c1c1c'); }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawJets(cx, cy) {
    if (!w.carrier) return;
    for (const team of [0, 1]) {
      const T = w.teams[team], n = T.jetParts || 0;
      if (T.jetAway || n <= 0) continue;
      const X = Math.round(CARRIER.jetX[team] - cx), Y = CARRIER.deck - 1 - cy, dir = team === 0 ? 1 : -1;
      // F-35 parado no convoo; incompleto, aparece avariado e meio apagado
      const art = drawF35(ctx, n < CARRIER.jetParts ? 'hit' : 'level', X, Y - 5, dir, 5, { alpha: n < CARRIER.jetParts ? 0.55 : 1 });
      if (!art) jetSprite(X, Y - 2, dir, team, n < CARRIER.jetParts, true);
      const ly = art ? Y - 18 : Y - 14;
      if (n < CARRIER.jetParts) drawNum(n + '/' + CARRIER.jetParts, X, ly, '#e8e8e8');
      else if ((T.jetCool || 0) > 0 && frameN % 40 < 20) drawNum('..', X, ly, '#ffd040');
    }
    for (const k of jetWrecks) drawJetWreck(ctx, Math.round(k.x - cx), CARRIER.deck - 1 - cy, k.dir, Math.min(1, k.t / 60));
    const J = w.jet;
    if (J) {
      const X = Math.round(J.x - cx);
      // corrida no convoo, subida, rasante, mergulho com o compartimento aberto,
      // missil e arremetida (a subida depois de soltar e so desenho)
      const onDeck = J.y >= CARRIER.deck - 5, climbing = !onDeck && J.y > CARRIER.deck - 42 + 0.5;
      const ahead = (J.tx - J.x) * J.dir;
      let pose = 'level', burner = 0, vapor = 0, yo = 0;
      if (onDeck) burner = Math.min(1, J.vx / 2.5);
      else if (climbing) { pose = 'climb'; burner = 1; }
      else if (!J.dropped) pose = ahead > 70 ? 'level' : ahead > 26 ? 'dive' : 'bay';
      else {
        const past = -ahead; pose = past < 12 ? 'dive' : past < 60 ? 'climb' : 'ascend';
        if (past >= 12) { burner = 1; const up = past - 12; yo = -(up * 0.25 + up * up * 0.004); }
        vapor = past >= 12 && past < 50 ? 1 - (past - 12) / 38 : 0;
      }
      const Y = Math.max(-20, Math.round(J.y - 4 + yo - cy));
      if (!onDeck) { const gy = surfaceAt(J.x); drawJetShadow(ctx, X, gy - cy, J.dir, 0.28); }
      if (pose === 'level' && !onDeck) drawContrail(ctx, X, Y + 1, J.dir, 40, 0.5);
      if (!onDeck && structs.some((s) => s.alive && s.team !== J.team && Math.abs(s.x - J.x) < 80)) drawFlares(ctx, X, Y, J.dir, frameN);
      if (drawF35(ctx, pose, X, Y, J.dir, frameN, { burner })) { if (vapor > 0) drawVaporCone(ctx, X, Y, J.dir, vapor); }
      else {
        const Y0 = Math.round(J.y - cy);
        ctx.fillStyle = frameN % 4 < 2 ? '#ffb040' : '#fff0a0'; ctx.fillRect(X - J.dir * 17 - (J.dir < 0 ? 0 : 3), Y0 - 4, 4, 2);
        jetSprite(X, Y0, J.dir, J.team, false, false);
      }
    }
  }

  function drawCrate(c, cx, cy) {
    const X = Math.round(c.x - cx), Y = Math.round(c.y - cy); if (X < -20 || X > VW + 20) return;
    if (c.gift && !c.para) {
      // presente embrulhado com laco
      ctx.fillStyle = '#20242a'; ctx.fillRect(X - 7, Y - 11, 15, 12); ctx.fillStyle = '#e04880'; ctx.fillRect(X - 6, Y - 10, 13, 10);
      ctx.fillStyle = '#f8e040'; ctx.fillRect(X - 1, Y - 10, 3, 10); ctx.fillRect(X - 6, Y - 6, 13, 2);
      ctx.fillRect(X - 4, Y - 14, 3, 3); ctx.fillRect(X + 2, Y - 14, 3, 3);
      if (frameN % 50 < 25) drawNum('?', X, Y - 20, '#ffe040');
      return;
    }
    if (c.para && drawParaCrate(ctx, X, Y)) return;
    if (c.type === 'gold' && frameN % 12 < 6 && spritesReady()) { ctx.fillStyle = '#fff6a0'; ctx.fillRect(X - 5 + ((frameN >> 2) % 10), Y - 8 + ((frameN >> 3) % 6), 1, 1); }
    if (c.para && !drawCanopy(ctx, X, Y - 6, -1, true)) {
      ctx.strokeStyle = '#e8e8e8'; ctx.beginPath(); ctx.moveTo(X - 3 + .5, Y - 6); ctx.lineTo(X - 6 + .5, Y - 14); ctx.moveTo(X + 3 + .5, Y - 6); ctx.lineTo(X + 6 + .5, Y - 14); ctx.stroke();
      for (let i = -7; i <= 7; i++) { const h = Math.round(Math.sqrt(49 - i * i) * 0.6); ctx.fillStyle = (Math.floor((i + 7) / 3) % 2) ? '#f0f0f0' : '#d04040'; ctx.fillRect(X + i, Y - 15 - h, 1, h + 1); }
    }
    if (drawCrateSprite(ctx, c.type, X, Y)) return;
    if (c.type === 'radio') {
      // radio de campanha com antena e bandeirinha do time
      const P = PAL[c.team || 0];
      ctx.fillStyle = '#1c2014'; ctx.fillRect(X - 5, Y - 7, 11, 8); ctx.fillStyle = P.M; ctx.fillRect(X - 4, Y - 6, 9, 6); ctx.fillStyle = P.L; ctx.fillRect(X - 4, Y - 6, 9, 1);
      ctx.fillStyle = '#202020'; ctx.fillRect(X - 3, Y - 4, 4, 3); ctx.fillStyle = frameN % 30 < 15 ? '#60ff60' : '#208020'; ctx.fillRect(X + 2, Y - 4, 2, 1);
      ctx.fillStyle = '#c0c0c0'; ctx.fillRect(X + 3, Y - 13, 1, 6); ctx.fillStyle = frameN % 40 < 20 ? '#ff4040' : '#ffd040'; ctx.fillRect(X + 3, Y - 14, 1, 1);
      if (!c.para && frameN % 50 < 25) drawNum('!', X, Y - 20, '#ffe040');
      return;
    }
    if (c.type === 'rope') {
      // rolo de barbante
      ctx.fillStyle = '#6a4a20'; ctx.fillRect(X - 4, Y - 7, 9, 8); ctx.fillStyle = '#dcc08a'; ctx.fillRect(X - 3, Y - 6, 7, 6);
      ctx.fillStyle = '#a07838'; ctx.fillRect(X - 3, Y - 4, 7, 1); ctx.fillRect(X - 3, Y - 2, 7, 1); ctx.fillStyle = '#5a3a18'; ctx.fillRect(X, Y - 4, 1, 1);
      if (!c.para && frameN % 50 < 25) drawNum('!', X, Y - 16, '#ffe0a0');
      return;
    }
    if (c.type === 'jetpack') {
      // mochila cinza com dois tanques vermelhos
      ctx.fillStyle = '#20242a'; ctx.fillRect(X - 5, Y - 9, 11, 10); ctx.fillStyle = '#7a828c'; ctx.fillRect(X - 4, Y - 8, 9, 8);
      ctx.fillStyle = '#d03030'; ctx.fillRect(X - 4, Y - 8, 3, 7); ctx.fillRect(X + 2, Y - 8, 3, 7); ctx.fillStyle = '#ff8a8a'; ctx.fillRect(X - 4, Y - 8, 1, 6); ctx.fillRect(X + 2, Y - 8, 1, 6);
      ctx.fillStyle = frameN % 10 < 5 ? '#ffd040' : '#ff7020'; ctx.fillRect(X - 3, Y + 1, 1, 1); ctx.fillRect(X + 3, Y + 1, 1, 1);
      if (!c.para && frameN % 50 < 25) drawNum('!', X, Y - 18, '#ffe040');
      return;
    }
    if (c.type === 'shovel') {
      // pa de cabo de madeira
      ctx.fillStyle = '#5a3a18'; ctx.fillRect(X - 1, Y - 13, 2, 9); ctx.fillStyle = '#a07040'; ctx.fillRect(X - 3, Y - 14, 6, 2);
      ctx.fillStyle = '#30343a'; ctx.fillRect(X - 3, Y - 5, 7, 6); ctx.fillStyle = '#a8b0b8'; ctx.fillRect(X - 2, Y - 5, 5, 4); ctx.fillStyle = '#e0e6ea'; ctx.fillRect(X - 2, Y - 5, 1, 3);
      if (!c.para && frameN % 50 < 25) drawNum('!', X, Y - 20, '#ffe040');
      return;
    }
    if (c.type === 'jetpart') {
      // caixa cinza com o desenho de um aviaozinho
      ctx.fillStyle = '#2c3038'; ctx.fillRect(X - 5, Y - 7, 11, 8); ctx.fillStyle = '#8a929c'; ctx.fillRect(X - 4, Y - 6, 9, 6);
      ctx.fillStyle = '#ffd040'; ctx.fillRect(X - 3, Y - 4, 7, 1); ctx.fillRect(X, Y - 6, 1, 5); ctx.fillRect(X - 1, Y - 2, 3, 1);
      if (!c.para && frameN % 50 < 25) drawNum('!', X, Y - 16, '#ffe040');
      return;
    }
    const look = c.type === 'trap' ? 'med' : c.type;
    ctx.fillStyle = '#3a2a14'; ctx.fillRect(X - 4, Y - 6, 9, 7);
    const body = look === 'parts' ? '#9aa4ae' : look === 'med' ? '#f4f4f4' : look === 'gold' ? (frameN % 20 < 10 ? '#ffd84a' : '#f0b820') : '#8a6a38';
    ctx.fillStyle = body; ctx.fillRect(X - 3, Y - 5, 7, 5);
    if (look === 'med') { ctx.fillStyle = '#e02828'; ctx.fillRect(X, Y - 5, 1, 5); ctx.fillRect(X - 2, Y - 3, 5, 1); }
    else if (look === 'ammo') { ctx.fillStyle = '#ffd040'; ctx.fillRect(X - 3, Y - 3, 7, 1); }
    else if (look === 'para') { ctx.fillStyle = '#e8e8e8'; ctx.fillRect(X - 1, Y - 5, 3, 2); ctx.fillRect(X, Y - 3, 1, 2); }
    else if (look === 'gold') { ctx.fillStyle = '#fff'; ctx.fillRect(X - 2, Y - 4, 1, 1); }
    else if (look === 'parts') { ctx.fillStyle = '#9aa4ae'; ctx.fillRect(X - 3, Y - 5, 7, 5); ctx.fillStyle = '#ffd040'; ctx.fillRect(X - 2, Y - 4, 1, 3); ctx.fillRect(X - 2, Y - 4, 3, 1); ctx.fillRect(X + 1, Y - 2, 2, 1); }
    if (c.type === 'trap' && frameN % 90 < 3) { ctx.fillStyle = '#ff0000'; ctx.fillRect(X + 3, Y - 1, 1, 1); }
  }
  function drawBall(b, cx, cy) {
    const X = Math.round(b.x - cx), Y = Math.round(b.y - cy); if (drawBallSprite(ctx, X, Y, b.rot, 4)) return; disk(X, Y, 4, '#202020'); disk(X, Y, 3, '#f8f8f8'); ctx.fillStyle = '#202020';
    for (let i = 0; i < 3; i++) { const a = b.rot + i * 2.1; ctx.fillRect(Math.round(X + Math.cos(a) * 2), Math.round(Y + Math.sin(a) * 2), 1, 1); } ctx.fillRect(X, Y, 1, 1);
  }
  function drawSprinkler(z, cx, cy) {
    const X = Math.round(z.sx - cx), Y = Math.round(surfaceAt(z.sx) - cy);
    if (!drawSprinklerSprite(ctx, X, Y, frameN)) { ctx.fillStyle = '#2a2a2a'; ctx.fillRect(X - 1, Y - 4, 3, 4); ctx.fillStyle = '#3080e0'; ctx.fillRect(X - 2, Y - 5, 5, 1); }
    ctx.fillStyle = 'rgba(120,180,255,.14)'; ctx.fillRect(Math.round(z.x0 - cx), Y - 30, z.x1 - z.x0, 30);
  }
  function drawHide(cx, cy) {
    const X = Math.round(hide.x - cx), Y = Math.round(hide.y - cy); if (X < -20 || X > VW + 20) return;
    if (!hide.alive && spritesReady()) { ctx.save(); ctx.translate(X, Y); drawCanSprite(ctx, 'crushed'); ctx.restore(); return; }
    if (!hide.alive) { ctx.fillStyle = '#5a6068'; ctx.fillRect(X - 7, Y - 3, 14, 3); ctx.fillStyle = '#8a929c'; ctx.fillRect(X - 5, Y - 4, 4, 1); ctx.fillRect(X + 2, Y - 5, 3, 2); return; }
    const tip = hide.lock > 0;
    ctx.save(); ctx.translate(X, Y + 1); if (tip) ctx.rotate(Math.PI / 2 * 0.9);
    const canSpr = drawCanSprite(ctx, hide.occ ? 'open' : 'closed');
    if (!canSpr) {
    const cols = ['#5a626c', '#7c858f', '#a8b2bc', '#c8d0d8', '#dfe6ec', '#c8d0d8', '#a8b2bc', '#9aa4ae', '#8a939d', '#7c858f', '#6a737c', '#5a626c', '#4c545c', '#3e454c'];
    for (let i = 0; i < 14; i++) { ctx.fillStyle = cols[i]; ctx.fillRect(-7 + i, -15, 1, 15); }
    ctx.fillStyle = '#c03030'; ctx.fillRect(-7, -10, 14, 5); ctx.fillStyle = '#f0f0f0'; ctx.fillRect(-4, -8, 5, 1); ctx.fillRect(1, -9, 1, 3);
    ctx.fillStyle = '#3e454c'; ctx.fillRect(-7, -16, 14, 1); ctx.fillRect(-7, -1, 14, 1);
    }
    if (hide.hp < 45 && !canSpr) { ctx.fillStyle = '#3e454c'; ctx.fillRect(-3, -13, 2, 2); ctx.fillRect(3, -4, 2, 1); }
    if (hide.occ) {
      const P = PAL[hide.occ.team]; ctx.fillStyle = P.K; ctx.fillRect(-4, -21, 8, 5); ctx.fillStyle = P.M; ctx.fillRect(-3, -20, 6, 3); ctx.fillStyle = P.L; ctx.fillRect(-3, -20, 2, 1);
      ctx.fillStyle = '#fff'; ctx.fillRect(-2, -17, 1, 1); ctx.fillRect(1, -17, 1, 1); if (!canSpr) { ctx.fillStyle = '#8a929c'; ctx.fillRect(-8, -23, 10, 2); }
    }
    else if (!canSpr) { ctx.fillStyle = '#8a929c'; ctx.fillRect(-7, -17, 14, 1); }
    ctx.restore();
    if (hide.occ) {
      ctx.fillStyle = '#000'; ctx.fillRect(X - 6, Y - 27, 13, 3); ctx.fillStyle = '#d8d8d8'; ctx.fillRect(X - 5, Y - 26, Math.max(1, Math.round(11 * hide.hp / 80)), 1);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = i < hide.turns ? '#ff6040' : '#60ff80'; ctx.fillRect(X - 4 + i * 3, Y - 30, 2, 2); }
    }
    else if (hide.lock <= 0 && frameN % 60 < 30) drawNum('?', X, Y - 24, '#ffe040');
  }
  // submarino de brinquedo: casco cinza-azulado, faixa do time dono, torre e periscopio
  function drawSub(t, cx, cy, under) {
    const X = Math.round(t.x - cx), Y = Math.round(t.y - cy); if (X < -40 || X > VW + 40) return;
    if (t.state === 'buried') {
      if (under) return;
      const P2 = PAL[t.owner >= 0 ? t.owner : 2];
      if (drawSubBuried(ctx, X, Y - 4, Math.round(surfaceAt(t.x) - cy), t.facing, t.owner, frameN)) {
        const sy = Math.round(surfaceAt(t.x) - cy), bob = Math.round(Math.abs(Math.sin(frameN * 0.1)) * 3);
        ctx.fillStyle = P2.L; ctx.fillRect(X - 2, sy - 20 - bob, 5, 1); ctx.fillRect(X - 1, sy - 19 - bob, 3, 1); ctx.fillRect(X, sy - 18 - bob, 1, 1);
        return;
      }
      // silhueta tracejada dentro da terra (raio-x) para saber onde cavar
      ctx.save(); ctx.globalAlpha = 0.75 + Math.sin(frameN * 0.08) * 0.25;
      const rows2 = [[-9, 9], [-12, 12], [-13, 13], [-13, 14], [-13, 14], [-12, 13], [-10, 11], [-7, 8]];
      rows2.forEach(([a, b], i) => { const y = Y - 8 + i; for (let x = a; x < b; x++) if ((x + i + (frameN >> 3)) % 2 === 0 || i === 0 || i === 7) { ctx.fillStyle = i === 4 ? P2.L : "#ffffff"; ctx.fillRect(X + x * t.facing, y, 1, 1); } });
      for (let y = -15; y < -8; y++) if ((y + (frameN >> 3)) % 2 === 0) { ctx.fillStyle = '#e8f0ff'; ctx.fillRect(X - 4 * t.facing, Y + y, 1, 1); ctx.fillRect(X + 4 * t.facing, Y + y, 1, 1); }
      ctx.restore();
      // periscopio na superficie, com luz piscando e setinha pulando
      const sy = Math.round(surfaceAt(t.x) - cy);
      ctx.fillStyle = '#2a3440'; ctx.fillRect(X - 1, sy - 10, 3, 10); ctx.fillStyle = '#8a9aaa'; ctx.fillRect(X, sy - 10, 1, 10);
      ctx.fillStyle = '#2a3440'; ctx.fillRect(t.facing > 0 ? X - 1 : X - 3, sy - 12, 5, 3);
      ctx.fillStyle = frameN % 40 < 20 ? '#ff4040' : '#ffd040'; ctx.fillRect(X + t.facing * 3, sy - 11, 1, 1);
      const bob = Math.round(Math.abs(Math.sin(frameN * 0.1)) * 3);
      ctx.fillStyle = P2.L; ctx.fillRect(X - 2, sy - 20 - bob, 5, 1); ctx.fillRect(X - 1, sy - 19 - bob, 3, 1); ctx.fillRect(X, sy - 18 - bob, 1, 1);
      return;
    }
    if (under) return;
    if (!drawSubSprite(ctx, X, Y, t.facing, t.owner, t.hp < t.max * 0.5, frameN, t.recoil, t.alive)) {
    const P = PAL[t.owner >= 0 ? t.owner : 2];
    ctx.save(); ctx.translate(X, Y); ctx.scale(t.facing, 1);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-13, 1, 27, 1);
    // casco arredondado
    const rows = [[-9, 9], [-12, 12], [-13, 13], [-13, 14], [-13, 14], [-12, 13], [-10, 11], [-7, 8]];
    rows.forEach(([a, b], i) => { const y = -8 + i; ctx.fillStyle = '#2a3440'; ctx.fillRect(a - 1, y, b - a + 2, 1); ctx.fillStyle = i < 2 ? '#a8b6c4' : i < 5 ? '#6f8193' : '#4d5d6d'; ctx.fillRect(a, y, b - a, 1); });
    // faixa do time e escotilhas
    ctx.fillStyle = P.M; ctx.fillRect(-12, -4, 25, 2); ctx.fillStyle = P.L; ctx.fillRect(-12, -4, 25, 1);
    for (const px of [-7, -2, 3]) { ctx.fillStyle = '#2a3440'; ctx.fillRect(px, -7, 3, 2); ctx.fillStyle = '#9fd8ff'; ctx.fillRect(px + 1, -7, 1, 1); }
    // torre, tubo de missil e periscopio
    ctx.fillStyle = '#2a3440'; ctx.fillRect(-4, -15, 9, 8); ctx.fillStyle = '#6f8193'; ctx.fillRect(-3, -14, 7, 6); ctx.fillStyle = '#a8b6c4'; ctx.fillRect(-3, -14, 7, 1);
    ctx.fillStyle = '#2a3440'; ctx.fillRect(1, -19, 1, 4); ctx.fillRect(1, -19, 3, 1);
    // missil pronto na torre
    if (t.ammo !== 0) { ctx.fillStyle = '#d03030'; ctx.fillRect(-2, -17, 2, 2); ctx.fillStyle = '#e8e8e8'; ctx.fillRect(-2, -16, 2, 1); }
    // helice
    ctx.fillStyle = frameN % 6 < 3 ? '#c8c8c8' : '#888'; ctx.fillRect(-15, -6, 1, 4); ctx.fillStyle = '#2a3440'; ctx.fillRect(-14, -5, 1, 2);
    ctx.restore();
    }
    // municao
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i < t.ammo ? '#ff6040' : 'rgba(0,0,0,.35)'; ctx.fillRect(X - 4 + i * 3, Y - 24, 2, 2); }
    if (t.hp < t.max) { ctx.fillStyle = '#000'; ctx.fillRect(X - 7, Y - 21, 15, 2); ctx.fillStyle = '#60e060'; ctx.fillRect(X - 7, Y - 21, Math.max(1, Math.round(15 * t.hp / t.max)), 2); }
  }
  function drawTank(t, cx, cy, under) {
    if (t.kind === 'sub') { drawSub(t, cx, cy, under); return; }
    if (!!under !== (t.state === 'buried')) return;
    const X = Math.round(t.x - cx), Y = Math.round(t.y - cy); if (X < -40 || X > VW + 40) return;
    const broken = t.state === 'broken'; const P = t.driver ? PAL[t.driver.team] : PAL[2];
    const C = (c) => (broken ? shadeHex(c, 0.6) : t.state === 'buried' ? shadeHex(c, 0.75) : c);
    if (t.state === 'buried' && drawTankBuried(ctx, X, Y, t.facing)) { const sy = surfaceAt(t.x) - cy; drawDigMarker(ctx, X, sy, frameN); drawNum('?', X + 6, sy - 16, '#ffe040'); return; }
    if (t.state !== 'buried') { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(X - 13, Y + 1, 27, 1); }
    else { ctx.fillStyle = game.theme === 'sand' ? '#7a6440' : '#3a2614'; ctx.fillRect(X - 13, Y - 15, 27, 17); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(X - 13, Y - 15, 27, 3); }
    if (t.state !== 'buried' && drawTankSprite(ctx, Object.assign({}, t, { driverTeam: t.driver ? t.driver.team : -1 }), X, Y, frameN)) {
      if (!t.alive) { if (frameN % 8 === 0 && !drawnTick) part(t.x, t.y - 10, game.windVis * 0.15, -0.4, [60, 60, 60], 60, -0.004, 3, 3); return; }
    } else {
    ctx.save(); ctx.translate(X, Y + 1); ctx.scale(t.facing, 1);
    if (!t.alive) { ctx.fillStyle = '#1e1e1e'; ctx.fillRect(-13, -6, 26, 6); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-9, -10, 16, 4); ctx.fillRect(-4, -13, 8, 3); gline(ctx, 4, -12, 0.9, 0.4, 0, 10, '#222', 2); ctx.restore(); if (frameN % 8 === 0 && !drawnTick) part(t.x, t.y - 10, game.windVis * 0.15, -0.4, [60, 60, 60], 60, -0.004, 3, 3); return; }
    const tr = Math.floor(t.tread * 2);
    ctx.fillStyle = '#141414'; ctx.fillRect(-13, -6, 26, 6); ctx.fillRect(-14, -5, 28, 4);
    ctx.fillStyle = '#3c3c3c'; ctx.fillRect(-12, -5, 24, 4);
    ctx.fillStyle = '#5a5a5a'; for (let i = -12; i < 12; i += 3) { ctx.fillRect(i + ((tr) % 3), -6, 1, 1); ctx.fillRect(i + ((3 - tr % 3) % 3), -1, 1, 1); }
    for (let i = 0; i < 5; i++) { const wx = -9 + i * 4.5; disk(wx, -3, 2, '#6e6e6e'); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(Math.round(wx), -3, 1, 1); ctx.fillStyle = '#9a9a9a'; ctx.fillRect(Math.round(wx) - 1, -4, 1, 1); }
    disk(12, -4, 2, '#505050'); disk(-12, -4, 2, '#505050');
    ctx.fillStyle = C(P.K); ctx.fillRect(-13, -12, 25, 6); ctx.fillRect(12, -10, 2, 4);
    ctx.fillStyle = C(P.M); ctx.fillRect(-12, -11, 23, 4); ctx.fillStyle = C(P.L); ctx.fillRect(-12, -11, 21, 1); ctx.fillStyle = C(P.D); ctx.fillRect(-12, -8, 23, 1);
    ctx.fillStyle = C(P.M); ctx.fillRect(11, -11, 1, 3); ctx.fillRect(12, -9, 1, 2);
    ctx.fillStyle = C(P.K); ctx.fillRect(-13, -8, 26, 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-6, -10, 3, 1); ctx.fillRect(-5, -11, 1, 3);
    ctx.fillStyle = C(P.D); ctx.fillRect(-11, -13, 4, 1); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(-14, -11, 2, 2);
    ctx.fillStyle = C(P.K); ctx.fillRect(-6, -17, 13, 6); ctx.fillRect(-5, -18, 10, 1);
    ctx.fillStyle = C(P.M); ctx.fillRect(-5, -16, 11, 4); ctx.fillStyle = C(P.L); ctx.fillRect(-5, -16, 9, 1); ctx.fillStyle = C(P.D); ctx.fillRect(-5, -13, 11, 1);
    const a = t.aim * Math.PI / 180; const dx = Math.cos(a), dy = -Math.sin(a); const rx = 5 - t.recoil * dx, ry = -14 - t.recoil * dy;
    gline(ctx, rx, ry, dx, dy, 0, 14, C(P.K), 2); gline(ctx, rx, ry, dx, dy, 1, 13, C(P.D), 1);
    ctx.fillStyle = C(P.K); ctx.fillRect(Math.round(rx + dx * 14) - 1, Math.round(ry + dy * 14) - 1, 3, 3);
    ctx.fillStyle = '#202020'; for (let i = 0; i < 9; i++) ctx.fillRect(Math.round(-4 + t.ant * (i / 9) * (i / 9) * 3), -18 - i, 1, 1);
    if (t.driver) { const D = PAL[t.driver.team]; ctx.fillStyle = D.K; ctx.fillRect(0, -22, 6, 4); ctx.fillStyle = D.M; ctx.fillRect(1, -21, 4, 3); ctx.fillStyle = D.H; ctx.fillRect(1, -21, 1, 1); ctx.fillStyle = C(P.D); ctx.fillRect(-1, -19, 8, 1); }
    else { ctx.fillStyle = C(P.D); ctx.fillRect(0, -19, 5, 1); ctx.fillStyle = C(P.K); ctx.fillRect(0, -20, 5, 1); }
    if (broken) { ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-2, -11, 3, 2); ctx.fillRect(7, -15, 2, 2); }
    ctx.restore();
    }
    if (t.state === 'buried') { const sy = surfaceAt(t.x) - cy; if (frameN % 50 < 30) { ctx.fillStyle = '#8a5a30'; ctx.fillRect(X - 1, sy - 12, 2, 8); ctx.fillStyle = '#b0b8c0'; ctx.fillRect(X - 3, sy - 6, 6, 4); } drawNum('?', X + 6, sy - 16, '#ffe040'); return; }
    ctx.fillStyle = '#000'; ctx.fillRect(X - 9, Y - 26, 19, 3); ctx.fillStyle = t.hp > 60 ? '#c0c8d0' : '#f05040'; ctx.fillRect(X - 8, Y - 25, Math.max(1, Math.round(17 * t.hp / t.max)), 1);
    if (broken) { for (let i = 0; i < 2; i++) { ctx.fillStyle = i < t.fix ? '#60ff80' : '#505050'; ctx.fillRect(X - 4 + i * 5, Y - 31, 4, 3); } if (!drawWrench(ctx, X + 10, Y - 33, frameN) && frameN % 60 < 35) { ctx.fillStyle = '#d0d0d0'; ctx.fillRect(X + 7, Y - 33, 5, 2); ctx.fillRect(X + 8, Y - 35, 1, 6); } }
    else if (!t.driver && frameN % 60 < 30) drawNum('+', X, Y - 32, '#60c0ff');
  }
  function shadeHex(h, k) { if (h[0] !== '#') return h; const n = parseInt(h.slice(1), 16); const r = (n >> 16) * k, g = ((n >> 8) & 255) * k, b = (n & 255) * k; const gr = (r + g + b) / 3; return `rgb(${(r + gr) / 2 | 0},${(g + gr) / 2 | 0},${(b + gr) / 2 | 0})`; }
  function drawAA(s, cx, cy) {
    const X = Math.round(s.x - cx), Y = Math.round(s.y - cy); if (X < -30 || X > VW + 30) return; const P = PAL[s.team];
    if (drawAASprite(ctx, s, X, Y, frameN)) {
      if (!s.alive) return;
      const alert2 = projs.some((p) => p.lock === s || (p.type === 'missile' && aaCovering(p.x, p.team) === s));
      ctx.fillStyle = (alert2 ? frameN % 8 < 4 : frameN % 60 < 6) ? '#ff2020' : '#701010'; ctx.fillRect(X + 4, Y - 12, 1, 1);
      ctx.fillStyle = '#000'; ctx.fillRect(X - 7, Y - 21, 15, 3); ctx.fillStyle = s.hp > 22 ? (s.team ? '#e8c070' : '#70e060') : '#f05040'; ctx.fillRect(X - 6, Y - 20, Math.max(1, Math.round(13 * s.hp / 45)), 1);
      return;
    }
    const bag = (x, y, c1, c2) => { ctx.fillStyle = '#4a3a1e'; ctx.fillRect(x, y, 7, 4); ctx.fillRect(x + 1, y - 1, 5, 1); ctx.fillStyle = c1; ctx.fillRect(x + 1, y, 5, 3); ctx.fillStyle = c2; ctx.fillRect(x + 1, y, 4, 1); ctx.fillStyle = '#4a3a1e'; ctx.fillRect(x + 3, y + 1, 1, 1); };
    const burnt = !s.alive; const c1 = burnt ? '#5a5040' : '#c8ac74', c2 = burnt ? '#6a6050' : '#e4cc98';
    bag(X - 11, Y - 3, c1, c2); bag(X - 4, Y - 3, c1, c2); bag(X + 4, Y - 3, c1, c2); bag(X - 9, Y - 7, c1, c2); bag(X + 3, Y - 7, c1, c2);
    if (!s.alive) { ctx.fillStyle = '#2a2a2a'; ctx.fillRect(X - 4, Y - 6, 9, 4); pline(X + 2, Y - 6, 0.9, -0.3, 0, 8, '#222', 1); ctx.fillStyle = frameN % 6 < 3 ? '#ff9020' : '#ffd040'; ctx.fillRect(X - 1 + (frameN >> 3) % 3, Y - 8, 2, 2); return; }
    ctx.fillStyle = '#2e333a'; ctx.fillRect(X - 5, Y - 7, 11, 3); ctx.fillStyle = '#5a626c'; ctx.fillRect(X - 4, Y - 7, 9, 1);
    ctx.fillStyle = P.D; ctx.fillRect(X - 3, Y - 11, 7, 4); ctx.fillStyle = P.M; ctx.fillRect(X - 2, Y - 11, 5, 1); ctx.fillStyle = P.K; ctx.fillRect(X - 3, Y - 11, 1, 4);
    const a = s.ang, c = Math.cos(a), sn = Math.sin(a), px = -sn, py = c; const rc = s.recoil;
    for (const off of [-1, 1]) { const bx = X + px * off, by = Y - 9 + py * off; pline(bx, by, c, sn, 1 - rc, 10 - rc, '#1e2226', 1); ctx.fillStyle = '#8a929c'; ctx.fillRect(Math.round(bx + c * (4 - rc)), Math.round(by + sn * (4 - rc)), 1, 1); }
    ctx.fillStyle = '#1e2226'; ctx.fillRect(X - 1, Y - 10, 3, 2);
    const rw = Math.round(Math.abs(Math.cos(frameN * 0.07)) * 3); const rX = X - 6, rY = Y - 14;
    ctx.fillStyle = '#3a3e44'; ctx.fillRect(rX, rY + 1, 1, 5); ctx.fillStyle = '#c8d0d8'; ctx.fillRect(rX - rw, rY, rw * 2 + 1, 1); ctx.fillRect(rX - Math.max(0, rw - 1), rY - 1, Math.max(1, rw * 2 - 1), 1);
    const alert = projs.some((p) => p.lock === s || (p.type === 'missile' && aaCovering(p.x, p.team) === s));
    ctx.fillStyle = (alert ? frameN % 8 < 4 : frameN % 60 < 6) ? '#ff2020' : '#701010'; ctx.fillRect(X + 4, Y - 12, 1, 1);
    ctx.fillStyle = '#000'; ctx.fillRect(X - 7, Y - 19, 15, 3); ctx.fillStyle = s.hp > 22 ? (s.team ? '#e8c070' : '#70e060') : '#f05040'; ctx.fillRect(X - 6, Y - 18, Math.max(1, Math.round(13 * s.hp / 45)), 1);
  }
  function drawLadders(cx, cy) {
    for (const l of w.ladders ?? []) {
      const X = Math.round(l.x - cx), Y = Math.round(l.y - cy);
      if (X < -10 || X > VW + 10 || drawLadder(ctx, X, Y, l.h)) continue;
      ctx.fillStyle = '#8a5a2a'; ctx.fillRect(X - 3, Y - l.h, 1, l.h + 1); ctx.fillRect(X + 2, Y - l.h, 1, l.h + 1);
      for (let k = 2; k < l.h; k += 4) ctx.fillRect(X - 2, Y - k, 4, 1);
    }
  }
  function drawProps(cx, cy) {
    for (const q of props) {
      if (!q.alive) continue; const X = Math.round(q.x - cx), Y = Math.round(q.y - cy); if (X < -20 || X > VW + 20) continue;
      if (!propHp.has(q)) propHp.set(q, q.hp);
      if (drawPropSprite(ctx, q.type, X, Y, q.h || 12, q.hp < propHp.get(q) * 0.5)) continue;
      if (q.type === 'bucket') { ctx.fillStyle = '#7a1a1a'; ctx.fillRect(X - 7, Y - 12, 14, 13); ctx.fillStyle = '#e04040'; ctx.fillRect(X - 6, Y - 11, 12, 11); ctx.fillStyle = '#ff8080'; ctx.fillRect(X - 5, Y - 11, 2, 10); ctx.fillStyle = '#b02828'; ctx.fillRect(X - 7, Y - 12, 14, 2); ctx.strokeStyle = '#ffd040'; ctx.beginPath(); ctx.arc(X + .5, Y - 12, 6, Math.PI, 0); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(X - 2, Y - 7, 4, 3); }
      else if (q.type === 'cone') { ctx.fillStyle = '#f07020'; for (let k = 0; k < 11; k++) ctx.fillRect(X - Math.round(k / 3), Y - 11 + k, 1 + 2 * Math.round(k / 3), 1); ctx.fillStyle = '#fff'; ctx.fillRect(X - 1, Y - 7, 3, 1); ctx.fillStyle = '#303030'; ctx.fillRect(X - 4, Y, 9, 1); }
      else if (q.type === 'castle') { ctx.fillStyle = '#c8a868'; ctx.fillRect(X - 9, Y - 11, 18, 12); ctx.fillRect(X - 9, Y - 15, 4, 4); ctx.fillRect(X + 5, Y - 15, 4, 4); ctx.fillRect(X - 2, Y - 17, 4, 6); ctx.fillStyle = '#806030'; ctx.fillRect(X - 1, Y - 5, 3, 6); }
      else if (q.type === 'barrel') { ctx.fillStyle = '#1a2a5a'; ctx.fillRect(X - 4, Y - 10, 8, 11); ctx.fillStyle = '#3a6ad0'; ctx.fillRect(X - 3, Y - 9, 6, 9); ctx.fillStyle = '#8ab0ff'; ctx.fillRect(X - 3, Y - 9, 1, 9); ctx.fillStyle = '#f0f0f0'; ctx.fillRect(X - 3, Y - 6, 6, 3); ctx.fillStyle = '#e04040'; ctx.fillRect(X - 1, Y - 6, 2, 3); ctx.fillStyle = '#ffd040'; ctx.fillRect(X + 1, Y - 10, 2, 2); ctx.fillRect(X + 2, Y - 8, 1, 1); }
      else { ctx.fillStyle = '#1a3a8a'; ctx.fillRect(X - 5, Y - 9, 10, 10); ctx.fillStyle = '#3a6ad0'; ctx.fillRect(X - 4, Y - 8, 8, 8); ctx.fillStyle = '#7aa0ff'; ctx.fillRect(X - 4, Y - 8, 8, 1); for (const o of [-3, 1]) { ctx.fillStyle = '#1a3a8a'; ctx.fillRect(X + o, Y - 11, 3, 2); ctx.fillStyle = '#7aa0ff'; ctx.fillRect(X + o, Y - 11, 2, 1); } }
    }
  }
  function drawFireStuff(cx, cy) {
    for (const f of fires) { const X = Math.round(f.x - cx), Y = Math.round(f.y - cy); if (X < -5 || X > VW + 5) continue; if (drawGroundFire(ctx, X, Y, frameN, Math.round(f.x) % 6)) continue; const h = 3 + ((frameN + f.x) % 5); ctx.fillStyle = '#ff6010'; ctx.fillRect(X - 1, Y - h, 3, h); ctx.fillStyle = '#ffd040'; ctx.fillRect(X, Y - h + 1, 1, h - 1); ctx.fillStyle = '#fff6c0'; if (frameN % 4 < 2) ctx.fillRect(X, Y - 2, 1, 1); }
    // jato do lanca-chamas saindo do bico enquanto as chamas novas saem
    for (const u of units) {
      if (u.role !== 'flamer' || !u.alive || !flames.some((f) => f.uid === u.id && f.life > 24)) continue;
      const m = muzzle(u, u.facing, u.aim, 8);
      drawFlameJet(ctx, m.x - cx, m.y - cy, Math.atan2(m.dy, m.dx), frameN, 26);
    }
    for (const f of flames) { const X = Math.round(f.x - cx), Y = Math.round(f.y - cy); const k = f.life / 32; ctx.fillStyle = k > 0.7 ? '#fff6c0' : k > 0.4 ? '#ffc040' : '#ff5010'; const s = k > 0.5 ? 2 : 3; ctx.fillRect(X - 1, Y - 1, s, s); }
  }
  function drawUnit(u, cx, cy) {
    if (u.drowned || u.inTank || u.hidden || u.placed === false) return;
    const hop = u.moving ? Math.round(Math.abs(Math.sin(u.hop)) * 2) : 0;
    const X = Math.round(u.x - cx), Y = Math.round(u.y - cy) - hop; if (X < -30 || X > VW + 30) return;
    // paraquedista de fuzil: o desenho ja vem com o velame e o soldado juntos
    const paraWhole = u.para && u.alive && u.role === 'rifle' && drawParaSoldier(ctx, X, Y, u.team);
    if (u.para && u.alive && !paraWhole && !drawCanopy(ctx, X, Y - 16, u.team)) {
      ctx.strokeStyle = '#e8e8e8'; ctx.beginPath(); ctx.moveTo(X - 3 + .5, Y - 14); ctx.lineTo(X - 8 + .5, Y - 26); ctx.moveTo(X + 3 + .5, Y - 14); ctx.lineTo(X + 8 + .5, Y - 26); ctx.stroke();
      const P = PAL[u.team]; for (let i = -10; i <= 10; i++) { const h = Math.round(Math.sqrt(100 - i * i) * 0.55); ctx.fillStyle = (Math.floor((i + 10) / 4) % 2) ? P.L : P.M; ctx.fillRect(X + i, Y - 27 - h, 1, h + 1); } ctx.fillStyle = PAL[u.team].K; ctx.fillRect(X - 10, Y - 27, 21, 1);
    }
    if (!u.alive && u.melted && !ROLES[u.role].vehicle && drawMelt(ctx, X, Y, u.team)) return;
    // poeira do pouso atras do soldado (o desenho do soldado continua o mesmo)
    if (u.alive && (u.landT ?? 99) < 16 && !ROLES[u.role].vehicle) drawLandDust(ctx, X, Y, u.landT, u.team, u.facing);
    if (!paraWhole) {
    composeUnit(u);
    let img = u.c; if (u.burn > 0 && u.alive && frameN % 10 < 5) { u.wg.clearRect(0, 0, 80, 64); u.wg.drawImage(u.c, 0, 0); u.wg.globalCompositeOperation = 'source-atop'; u.wg.fillStyle = 'rgba(255,120,30,.45)'; u.wg.fillRect(0, 0, 80, 64); u.wg.globalCompositeOperation = 'source-over'; img = u.w; }
    if (u.flash > 0 && frameN % 6 < 3) { u.wg.clearRect(0, 0, 80, 64); u.wg.drawImage(u.c, 0, 0); u.wg.globalCompositeOperation = 'source-in'; u.wg.fillStyle = '#fff'; u.wg.fillRect(0, 0, 80, 64); u.wg.globalCompositeOperation = 'source-over'; img = u.w; }
    if (!u.alive && u.melted && !ROLES[u.role].vehicle) { const P = PAL[u.team]; ell(X, Y, 7, 2, P.K); ell(X, Y, 6, 1, P.M); ctx.fillStyle = P.L; ctx.fillRect(X - 4, Y - 1, 3, 1); ell(X + 3, Y - 2, 3, 2, P.D); ctx.fillStyle = P.K; ctx.fillRect(X + 1, Y - 3, 4, 1); return; }
    let rot = u.tilt + (u.rotS || 0); let teeter = false;
    if (u.alive && u.grounded && !u.moving && !ROLES[u.role].vehicle && !u.para) { const l = solid(u.x - 2, u.y + 1), r = solid(u.x + 2, u.y + 1); if (l !== r && !solid(u.x + (l ? 3 : -3), u.y + 3)) { teeter = true; rot += Math.sin(frameN * 0.25) * 0.14 * (l ? 1 : -1); } }
    if (!u.alive && !ROLES[u.role].vehicle) { const k = Math.min(1, u.deadT / 22); rot = -(Math.PI / 2) * (k * k * (3 - 2 * k)); }
    if (!u.alive && ROLES[u.role].vehicle && u.role !== 'sub' && (u.deadT ?? 0) < 900) { drawGroundFire(ctx, X - 4, Y, frameN, u.id, 0.4); drawGroundFire(ctx, X + 6, Y, frameN, u.id + 3, 0.32); if (frameN % 45 === u.id % 45) addSfx(sfxs, { seq: ['smoke-col'], x: u.x, y: u.y - 4, vy: -0.25, life: 80, anchor: 'b', scale: 0.4 }); }
    if (!u.alive && ROLES[u.role].vehicle) { ctx.globalAlpha = 0.6; ctx.filter = 'grayscale(1) brightness(.5)'; }
    ctx.save(); ctx.translate(X, Y + 1); ctx.scale(u.facing, 1); if (rot) ctx.rotate(rot);
    if (!u.alive) ctx.globalAlpha = Math.min(ctx.globalAlpha, 0.85); ctx.drawImage(img, -20, -26, 40, 32); ctx.restore(); ctx.globalAlpha = 1; ctx.filter = 'none';
    if (teeter && frameN % 50 < 30) { ctx.fillStyle = '#8ad0ff'; ctx.fillRect(X + u.facing * 5, Y - 19, 1, 2); ctx.fillRect(X + u.facing * 5 - 1, Y - 17, 3, 1); }
    }
    if (!u.alive) return;
    if (u.vest && !ROLES[u.role].vehicle) { const ty = Y + 1; ctx.fillStyle = '#7a2e00'; ctx.fillRect(X - 3, ty - 12, 7, 7); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(X - 2, ty - 11, 5, 5); ctx.fillStyle = '#ffb060'; ctx.fillRect(X - 2, ty - 11, 5, 1); ctx.fillStyle = '#f4f4f4'; ctx.fillRect(X - 2, ty - 8, 5, 1); }
    if (u.vip) { ctx.fillStyle = '#ffd040'; const cyy = (ROLES[u.role].vehicle ? Y - HH(u) - 6 : Y - 23) - 5; ctx.fillRect(X - 3, cyy, 7, 2); ctx.fillRect(X - 3, cyy - 2, 1, 2); ctx.fillRect(X, cyy - 3, 1, 3); ctx.fillRect(X + 3, cyy - 2, 1, 2); }
    if (u.burn > 0) { if (drawGroundFire(ctx, X, Y - 5, frameN, u.id % 6, 0.22)) { /* fogo desenhado */ } else if (frameN % 4 < 2) { ctx.fillStyle = '#ff7020'; ctx.fillRect(X - 2 + (frameN >> 2) % 3, Y - 17, 2, 3); ctx.fillStyle = '#ffd040'; ctx.fillRect(X + 1, Y - 12, 1, 2); } if (frameN % 12 === 0 && !drawnTick) part(u.x, u.y - 16, game.windVis * 0.1, -0.4, [90, 90, 90], 40, -0.004, 2, 3); }
    if (u.gold && frameN % 12 < 6) { ctx.fillStyle = '#ffe040'; ctx.fillRect(X + rand(-5, 5) | 0, Y - rand(2, 18) | 0, 1, 1); }
    if (u.guard) {
      const m = muzzle(u, u.guard.facing, u.guard.aim, 12); const mx = m.x - cx, my = m.y - cy - hop;
      for (const s of [-15, 15]) { const d = aimDir(u.guard.facing, u.guard.aim + s); ctx.fillStyle = 'rgba(255,80,80,.55)'; for (let t = 4; t < 70; t += 4) ctx.fillRect(Math.round(mx + d.dx * t), Math.round(my + d.dy * t), 1, 1); }
      if (!drawEye(ctx, X, Y - 30, (frameN + u.id * 37) % 120 > 7)) { ctx.fillStyle = '#fff'; ctx.fillRect(X - 3, Y - 32, 7, 4); ctx.fillStyle = '#202020'; const ex = Math.round(Math.sin(frameN * 0.05) * 1.5); ctx.fillRect(X - 1 + ex, Y - 31, 3, 2); ctx.fillStyle = '#d03030'; ctx.fillRect(X + ex, Y - 31, 1, 1); }
    }
    if (u.markTeam >= 0 && isMarked(u, u.markTeam) && !drawMarkSprite(ctx, X, Y - 9, frameN)) {
      const r = 11 + ((frameN >> 3) % 2); ctx.fillStyle = '#ff3030';
      for (const [sx2, sy2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = X + sx2 * r, py = Y - 8 + sy2 * r; ctx.fillRect(px - (sx2 > 0 ? 2 : 0), py, 3, 1); ctx.fillRect(px, py - (sy2 > 0 ? 2 : 0), 1, 3); }
    }
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(X - 5, Y + 1 + hop, 11, 1);
    if (u.bubble > 0) { const bx = X + u.facing * 6, by = Y - 30; ctx.fillStyle = '#fff'; ctx.fillRect(bx - 3, by - 4, 7, 8); ctx.fillRect(bx - 4, by - 3, 9, 6); ctx.fillRect(bx - u.facing * 2, by + 4, 2, 2); ctx.fillStyle = '#e02020'; ctx.fillRect(bx, by - 2, 1, 3); ctx.fillRect(bx, by + 2, 1, 1); }
    if (u.cheer > 0 && frameN % 20 < 10) { ctx.fillStyle = '#ffe040'; ctx.fillRect(X - 1, Y - 30, 1, 1); ctx.fillRect(X + 2, Y - 32, 1, 1); ctx.fillRect(X + 4, Y - 29, 1, 1); }
    if (u.anim && u.anim.type === 'call') { const k = (frameN >> 3) % 3; ctx.strokeStyle = '#ffe040'; for (let i = 0; i <= k; i++) { ctx.beginPath(); ctx.arc(X - u.facing * 7 + .5, Y - 25 + .5, 2 + i * 2, -Math.PI * 0.8, -Math.PI * 0.2); ctx.stroke(); } }
    const hbY = ROLES[u.role].vehicle ? Y - HH(u) - 6 : Y - 23; ctx.fillStyle = '#000'; ctx.fillRect(X - 6, hbY, 13, 3); ctx.fillStyle = u.hp > u.max * 0.5 ? (u.team ? '#e8c070' : '#70e060') : u.hp > u.max * 0.2 ? '#f8c030' : '#f05040'; ctx.fillRect(X - 5, hbY + 1, Math.max(1, Math.round(11 * u.hp / u.max)), 1);
    const act = activeUnit() === u && (game.phase === 'aim' || game.phase === 'intro');
    if (act) {
      const b = Math.round(Math.sin(frameN / 8) * 2); if (!drawArrow(ctx, X, Y - 26 + b)) { ctx.fillStyle = '#ff3030'; ctx.fillRect(X - 2, Y - 30 + b, 5, 1); ctx.fillRect(X - 1, Y - 29 + b, 3, 1); ctx.fillRect(X, Y - 28 + b, 1, 1); }
      if (u.role !== 'radio' && u.role !== 'engineer' && !game.fired && !game.paraMode) { const wob = game.shaken ? Math.sin(frameN * 0.3) * 4 : 0; const m = muzzle(u, u.facing, u.aim + wob, 24); const c1 = Math.round(m.x - cx), c2 = Math.round(m.y - cy) - hop; const m0 = muzzle(u, u.facing, u.aim + wob, 8); drawAimReticle(ctx, c1, c2, frameN, m0.x - cx, m0.y - cy - hop); }
      if (u.role === 'sniper' && !game.fired && !isCPU(game.cur)) {
        const m = muzzle(u, u.facing, u.aim, 16); const h = raycast(m.x, m.y, m.dx, m.dy, 430, u.id); ctx.fillStyle = 'rgba(255,40,40,.7)'; const L = Math.hypot(h.x - m.x, h.y - m.y);
        for (let t = 0; t < L; t += 3) ctx.fillRect(Math.round(m.x + m.dx * t - cx), Math.round(m.y + m.dy * t - cy), 1, 1); ctx.fillStyle = '#ff2020'; ctx.fillRect(Math.round(h.x - cx) - 1, Math.round(h.y - cy) - 1, 2, 2);
      }
      if (u.role === 'engineer' && !game.fired && !isCPU(game.cur)) {
        const b2 = BP[u.bp];
        if (b2 === 'sand' && drawBuildGhost(ctx, 'sand', Math.round(u.x + u.facing * 9 - cx), Y, u.facing, u.team, frameN % 20 < 10 ? 0.75 : 0.5)) { /* sacos de areia */ }
        else if (b2 === 'sand') { const x0 = Math.round(u.x + u.facing * 7 - cx); ctx.fillStyle = 'rgba(200,170,110,.45)'; ctx.fillRect(u.facing > 0 ? x0 : x0 - 3, Y - 15, 4, 15); }
        else if (b2 === 'ladder' || b2 === 'bridge') { const gx = Math.round(u.x + u.facing * (b2 === 'ladder' ? 8 : 6) - cx); if (!drawBuildGhost(ctx, b2, gx, b2 === 'bridge' ? Y + 1 : Y, u.facing, u.team, frameN % 20 < 10 ? 0.75 : 0.45)) { ctx.fillStyle = 'rgba(200,150,90,.6)'; if (b2 === 'ladder') ctx.fillRect(gx - 2, Y - 16, 4, 16); else ctx.fillRect(u.facing > 0 ? gx : gx - 24, Y + 1, 24, 3); } }
        else if (b2 === 'hedgehog') { const hx = Math.round(u.x + u.facing * 13 - cx); if (!drawBuildGhost(ctx, 'hedgehog', hx, Math.round(groundBelow(u.x + u.facing * 13, u.y - 18) - cy), u.facing, u.team, frameN % 20 < 10 ? 0.75 : 0.45)) { ctx.strokeStyle = 'rgba(160,170,180,.8)'; ctx.beginPath(); ctx.moveTo(hx - 6, Y - 10); ctx.lineTo(hx + 6, Y); ctx.moveTo(hx + 6, Y - 10); ctx.lineTo(hx - 6, Y); ctx.stroke(); } }
        else {
          const sp = b2 === 'sub' ? subSpot(u) : launcherSpot(u);
          if (sp && drawBuildGhost(ctx, b2, Math.round(sp.x - cx), Math.round(sp.y - cy), u.facing, u.team, frameN % 20 < 10 ? 0.7 : 0.45)) drawNum('+', Math.round(sp.x - cx), Math.round(sp.y - cy) - 20, '#80e0ff');
          else if (sp) { const sx2 = Math.round(sp.x - cx), sy2 = Math.round(sp.y - cy); ctx.strokeStyle = frameN % 20 < 10 ? 'rgba(120,220,255,.9)' : 'rgba(255,255,255,.6)'; ctx.strokeRect(sx2 - 9.5, sy2 - HH({ hh: b2 === 'sub' ? 11 : 12 }) + .5, 19, b2 === 'sub' ? 11 : 12); drawNum('+', sx2, sy2 - 20, '#80e0ff'); }
          else { ctx.fillStyle = '#ff4040'; ctx.fillRect(X + u.facing * 10 - 2, Y - 10, 5, 1); ctx.fillRect(X + u.facing * 10, Y - 12, 1, 5); }
        }
      }
      // barra de forca do disparo (segurando A)
      if (game.charging && ROLES[u.role].charge && !drawPowBar(X, Y - 39)) { ctx.fillStyle = '#000'; ctx.fillRect(X - 10, Y - 37, 21, 4); const wd = Math.round(19 * game.power); for (let i = 0; i < wd; i++) { ctx.fillStyle = i < 7 ? '#60e060' : i < 13 ? '#f8d030' : '#f04030'; ctx.fillRect(X - 9 + i, Y - 36, 1, 2); } }
      if (!isCPU(game.cur) && !game.fired) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(X - 8, Y + 3, 17, 2); ctx.fillStyle = '#60c0ff'; ctx.fillRect(X - 8, Y + 3, Math.round(17 * Math.min(1, game.fuel / FUEL)), 2); if (game.fuel > FUEL) { ctx.fillStyle = '#ffe040'; ctx.fillRect(X - 8, Y + 5, Math.round(17 * (game.fuel - FUEL) / FUEL), 1); drawHeart(ctx, X + 13, Y + 4, frameN); } }
    }
  }
  // barra de forca desenhada (folha interface2): a rampa acende ate a forca atual
  function drawPowBar(X, Y) {
    if (!spritesReady()) return false;
    const pw = 23, x0 = X - 11;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x0 - 1, Y - 1, pw + 2, 8);
    ctx.save(); ctx.globalAlpha = 0.3; drawSprite(ctx, 'pow-bar', x0, Y, { ax: 0, ay: 0 }); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(x0, Y - 1, Math.max(0.5, pw * game.power), 8); ctx.clip(); drawSprite(ctx, 'pow-bar', x0, Y, { ax: 0, ay: 0 }); ctx.restore();
    return true;
  }
  function drawTankHUD(cx, cy) {
    const u = activeUnit(); if (!u || !u.inTank || game.fired || game.phase !== 'aim') return; const t = u.inTank; const m = tankMuzzle(t); const X = Math.round(t.x - cx), Y = Math.round(t.y - cy);
    const c1 = Math.round(m.x + m.dx * 18 - cx), c2 = Math.round(m.y + m.dy * 18 - cy); ctx.fillStyle = '#ff2020';
    drawAimReticle(ctx, c1, c2, frameN, m.x - cx, m.y - cy);
    const b = Math.round(Math.sin(frameN / 8) * 2); if (!drawArrow(ctx, X, Y - 34 + b)) { ctx.fillStyle = '#ff2020'; ctx.fillRect(X - 2, Y - 38 + b, 5, 1); ctx.fillRect(X - 1, Y - 37 + b, 3, 1); ctx.fillRect(X, Y - 36 + b, 1, 1); }
    if (game.charging && !drawPowBar(X, Y - 46)) { ctx.fillStyle = '#000'; ctx.fillRect(X - 10, Y - 44, 21, 4); const wd = Math.round(19 * game.power); for (let i = 0; i < wd; i++) { ctx.fillStyle = i < 7 ? '#60e060' : i < 13 ? '#f8d030' : '#f04030'; ctx.fillRect(X - 9 + i, Y - 43, 1, 2); } }
    if (!isCPU(game.cur)) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(X - 8, Y + 3, 17, 2); ctx.fillStyle = '#60c0ff'; ctx.fillRect(X - 8, Y + 3, Math.round(17 * Math.min(1, game.fuel / FUEL)), 2); }
  }
  function drawMini(cx, cy) {
    if (miniDirty) {
      miniDirty = false; mctx.clearRect(0, 0, 64, 28); mctx.fillStyle = 'rgba(20,40,60,.55)'; mctx.fillRect(0, 0, 64, 28);
      for (let y = 0; y < 28; y++) for (let x = 0; x < 64; x++) { const m = mat(x * 8 + 4, y * 8 + 4); if (m) { mctx.fillStyle = m === STEEL ? '#c0c8d0' : m === SAND ? '#d8c088' : '#a07850'; mctx.fillRect(x, y, 1, 1); } }
    }
    const ox = VW - 66, oy = 2; ctx.fillStyle = '#000'; ctx.fillRect(ox - 1, oy - 1, 66, 30); ctx.drawImage(mini, ox, oy);
    // moldura desenhada (folha interface2), esticada em nove partes
    drawNineSlice(ctx, 'mini-frame', ox - 3, oy - 3, 70, 34, 7);
    ctx.fillStyle = 'rgba(58,112,200,.8)'; ctx.fillRect(ox, oy + Math.round(WATER / 8), 64, 28 - Math.round(WATER / 8));
    for (const u of units) if (u.alive && !u.hidden) { ctx.fillStyle = u.team ? '#ffd27a' : '#7dff6a'; ctx.fillRect(ox + Math.round(u.x / 8), oy + Math.round(u.y / 8) - 2, 1, 2); }
    for (const s of structs) if (s.alive) { ctx.fillStyle = frameN % 30 < 15 ? '#ff4040' : '#ffffff'; ctx.fillRect(ox + Math.round(s.x / 8), oy + Math.round(s.y / 8) - 1, 1, 1); }
    for (const c of crates) { ctx.fillStyle = '#ffe040'; ctx.fillRect(ox + Math.round(c.x / 8), oy + Math.round(c.y / 8) - 1, 1, 1); }
    for (const t of tanks) if (t.alive && t.kind === 'sub') { ctx.fillStyle = frameN % 40 < 20 ? '#60e0ff' : (t.owner ? '#ffd27a' : '#7dff6a'); ctx.fillRect(ox + Math.round(t.x / 8) - 1, oy + Math.round(t.y / 8) - 1, 3, 1); }
    if (hide && hide.alive) { ctx.fillStyle = '#ffffff'; ctx.fillRect(ox + Math.round(hide.x / 8) - 1, oy + Math.round(hide.y / 8) - 2, 2, 2); }
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.strokeRect(ox + cx / 8 + .5, oy + cy / 8 + .5, VW / 8, VH / 8);
  }
  function blit() {
    const z = cam.zoom;
    if (z > 1.003) { const sw = VW / z, sh = VH / z; const sx = clamp(cam.zx - sw / 2, 0, VW - sw), sy = clamp(cam.zy - sh / 2, 0, VH - sh); outCtx.drawImage(scene, sx * SCALE, sy * SCALE, sw * SCALE, sh * SCALE, 0, 0, VW * SCALE, VH * SCALE); }
    else outCtx.drawImage(scene, 0, 0);
  }

  // ===================== DIALOGO (briefing dentro do palco) =====================
  let dlg = null;
  function startDialog(lines, done) { dlg = { lines, i: 0, c: 0, done }; dialogEl.style.display = 'block'; }
  function advanceDialog() {
    if (!dlg) return; deps.audio.play('blip', 0); const L = dlg.lines[dlg.i][1]; if (dlg.c < L.length) { dlg.c = L.length; return; }
    dlg.i++; dlg.c = 0; if (dlg.i >= dlg.lines.length) { dialogEl.style.display = 'none'; const d = dlg.done; dlg = null; d(); }
  }
  const onDialogDown = (e) => { e.stopPropagation(); advanceDialog(); };
  dialogEl.addEventListener('pointerdown', onDialogDown);
  function dialogTick() {
    if (!dlg) return; const [who, L] = dlg.lines[dlg.i];
    if (dlg.c < L.length && frameN % 2 === 0) { dlg.c++; if (dlg.c % 3 === 0) deps.audio.play('type', 0); }
    dtext.innerHTML = `<span class="who">${who}:</span> ` + L.slice(0, dlg.c);
  }

  // ===================== UPDATE (lado cosmetico) =====================
  let drawnTick = false;
  let overHandled = false;
  let vibeMs = 0;
  function applyEvent(ev) {
    switch (ev.kind) {
      case 'sfx': deps.audio.play(ev.name, ev.arg ?? 0); break;
      case 'banner': deps.onBanner(ev.text); break;
      case 'shake': cam.shake = Math.max(cam.shake, ev.amount); break;
      case 'zoom': punch(ev.x, ev.y, ev.z); break;
      case 'focus': cam.focus = { x: ev.x, y: ev.y, t: ev.t }; break;
      case 'vibrate': vibeMs = Math.max(vibeMs, ev.ms); break;
      case 'kid': kidSay(ev.text); break;
      case 'mood': kidMood(ev.mood, ev.t); if (ev.mood === 'happy' && !thumbFx && !handFx && w.phase !== 'setup' && Math.random() < 0.5) thumbFx = { t: 0, x: VW * (Math.random() < 0.5 ? 0.22 : 0.78) }; break;
      case 'brief':
        setTimeout(() => {
          if (deps.brief && deps.brief.length) startDialog(deps.brief, () => startTurn(w));
          else startTurn(w);
        }, 0);
        break;
      case 'over': onOver(ev.result); break;
      case 'hose': handFx = { type: 'hose', t: 0 }; kidSay('HORA DA ENCHENTE!!'); kidMood('happy', 200); deps.audio.play('splash', 0); break;
      default: break;
    }
  }
  function onOver(res) {
    if (overHandled) return; overHandled = true;
    const winTeam = res === 'win' ? 0 : res === 'lose' ? 1 : null;
    const cands = winTeam == null ? [] : w.units.filter((u) => u.team === winTeam && u.alive && !u.hidden && u.inTank < 0 && !ROLES[u.role].vehicle);
    const show = () => setTimeout(() => {
      if (!cands.length) deps.audio.play(w.matchKind === 'hot' || res === 'win' ? 'winJingle' : 'loseJingle', 0);
      deps.onOver(res);
    }, 400);
    if (cands.length) {
      const u = cands.sort((a, b) => b.hp - a.hp)[0];
      setTimeout(() => { cam.focus = { x: u.x, y: u.y, t: 200 }; sync(); startWinFx(u.id, show); }, 900);
    } else setTimeout(show, 1000);
  }
  function surfBelow(x, y, lim) { for (let yy = Math.round(y); yy < y + lim && yy < H; yy++) if (solid(x, yy)) return yy; return null; }
  /** Efeitos desenhados que nascem do que aconteceu neste quadro (so com o atlas). */
  function spriteEvents() {
    if (!spritesReady()) return;
    stepSfx(sfxs, solid);
    for (let i = decals.length - 1; i >= 0; i--) if (--decals[i].life <= 0) decals.splice(i, 1);
    for (let i = chutes.length - 1; i >= 0; i--) if (--chutes[i].t <= 0) chutes.splice(i, 1);
    for (const b of booms) {
      if (seenBoom.has(b)) continue; seenBoom.add(b);
      if (b.y >= WATER - 3) {
        addSfx(sfxs, { seq: ['splash1', 'splash2'], x: b.x, y: WATER + 2, life: 26, anchor: 'b', scale: Math.max(0.4, b.r / 18) });
        addSfx(sfxs, { seq: ['bubbles1', 'bubbles2'], x: b.x, y: WATER + 8, vy: -0.15, life: 40, scale: 0.5 });
        continue;
      }
      const gy = surfBelow(b.x, b.y - 2, b.r + 8), m = gy != null ? mat(b.x, gy) : DIRT, dn = debrisFor(m);
      for (let i = 0; i < 2 + (b.r >> 3); i++) addSfx(sfxs, { seq: [dn], x: b.x + rand(-3, 3), y: b.y - 2, vx: rand(-1.4, 1.4), vy: rand(-2.6, -1), grav: 0.12, vr: rand(-0.3, 0.3), life: rand(50, 80) | 0, scale: rand(0.22, 0.36), land: true });
      addSfx(sfxs, { seq: ['spark-star', 'spark2'], x: b.x, y: b.y, life: 10, scale: b.r / 30, fade: false });
      if (gy != null) {
        addSfx(sfxs, { seq: ['dust2', 'dust1'], x: b.x, y: gy + 1, life: 40, anchor: 'b', vy: -0.05, scale: b.r / 22 });
        decals.push({ x: b.x, y: gy, n: b.r >= 18 && (m === DIRT || m === GRASS || m === SAND || m === MUD) ? 'crater' : 'scorch', r: b.r, life: 900 }); if (decals.length > 40) decals.shift();
      }
      if (b.r >= 20) addSfx(sfxs, { seq: ['ex-column', 'ex-column', 'ex-puff'], x: b.x, y: b.y + b.r * 0.55, anchor: 'b', life: 90, vy: -0.08, scale: b.r / 30, wait: 18 });
      else if (b.r > 12) addSfx(sfxs, { seq: ['ex-puff'], x: b.x, y: b.y - 4, life: 40, vy: -0.15, scale: b.r / 30, wait: 16 });
    }
    for (const t of tracers) {
      if (tracerT0.has(t)) continue; tracerT0.set(t, t.t);
      const wait = Math.round(t.t * 0.6), em = mat(t.x2, t.y2) || mat(t.x2 + Math.sign(t.x2 - t.x1), t.y2 + 1);
      addSfx(sfxs, { seq: ['ric1', 'ric2', 'ric3'], x: t.x2, y: t.y2, life: 12, scale: 0.45, fade: false, wait });
      if (em === STEEL) addSfx(sfxs, { seq: ['spark2'], x: t.x2, y: t.y2, life: 8, scale: 0.35, wait });
      else if (em) addSfx(sfxs, { seq: ['dust1'], x: t.x2, y: t.y2 + 2, anchor: 'b', life: 20, scale: 0.3, wait });
    }
    for (const u of units) {
      const veh = ROLES[u.role].vehicle;
      if (u.v_seen) {
        if (u.v_alive && !u.alive && !veh && !u.drowned) addSfx(sfxs, { seq: ['d-plastic'], x: u.x, y: u.y - 8, vx: rand(-0.5, 0.5), vy: -1.6, grav: 0.1, life: 70, scale: 0.4, land: true, tint: u.team === 1 ? 1 : 0 });
        if (!u.v_drowned && u.drowned) {
          addSfx(sfxs, { seq: ['splash2', 'splash1'], x: u.x, y: WATER + 2, life: 24, anchor: 'b', scale: 0.5 });
          addSfx(sfxs, { seq: ['bubbles1', 'bubbles2'], x: u.x, y: WATER + 10, vy: -0.2, life: 50, scale: 0.45 });
        }
        if (u.alive && u.grounded && !u.v_ground && u.v_air > 10 && !veh) {
          u.landT = 0;
          if (u.v_para) chutes.push({ x: u.x, y: u.y, team: u.team, facing: u.facing, t: 300 });
        }
        if (u.alive && u.hp > u.v_hp) addSfx(sfxs, { seq: ['heal1', 'heal2', 'heal3'], x: u.x, y: u.y - 12, vy: -0.2, life: 36, scale: 0.6 });
      }
      u.v_seen = true; u.v_alive = u.alive; u.v_drowned = u.drowned; u.v_ground = u.grounded; u.v_para = u.para; u.v_hp = u.hp;
      u.v_air = u.grounded ? 0 : (u.v_air || 0) + 1;
      u.landT = (u.landT ?? 99) + 1;
      if (u.alive && u.moving && u.grounded && frameN % 12 === 0 && !veh) addSfx(sfxs, { seq: ['dust1'], x: u.x - u.facing * 4, y: u.y + 1, anchor: 'b', life: 18, scale: 0.25, flip: u.facing < 0 });
    }
    // chuva batendo na agua e bolhas do torpedo
    if (game.weatherNow === 'chuva' && frameN % 4 === 0) addSfx(sfxs, { seq: ['drop1', 'drop2', 'ripple1', 'ripple2'], x: cam.x + rand(0, VW), y: WATER + 2, anchor: 'b', life: 32, scale: 0.35 });
    for (const p of projs) if (p.type === 'torpedo' && p.y > WATER && frameN % 6 === 0) addSfx(sfxs, { seq: ['bubbles1', 'bubbles2'], x: p.x, y: p.y, vy: -0.3, life: 30, scale: 0.4 });
  }
  function update(input) {
    frameN++;
    dialogTick();
    // passo do nucleo
    const controls = deps.controls;
    if (input.pick >= 0 || input.select >= 0) cam.manual = false;
    // no briefing, A/pular avancam o dialogo (MVP)
    if (w.phase === 'brief' && dlg && (input.firePressed || input.jump)) { advanceDialog(); input = { ...input, firePressed: false, fire: false, jump: false }; }
    if (w.phase === 'setup' && (input.firePressed || input.jump)) { /* o nucleo pula a arrumacao */ }
    w.camY = cam.y;
    step(w, input);
    controls.endFrame();
    vibeMs = 0;
    for (const ev of w.events) applyEvent(ev);
    w.events.length = 0;
    // uma vibracao por quadro: a mais forte (uma nova cancela a anterior no Android)
    if (vibeMs > 0) deps.audio.vibrate(vibeMs);
    if (w.dirty) { const d = w.dirty; paintTerrain(d.x0, d.y0, d.x1, d.y1); w.dirty = null; }
    sync();
    // o atlas chegou depois do inicio da fase: repinta o chao com as texturas
    if (!texReady && spritesReady()) finishLevel();
    spriteEvents();

    for (const c of clouds) { c.x += c.s + game.windVis * 0.12; if (c.x > W + 40) c.x = -40; if (c.x < -40) c.x = W + 40; }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += p.grav; if (p.kind === 3) p.vx += (game.windVis * 0.35 - p.vx) * 0.01;
      if (p.kind === 1 && solid(p.x, p.y)) { p.y -= p.vy; p.vy *= -0.25; p.vx *= 0.5; }
      if (p.kind === 4 && p.grav && solid(p.x, p.y + 1)) { p.vx = 0; p.vy = 0; p.grav = 0; }
      if (--p.life <= 0 || p.y > WATER + 2) parts.splice(i, 1);
    }
    for (let i = smokes.length - 1; i >= 0; i--) { const m = smokes[i]; if (--m.life <= 0) { smokes.splice(i, 1); continue; } if (frameN % 10 === 0) part(m.x + rand(-3, 3), m.y, game.windVis * 0.12 + rand(-.05, .05), rand(-.5, -.25), [80, 80, 84], rand(60, 90), -0.003, 2 + (m.life > 200 ? 1 : 0), 3); }
    for (let i = booms.length - 1; i >= 0; i--) if (++booms[i].t > 18) booms.splice(i, 1);
    for (let i = tracers.length - 1; i >= 0; i--) if (--tracers[i].t <= 0) tracers.splice(i, 1);
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].y -= 0.3; if (--pops[i].t <= 0) pops.splice(i, 1); }
    const wv = game.windVis;
    for (const s of streaks) {
      s.life++; s.x += (wv * 2.4 + (wv >= 0 ? 0.15 : -0.15)) * s.sp; s.y += Math.sin((s.life + s.x) * 0.05) * 0.08;
      if (s.life > s.max || s.x > VW + 12 || s.x < -12) { Object.assign(s, newStreak(false)); if (Math.abs(wv) > 0.1) s.x = wv > 0 ? rand(-10, VW * 0.7) : rand(VW * 0.3, VW + 10); }
    }
    for (const l of leaves) { l.p += 0.07; l.x += wv * 1.6 + Math.sin(l.p) * 0.25; l.y += Math.cos(l.p * 0.7) * 0.35 + 0.06; if (l.x > VW + 6) l.x = -6; if (l.x < -6) l.x = VW + 6; if (l.y > VH - 8) l.y = rand(10, 40); }
    updateWeather();
    if (kidT > 0 && --kidT === 0) kidEl.style.display = 'none';
    skipEl.style.display = w.phase === 'setup' ? 'block' : 'none';
    updateHandFx();
    if (kidState.t > 0) kidState.t--; if (kidState.blink > 0) kidState.blink--; else if (Math.random() < 0.006) kidState.blink = 7;
    // de vez em quando, parado, a crianca mostra a lingua
    if (kidState.tongue > 0) kidState.tongue--; else if (kidState.t <= 0 && Math.random() < 0.0012) kidState.tongue = 70;
    if (projs.some((p) => p.type === 'missile' || p.type === 'shell' || p.type === 'smissile')) kidMood('tense', 20);
    { const f = projs.find((p) => !(p.delay > 0)); const tx = f ? f.x : (cam.x + VW / 2), ty = f ? f.y : (cam.y + VH * 0.6); const fx2 = W / 2, fyy = cam.y + 20; const dx = tx - fx2, dy = ty - fyy, l = Math.hypot(dx, dy) || 1; kidState.lx += (dx / l * 4 - kidState.lx) * 0.08; kidState.ly += (Math.min(1, dy / l) * 3 - kidState.ly) * 0.08; }
    // bombardeiro do radio: quando o missil cai, o aviao segue viagem
    for (const p of projs) if (p.bomberDir) { if (p.delay > 0) bomberSeen.set(p.id, p.bomberDir); else if (bomberSeen.has(p.id)) { bombers.push({ x: p.x, dir: p.bomberDir, t: 0 }); bomberSeen.delete(p.id); } }
    if (bomberSeen.size && !projs.some((p) => bomberSeen.has(p.id))) bomberSeen.clear();
    for (const b of bombers) { b.x += b.dir * BOMBER_V; b.t++; } bombers = bombers.filter((b) => b.x > -60 && b.x < W + 60 && b.t < 200);
    // caca do porta-avioes destruido no convoo (as pecas voltam a 0 sem ele ter decolado)
    if (w.carrier) for (const team of [0, 1]) { const T = w.teams[team], n = T.jetParts || 0; if (jetPrev[team] >= CARRIER.jetParts && n === 0 && !T.jetAway) jetWrecks.push({ x: CARRIER.jetX[team], dir: team === 0 ? 1 : -1, t: 300 }); jetPrev[team] = n; }
    for (const k of jetWrecks) k.t--; jetWrecks = jetWrecks.filter((k) => k.t > 0);
    // camera (MVP)
    let tgt = null;
    const fp = projs.find((p) => !(p.delay > 0));
    const bp = !fp && projs.find((p) => p.delay > 0 && p.bomberDir);
    if (fp) tgt = fp; else if (bp) tgt = { x: bp.x - bp.bomberDir * BOMBER_V * bp.delay * 0.6, y: 70 }; else if (cam.focus && cam.focus.t-- > 0) tgt = cam.focus; else { cam.focus = null; const u = activeUnit(); if (u) tgt = { x: u.x, y: u.y }; }
    if (game.phase === 'setup' && game.setup) {
      cam.manual = false; const S = game.setup; const id = S.q[S.i]; const it = id !== undefined ? units[id] : null;
      const T = it ? { x: it.slotX, y: it.slotY - 16 } : { x: S.hx, y: S.hy };
      cam.x += (T.x - VW / 2 - cam.x) * 0.1; cam.y += (T.y + 16 - VH * 0.62 - cam.y) * 0.1;
    }
    else if (tgt && !cam.manual) { const k = fp ? 0.14 : 0.08; cam.x += (tgt.x - VW / 2 - cam.x) * k; cam.y += (tgt.y - VH * 0.55 - cam.y) * k; }
    if (fp && cam.manual) cam.manual = false;
    cam.x = clamp(cam.x, 0, W - VW); cam.y = clamp(cam.y, 0, H - VH); cam.shake *= 0.86; cam.zoom += (1 - cam.zoom) * 0.05;
  }

  // ===================== TOQUE NO PALCO (MVP drag/tap) =====================
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ } };
  const onMove = (e) => {
    if (!drag) return; const r = cv.getBoundingClientRect(); const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
    if (drag.moved) { cam.manual = true; cam.x -= dx * VW / r.width; cam.y -= dy * VH / r.height; }
    drag.x = e.clientX; drag.y = e.clientY;
  };
  const onUp = (e) => {
    if (!drag) return; const r = cv.getBoundingClientRect();
    if (!drag.moved) {
      const sx = (e.clientX - r.left) / r.width * VW, sy = (e.clientY - r.top) / r.height * VH;
      if (sx > VW - 68 && sy < 32) { cam.x = (sx - (VW - 66)) * 8 - VW / 2; cam.y = (sy - 2) * 8 - VH / 2; cam.manual = true; }
      else if (w.phase === 'setup') coreSkipSetup(w);
      else if (w.phase === 'brief') advanceDialog();
      else if (w.phase === 'aim' && !isCpu(w, w.cur) && !w.fired) {
        const u = coreActive(w); const wx = clamp(Math.round(sx + cam.x), 4, W - 4);
        if (u && u.role === 'radio') deps.controls.setPointer(wx, 0);
      }
    }
    drag = null;
  };
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);

  // ===================== INICIO / LOOP =====================
  sync();
  finishLevel();
  for (let i = 0; i < 6; i++) clouds.push({ x: rand(0, W), y: rand(8, 60), w: rand(16, 34), s: rand(.03, .09) });
  for (let i = 0; i < 34; i++) streaks.push(newStreak(true));
  for (let i = 0; i < 6; i++) leaves.push({ x: rand(0, VW), y: rand(20, VH - 20), p: rand(0, 6), c: i % 2 ? '#9bd060' : '#c89a40' });
  for (let i = 0; i < 70; i++) rain.push({ x: rand(0, VW), y: rand(0, VH), s: rand(3, 5) });
  cam.x = 0; cam.y = 60;

  let paused = false;
  let raf = 0, last = performance.now(), acc = 0, alive = true;
  function loop(now) {
    if (!alive) return;
    const dt = Math.min(100, now - last); last = now; acc += dt * (w.slow > 0 ? SLOW_FACTOR : 1);
    drawnTick = false;
    let n = 0;
    while (acc >= TICK_MS && n < 6) {
      if (!paused) {
        // online: a entrada vem do lockstep; null = esperando o outro jogador
        const inp = deps.getInput ? deps.getInput() : deps.controls.frame();
        if (inp === null) { acc = Math.min(acc, TICK_MS); break; }
        update(inp);
        if (deps.afterStep) deps.afterStep();
      }
      acc -= TICK_MS; n++;
    }
    render(); drawTankHUD(Math.round(cam.x), Math.round(cam.y)); drawnTick = true;
    blit();
    deps.onHud(w);
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  return {
    setPaused(on) { paused = on; },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      dialogEl.removeEventListener('pointerdown', onDialogDown);
      dialogEl.style.display = 'none';
      kidEl.style.display = 'none';
      skipEl.style.display = 'none';
      cv.remove();
    },
  };
}
