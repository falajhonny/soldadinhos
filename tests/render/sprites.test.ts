/**
 * Atlas dos sprites desenhados a mao: todo quadro que o jogo usa existe, cabe
 * na imagem e tem o ponto de encaixe; a troca de cor do time so mexe no
 * plastico; sem o atlas carregado o jogo cai no desenho antigo.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { FRAMES } from '../../src/render/spriteAtlas';
import { recolor, spriteMeta, spriteSize, spritesReady } from '../../src/render/sprites';
import { drawCanopy, drawCrateSprite, drawPlaneSprite, drawProjSprite, drawSoldier, drawSubSprite, drawTankSprite, drawVehicleUnit } from '../../src/render/spriteDraw';

const ROLES = ['rifle', 'grenade', 'bazooka', 'radio', 'medic', 'engineer', 'sniper', 'flamer'];

/** Todos os quadros que o desenho usa. */
const USED = [
  ...ROLES.flatMap((r) => [`${r}-idle`, `${r}-walk`, `${r}-body`, `${r}-act`]),
  ...['rifle', 'rifle-fire', 'sniper', 'sniper-fire', 'bazooka', 'flamer', 'flamer-fire', 'grenade', 'throw', 'medkit'].map((a) => `arm-${a}`),
  'x-salute',
  'x-whiteflag',
  ...['truck-idle', 'truck-walk1', 'truck-walk2', 'truck-empty', 'truck-flat', 'truck-dead'],
  ...['sub-prop1', 'sub-prop2', 'sub-damaged', 'sub-sinking'],
  ...['tank-hull1', 'tank-hull2', 'tank-hull3', 'tank-turret', 'tank-barrel', 'tank-cmdr1', 'tank-cmdr2', 'tank-broken', 'tank-wreck'],
  ...['plane1', 'plane2', 'plane3', 'plane4', 'para-empty'],
  ...['crate-health', 'crate-tools', 'crate-weapon', 'i-rope'],
  ...['p-grenade', 'p-rocket1', 'p-rocket2', 'p-tshell', 'p-lmissile', 'p-torpedo', 'p-missile'],
];

/** Largura e altura do PNG (cabecalho IHDR). */
function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('atlas de sprites', () => {
  it('todo quadro usado existe e cabe na imagem', () => {
    const { w, h } = pngSize('public/sprites/atlas.png');
    for (const n of USED) {
      const f = FRAMES[n];
      expect(f, n).toBeTruthy();
      if (!f) continue;
      const [x = 0, y = 0, fw = 0, fh = 0] = f;
      expect(fw, n).toBeGreaterThan(0);
      expect(x + fw, n).toBeLessThanOrEqual(w);
      expect(y + fh, n).toBeLessThanOrEqual(h);
    }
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
  });

  it('a folha de origem de cada desenho esta no projeto', () => {
    const cfg = JSON.parse(readFileSync('art/sheets.json', 'utf8')) as { sheets: { file: string; names: (string | null)[][] }[] };
    const names = cfg.sheets.flatMap((s) => {
      expect(readFileSync(`art/sheets/${s.file}`).length).toBeGreaterThan(1000);
      return s.names.flat().filter((n): n is string => !!n);
    });
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(FRAMES).sort()).toEqual([...names].sort());
  });
});
