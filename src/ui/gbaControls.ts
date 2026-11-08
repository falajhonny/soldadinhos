/**
 * Controles no estilo Game Boy Advance. Especificacao secao 13.
 *
 * Esta e a unica fonte de FrameInput: toque (pointer events com captura) e
 * teclado produzem o mesmo objeto, e o core nao sabe de onde ele veio.
 */

import { emptyInput, type FrameInput } from '../core/types';

export type Button = 'left' | 'right' | 'up' | 'down' | 'a' | 'b' | 'l' | 'r' | 'select' | 'start';

const KEY_MAP: Record<string, Button> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyX: 'a',
  Space: 'a',
  KeyZ: 'b',
  Enter: 'b',
  KeyQ: 'l',
  KeyE: 'r',
  ShiftLeft: 'select',
  ShiftRight: 'select',
  Tab: 'select',
  Escape: 'start',
  KeyP: 'start',
};

/**
 * Prende o ponteiro ao elemento para o dedo nao escapar do botao.
 *
 * setPointerCapture lanca quando o ponteiro ja foi solto entre o evento e o
 * tratador, ou quando o evento e sintetico (automacao). O jogo nao depende da
 * captura para funcionar, entao a falha e silenciosa.
 */
function capture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // sem captura: o botao ainda responde, so nao segue o dedo para fora
  }
}

export class Controls {
  /** Botoes mantidos. */
  private held = new Set<Button>();
  /** Botoes que desceram neste quadro. */
  private pressed = new Set<Button>();
  /** Botoes que subiram neste quadro. */
  private released = new Set<Button>();
  /** Toque no mapa, em coordenadas do mundo. */
  private pointer: { x: number; y: number } | null = null;
  /** Soldado escolhido pelas teclas 1-8; -1 = nenhum. */
  private pickSlot = -1;
  /** Cartao tocado; -1 = nenhum. */
  private selectId = -1;
  /** Passar a vez pedido pelo menu. */
  private passReq = false;
  private callReq = -1;
  /** Arrasto da camera em pixels desde o ultimo quadro. */
  private dragDx = 0;
  /** A camera foi arrastada: parar de seguir ate o proximo disparo. */
  dragged = false;

  private readonly detach: (() => void)[] = [];

  /** Liga teclado e os botoes da tela. */
  attach(root: HTMLElement): void {
    const onKeyDown = (e: KeyboardEvent): void => {
      const b = KEY_MAP[e.code];
      if (b) {
        e.preventDefault();
        if (!this.held.has(b)) this.pressed.add(b);
        this.held.add(b);
        return;
      }
      const n = Number.parseInt(e.key, 10);
      if (n >= 1 && n <= 8) this.pickSlot = n - 1;
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      const b = KEY_MAP[e.code];
      if (!b) return;
      e.preventDefault();
      this.held.delete(b);
      this.released.add(b);
    };
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp, { passive: false });
    this.detach.push(() => window.removeEventListener('keydown', onKeyDown));
    this.detach.push(() => window.removeEventListener('keyup', onKeyUp));

    // botoes da tela: pointer capture para o dedo nao escapar do botao
    for (const el of root.querySelectorAll<HTMLElement>('[data-btn]')) {
      const b = el.dataset.btn as Button | undefined;
      if (!b) continue;
      const down = (e: PointerEvent): void => {
        e.preventDefault();
        capture(el, e.pointerId);
        el.classList.add('on');
        if (!this.held.has(b)) this.pressed.add(b);
        this.held.add(b);
      };
      const up = (e: PointerEvent): void => {
        e.preventDefault();
        el.classList.remove('on');
        this.held.delete(b);
        this.released.add(b);
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      this.detach.push(() => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
      });
    }
  }

  /**
   * Liga o toque no mapa: arrastar move a camera, toque simples marca o alvo.
   * `toWorld` converte pixels da tela em coordenadas do mundo.
   */
  attachStage(stage: HTMLElement, toWorld: (cx: number, cy: number) => { x: number; y: number }): void {
    let downAt: { x: number; y: number } | null = null;
    let moved = 0;

    const down = (e: PointerEvent): void => {
      capture(stage, e.pointerId);
      downAt = { x: e.clientX, y: e.clientY };
      moved = 0;
    };
    const move = (e: PointerEvent): void => {
      if (!downAt) return;
      const dx = e.clientX - downAt.x;
      moved += Math.abs(dx) + Math.abs(e.clientY - downAt.y);
      if (moved > 8) {
        this.dragDx -= dx;
        this.dragged = true;
      }
      downAt = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent): void => {
      if (downAt && moved <= 8) {
        const rect = stage.getBoundingClientRect();
        this.pointer = toWorld(e.clientX - rect.left, e.clientY - rect.top);
      }
      downAt = null;
    };

    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    this.detach.push(() => {
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up);
      stage.removeEventListener('pointercancel', up);
    });
  }

  /** Solta todos os ouvintes. */
  dispose(): void {
    for (const fn of this.detach) fn();
    this.detach.length = 0;
    this.held.clear();
  }

  /** Um botao esta mantido? */
  isHeld(b: Button): boolean {
    return this.held.has(b);
  }

  /** Um botao desceu neste quadro? */
  wasPressed(b: Button): boolean {
    return this.pressed.has(b);
  }

  /** Cartao tocado: vai na entrada do proximo quadro. */
  selectUnit(id: number): void {
    this.selectId = id;
  }

  /** Passar a vez: vai na entrada do proximo quadro. */
  requestPass(): void {
    this.passReq = true;
  }

  /** Reforco escolhido no menu L (indice em ROLE_ORDER). */
  callRole(idx: number): void {
    this.callReq = idx;
  }

  /** Toque no mapa ja convertido para o mundo (alvo do radio). */
  setPointer(x: number, y: number): void {
    this.pointer = { x, y };
  }

  /** Solta tudo (ao pausar ou trocar de tela). */
  releaseAll(): void {
    this.held.clear();
    this.pressed.clear();
    this.released.clear();
  }

  /** Soldado escolhido pelo teclado neste quadro; -1 se nenhum. */
  takePickSlot(): number {
    const v = this.pickSlot;
    this.pickSlot = -1;
    return v;
  }

  /** Arrasto acumulado da camera; zera ao ler. */
  takeDrag(): number {
    const v = this.dragDx;
    this.dragDx = 0;
    return v;
  }

  /** Monta o FrameInput do quadro. */
  frame(): FrameInput {
    const i = emptyInput();
    i.left = this.held.has('left');
    i.right = this.held.has('right');
    i.up = this.held.has('up');
    i.down = this.held.has('down');
    i.fire = this.held.has('a');
    i.firePressed = this.pressed.has('a');
    i.fireReleased = this.released.has('a');
    i.jump = this.pressed.has('b');
    i.jumpHeld = this.held.has('b');
    i.special = this.pressed.has('r');
    i.nextUnit = this.pressed.has('select');
    i.pointer = this.pointer;
    i.pick = this.pickSlot;
    i.select = this.selectId;
    i.pass = this.passReq;
    i.call = this.callReq;
    return i;
  }

  /** Zera os transientes. Chame no fim de cada quadro. */
  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
    this.pointer = null;
    this.pickSlot = -1;
    this.selectId = -1;
    this.passReq = false;
    this.callReq = -1;
  }
}
