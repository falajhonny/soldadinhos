/**
 * Prévias da escolha de mapa: cada mapa listado tem a imagem no projeto e é
 * um mapa da batalha rápida; cada arte de origem vira uma prévia.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { SKIRMISH_MAPS } from '../../src/data/maps';
import { MAP_PREVIEWS } from '../../src/ui/mapPreviews';

describe('prévias dos mapas', () => {
  it('cada prévia listada existe e é de um mapa da batalha rápida', () => {
    for (const id of MAP_PREVIEWS) {
      expect(SKIRMISH_MAPS, id).toContain(id);
      const f = `public/ui/mapas/${id}.jpg`;
      expect(existsSync(f), f).toBe(true);
      // JPEG de verdade (FF D8) e não vazio
      const b = readFileSync(f);
      expect(b.length).toBeGreaterThan(5000);
      expect([b[0], b[1]]).toEqual([0xff, 0xd8]);
    }
    expect(new Set(MAP_PREVIEWS).size).toBe(MAP_PREVIEWS.length);
  });

  it('cada arte em art/previews tem a prévia gerada', () => {
    const src = readdirSync('art/previews').filter((f) => /^\d\d-/.test(f));
    const ids = src.map((f) => SKIRMISH_MAPS[Number(f.slice(0, 2)) - 1]);
    expect([...ids].sort()).toEqual([...MAP_PREVIEWS].sort());
  });
});
