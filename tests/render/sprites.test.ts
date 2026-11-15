/**
 * Atlas dos sprites desenhados a mao: todo quadro do atlas e usado pelo
 * desenho do jogo, cabe na imagem e tem o ponto de encaixe; a troca de cor do
 * time so mexe no plastico; sem o atlas carregado o jogo cai no desenho antigo.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { DIRT, GRASS, STEEL } from '../../src/data/materials';
import { FRAMES } from '../../src/render/spriteAtlas';
import { ICONS, ICONS_SIZE } from '../../src/ui/iconAtlas';
import { recolor, spriteMeta, spriteSize, spritesReady } from '../../src/render/sprites';
import {
  drawBuildGhost,
  drawBullet,
  drawCanopy,
  drawCrateSprite,
  drawParaSoldier,
  drawPlaneSprite,
  drawProjSprite,
  drawSoldier,
  drawSubBuried,
  drawSubSprite,
  drawTankBuried,
  drawTankSprite,
  drawVehicleUnit,
} from '../../src/render/spriteDraw';
import { drawAASprite, drawBoomSprite, drawFlagSprite, drawPropSprite, drawWaves, texFor, texSample } from '../../src/render/spriteFx';
import { drawHandArt, drawKidFaceArt } from '../../src/render/kidArt';

const ROLES = ['rifle', 'grenade', 'bazooka', 'radio', 'medic', 'engineer', 'sniper', 'flamer'];

/** Arquivos que desenham com o atlas. */
const DRAW_SRC = ['src/render/spriteDraw.ts', 'src/render/spriteFx.ts', 'src/render/mvp/MvpView.ts', 'src/render/sceneArt.ts', 'src/render/kidArt.ts', 'src/render/f35Art.ts'];

/** Quadros montados por partes na hora: prefixo -> molde no codigo. */
const PARTS: readonly [string, string][] = [
  ['kid-eye-', 'kid-eye-${'],
  ['kid-mouth-', 'kid-mouth-${'],
  ['hand-', 'hand-${'],
];

