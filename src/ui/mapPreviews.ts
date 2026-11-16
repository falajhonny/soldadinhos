/** Gerado por scripts/make-previews.mjs. Não edite à mão. */
import type { MapId } from '../data/maps';

/** Mapas que têm prévia em public/ui/mapas/<id>.jpg (640x360). */
export const MAP_PREVIEWS: readonly MapId[] = ['quintal', 'areia', 'cozinha', 'quarto'];

/** Muda quando alguma prévia muda (fura o cache do navegador). */
export const MAP_PREVIEWS_VERSION = '751bac73';
