/**
 * Sala online por codigo de 4 letras, conexao direta entre os dois aparelhos
 * (WebRTC via PeerJS; o servidor publico do PeerJS so apresenta um ao outro).
 */

import Peer, { type DataConnection } from 'peerjs';

/** Prefixo dos ids no servidor do PeerJS, para nao colidir com outros apps. */
const PREFIX = 'plastic-soldiers-v1-';
/** Sem letras que confundem (I, O, 0, 1). */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface NetLink {
  send(msg: unknown): void;
  onMessage(fn: (msg: unknown) => void): void;
  onClose(fn: () => void): void;
  close(): void;
}

function makeCode(): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)] ?? 'A';
  return s;
}

function wrap(peer: Peer, conn: DataConnection): NetLink {
  const handlers: ((m: unknown) => void)[] = [];
  const closers: (() => void)[] = [];
  let closed = false;
  const fireClose = (): void => {
    if (closed) return;
    closed = true;
    for (const fn of closers) fn();
  };
  conn.on('data', (d) => {
    for (const fn of handlers) fn(d);
  });
  conn.on('close', fireClose);
  conn.on('error', fireClose);
  peer.on('disconnected', () => {
    // o servidor de apresentacao caiu; a conexao direta continua valendo
  });
  return {
    send: (m) => {
      if (!closed && conn.open) void conn.send(m);
    },
    onMessage: (fn) => handlers.push(fn),
    onClose: (fn) => closers.push(fn),
    close: () => {
      closed = true;
      try {
        conn.close();
      } catch {
        // ja fechada
      }
      peer.destroy();
    },
  };
}

/** Abre uma sala. `code` sai na hora; `guest` resolve quando o amigo entra. */
export function hostRoom(): Promise<{ code: string; guest: Promise<NetLink>; cancel: () => void }> {
  return new Promise((resolve, reject) => {
    const code = makeCode();
    const peer = new Peer(PREFIX + code, { debug: 0 });
    let settled = false;
    peer.on('error', (e) => {
      if (!settled) {
        settled = true;
        peer.destroy();
        // id em uso: tenta outro codigo
        if (e.type === 'unavailable-id') hostRoom().then(resolve, reject);
        else reject(new Error(e.type));
      }
    });
    peer.on('open', () => {
      settled = true;
      const guest = new Promise<NetLink>((ok) => {
        peer.on('connection', (conn) => {
          conn.on('open', () => ok(wrap(peer, conn)));
        });
      });
      resolve({ code, guest, cancel: () => peer.destroy() });
    });
  });
}

/** Entra na sala do amigo pelo codigo. */
export function joinRoom(code: string): Promise<NetLink> {
  return new Promise((resolve, reject) => {
    const peer = new Peer({ debug: 0 });
    const timer = window.setTimeout(() => {
      peer.destroy();
      reject(new Error('tempo esgotado'));
    }, 15_000);
    peer.on('error', (e) => {
      window.clearTimeout(timer);
      peer.destroy();
      reject(new Error(e.type === 'peer-unavailable' ? 'sala não encontrada' : e.type));
    });
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code.trim().toUpperCase(), { reliable: true });
      conn.on('open', () => {
        window.clearTimeout(timer);
        resolve(wrap(peer, conn));
      });
    });
  });
}