/** Largura e altura do PNG (cabecalho IHDR). */
function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('atlas de sprites', () => {
  it('todo quadro do atlas aparece no desenho do jogo (nada sobrando)', () => {
    const src = DRAW_SRC.map((f) => readFileSync(f, 'utf8')).join('\n');
    const tick = '`';
    const unused = Object.keys(FRAMES).filter((n) => {
      if (src.includes(`'${n}'`)) return false;
      // quadros numerados escolhidos na hora: `fire${...}`, `plane${...}`
      const num = /^(.*?)(\d+)$/.exec(n);
      if (num && src.includes(tick + (num[1] ?? '') + '${')) return false;
      // quadros por funcao: `${r}-idle`, `${role}-body`...
      const role = ROLES.find((r) => n.startsWith(`${r}-`));
      const rest = role ? n.slice(role.length + 1) : '';
      if (role && (src.includes(`-${rest}${tick}`) || src.includes(`'${rest}'`))) return false;
      // rosto e maos: `kid-eye-${olhos}-${lado}`, com cada parte escrita no codigo ('happy', 'l'...)
      const part = PARTS.find(([pre]) => n.startsWith(pre));
      if (part && src.includes(tick + part[1])) {
        const bits = n.slice(part[0].length).split('-');
        if (bits.every((b) => src.includes(`'${b}'`))) return false;
      }
      return true;
    });
    expect(unused).toEqual([]);
  });

  it('todo quadro existe e cabe na imagem', () => {
    const { w, h } = pngSize('public/sprites/atlas.png');
    for (const [n, f] of Object.entries(FRAMES)) {
      const [x = 0, y = 0, fw = 0, fh = 0] = f;
      expect(fw, n).toBeGreaterThan(0);
      expect(x + fw, n).toBeLessThanOrEqual(w);
      expect(y + fh, n).toBeLessThanOrEqual(h);
    }
    for (const r of ROLES) for (const k of ['idle', 'walk', 'body', 'act']) expect(FRAMES[`${r}-${k}`], `${r}-${k}`).toBeTruthy();
  });

  it('bracos tem o ombro dentro do desenho; soldados tem base e capacete', () => {
    for (const [n, f] of Object.entries(FRAMES)) {
      const [, , fw = 0, fh = 0, ...m] = f;
      if (n.startsWith('arm-')) {
        expect(m, n).toHaveLength(2);
        expect(m[0]).toBeLessThan(fw);
        expect(m[1]).toBeLessThan(fh);
      } else {
        expect(m, n).toHaveLength(3);
      }
    }
    // soldado de pe: uns 21 pixels do jogo, como o desenho antigo
    const s = spriteSize('rifle-idle');
    expect(s.h).toBeGreaterThan(18);
    expect(s.h).toBeLessThan(24);
    expect(spriteMeta('rifle-body')).toHaveLength(3);
    expect(spriteSize('nao-existe')).toEqual({ w: 0, h: 0 });
  });

  it('a cor do time troca o plastico verde e deixa o resto', () => {
    const px = new Uint8ClampedArray([
      60, 170, 60, 255, // plastico verde
      130, 80, 40, 255, // coronha de madeira
      120, 120, 125, 255, // metal
      60, 170, 60, 0, // transparente
    ]);
    recolor(px, ['#42321a', '#6a5030', '#85663a', '#b38f57', '#d9bd88', '#f6e6c0']);
    // verde virou caqui (vermelho acima do azul, sem verde mandando)
    expect(px[0]).toBeGreaterThan(px[2] ?? 0);
    expect(px[1]).toBeLessThan((px[0] ?? 0) + 5);
    expect([...px.slice(4, 12)]).toEqual([130, 80, 40, 255, 120, 120, 125, 255]);
    expect([...px.slice(12)]).toEqual([60, 170, 60, 0]);
  });

  it('sem o atlas carregado tudo cai no desenho antigo', () => {
    expect(spritesReady()).toBe(false);
    const g = {} as CanvasRenderingContext2D;
    const u = { id: 0, role: 'rifle', team: 0, aim: 0, moving: false, hop: 0, alive: true, grounded: true, para: false, cheer: 0, recoil: 0, hp: 10, max: 10, anim: null };
    expect(drawSoldier(g, u, { active: true, fired: false, charging: false, power: 0, frameN: 0, outcome: 0 })).toBe(false);
    expect(drawVehicleUnit(g, { ...u, role: 'launcher' }, true, 0)).toBe(false);
    expect(drawTankSprite(g, { x: 0, y: 0, facing: 1, aim: 0, recoil: 0, tread: 0, alive: true, state: 'ok', driverTeam: -1 }, 0, 0, 0)).toBe(false);
    expect(drawSubSprite(g, 0, 0, 1, -1, false, 0)).toBe(false);
    expect(drawPlaneSprite(g, 0, 0, 1, 0)).toBe(false);
    expect(drawCanopy(g, 0, 0, 0)).toBe(false);
    expect(drawCrateSprite(g, 'med', 0, 0)).toBe(false);
    expect(drawProjSprite(g, 'rocket', 0, 0, 1, 0, 0)).toBe(false);
    expect(drawBullet(g, 0, 0, 0)).toBe(false);
    expect(drawBuildGhost(g, 'launcher', 0, 0, 1, 0, 1)).toBe(false);
    expect(drawBuildGhost(g, 'hedgehog', 0, 0, 1, 0, 1)).toBe(false);
    expect(drawVehicleUnit(g, { ...u, role: 'mortar' }, true, 0)).toBe(false);
    expect(drawParaSoldier(g, 0, 0, 0)).toBe(false);
    expect(drawSubBuried(g, 0, 0, 0, 1, -1, 0)).toBe(false);
    expect(drawTankBuried(g, 0, 0, 1)).toBe(false);
    expect(drawBoomSprite(g, 0, 0, 15, 3)).toBe(false);
    expect(drawAASprite(g, { alive: true, hp: 45, ang: -1, team: 0, recoil: 0 }, 0, 0, 0)).toBe(false);
    expect(drawFlagSprite(g, 0, 0, 0, 0.5, 0)).toBe(false);
    expect(drawPropSprite(g, 'bucket', 0, 0, 12, false)).toBe(false);
    expect(drawWaves(g, 0, 0, 0, 240)).toBe(false);
    expect(texSample('tx-dirt', 0, 0, -1, [0, 0, 0])).toBe(false);
    expect(drawKidFaceArt(g, 0, 0, { mood: 'idle', blink: false, lx: 0, laugh: false, tongue: false, blow: false })).toBe(false);
    expect(drawHandArt(g, 'grab', 0, 0)).toBe(false);
  });

  it('cada material do chao classico pega a textura certa', () => {
    expect(texFor('yard', true, GRASS, 0, 9)?.n).toBe('tx-grass');
    expect(texFor('yard', true, DIRT, 10, 9)?.n).toBe('tx-dirt');
    expect(texFor('yard', true, DIRT, 39, 9)?.n).toBe('tx-deep');
    expect(texFor('yard', true, DIRT, 1, 9)?.n).toBe('tx-edge-top');
    expect(texFor('yard', true, DIRT, 10, 1)?.n).toBe('tx-edge-bot');
    expect(texFor('sand', true, DIRT, 10, 9)?.n).toBe('tx-sand');
    expect(texFor('bedroom', true, GRASS, 0, 9)?.n).toBe('tx-carpet');
    expect(texFor('kitchen', true, DIRT, 10, 9)?.n).toBe('tx-kfloor');
    expect(texFor('yard', true, STEEL, 5, 9)?.n).toBe('tx-steel');
    // telas novas mantem a paleta delas
    expect(texFor('garden', false, DIRT, 10, 9)).toBeNull();
  });

  it('a folha de origem de cada desenho esta no projeto', () => {
    type Box = [string, number, number, number, number];
    const cfg = JSON.parse(readFileSync('art/sheets.json', 'utf8')) as { sheets: { file: string; out?: string; names?: (string | null)[][]; boxes?: Box[]; raw?: Box[] }[] };
    const icons: string[] = [];
    const names = cfg.sheets.flatMap((s) => {
      expect(readFileSync(`art/sheets/${s.file}`).length).toBeGreaterThan(1000);
      // icones do HTML: todos numa folha so (public/ui/icons.png)
      if (s.out === 'icons') {
        icons.push(...[...(s.names ?? []).flat(), ...(s.boxes ?? []).map((b) => b[0])].filter((n): n is string => !!n));
        return [];
      }
      // pecas da interface HTML viram PNG proprio em public/ui, fora do atlas
      if (s.out) {
        for (const b of s.boxes ?? []) expect(pngSize(`public/ui/${b[0]}.png`).w).toBeGreaterThan(0);
        return [];
      }
      return [...(s.names ?? []).flat(), ...(s.boxes ?? []).map((b) => b[0]), ...(s.raw ?? []).map((b) => b[0])].filter((n): n is string => !!n);
    });
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(FRAMES).sort()).toEqual([...names].sort());
    expect(Object.keys(ICONS).sort()).toEqual([...icons].sort());
    const [iw, ih] = ICONS_SIZE;
    expect(pngSize('public/ui/icons.png')).toEqual({ w: iw, h: ih });
    for (const [x, y, w, h] of Object.values(ICONS)) {
      expect(x + w).toBeLessThanOrEqual(iw);
      expect(y + h).toBeLessThanOrEqual(ih);
    }
  });
});
