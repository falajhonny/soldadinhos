/**
 * Pausa como no MVP: uma caixinha no canto do palco, navegada pelo direcional
 * (ou setas), A / Enter escolhe, START / Esc fecha. Toque direto num item
 * tambem funciona.
 */

export interface PauseItem {
  /** Texto do item; chamado de novo a cada desenho (SOM: ON/OFF). */
  label: () => string;
  act: () => void;
}

export class PauseBox {
  private readonly el: HTMLElement;
  private items: PauseItem[] = [];
  /** Texto fixo acima dos itens (dicas do jogo). */
  private header = '';
  private idx = 0;
  private open = false;
  private readonly cleanup: (() => void)[] = [];

  constructor(
    stage: HTMLElement,
    root: HTMLElement,
    private readonly blip: () => void,
    private readonly onClose: () => void,
  ) {
    let el = stage.querySelector<HTMLElement>('#pause');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pause';
      el.className = 'frbox';
      stage.appendChild(el);
    }
    this.el = el;

    // teclado: captura antes dos controles do jogo
    const onKey = (e: KeyboardEvent): void => {
      if (!this.open) return;
      const k = e.code;
      if (k === 'ArrowUp' || k === 'KeyW') this.move(-1);
      else if (k === 'ArrowDown' || k === 'KeyS') this.move(1);
      else if (k === 'Enter' || k === 'Space' || k === 'KeyX') this.choose();
      else if (k === 'Escape' || k === 'KeyP') this.close();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    this.cleanup.push(() => window.removeEventListener('keydown', onKey, true));

    // botoes da tela do GBA
    const bind = (sel: string, fn: () => void): void => {
      const b = root.querySelector<HTMLElement>(sel);
      if (!b) return;
      const h = (e: Event): void => {
        if (!this.open) return;
        e.stopImmediatePropagation();
        fn();
      };
      b.addEventListener('pointerdown', h, true);
      this.cleanup.push(() => b.removeEventListener('pointerdown', h, true));
    };
    bind('[data-btn="up"]', () => this.move(-1));
    bind('[data-btn="down"]', () => this.move(1));
    bind('[data-btn="a"]', () => this.choose());
    bind('[data-btn="b"]', () => this.close());
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(items: PauseItem[], header = ''): void {
    this.items = items;
    this.header = header;
    this.idx = 0;
    this.open = true;
    this.el.style.display = 'block';
    this.render();
  }

  /** Redesenha (depois de trocar SOM/MUSICA). */
  render(): void {
    this.el.innerHTML =
      (this.header ? `<section class="tips">${this.header}</section>` : '') +
      this.items
        .map(
          (it, i) =>
            `<div class="${i === this.idx ? 'cur' : ''}" data-i="${i}">${it.label()}</div>`,
        )
        .join('');
    this.el.querySelectorAll<HTMLElement>(':scope > div').forEach((d) => {
      d.onpointerdown = (e): void => {
        e.stopPropagation();
        this.idx = Number(d.dataset.i);
        this.choose();
      };
    });
    if (this.header) this.el.scrollTop = 0;
    else this.el.querySelector<HTMLElement>('div.cur')?.scrollIntoView({ block: 'nearest' });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.el.style.display = 'none';
    this.blip();
    this.onClose();
  }

  /** Fecha sem chamar onClose (fim de partida, saida). */
  hide(): void {
    this.open = false;
    this.el.style.display = 'none';
  }

  dispose(): void {
    this.hide();
    for (const fn of this.cleanup) fn();
    this.cleanup.length = 0;
  }

  private move(d: number): void {
    const n = this.items.length;
    this.idx = (this.idx + d + n) % n;
    this.blip();
    this.render();
  }

  private choose(): void {
    this.blip();
    this.items[this.idx]?.act();
  }
}
