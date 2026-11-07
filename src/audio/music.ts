/**
 * Trilha sonora: duas musicas gravadas (MP3 em public/music) e um
 * sequenciador de trilha de guerra (WebAudio, sem arquivos) para o resto.
 * O sequenciador tem 32 passos em colcheias, lookahead de 0,15 s. Tom menor e
 * grave: metais (dente de serra abafado), baixo de cordas, tímpano no tempo
 * forte e caixa de marcha com rufos.
 *
 * As gravadas tocam num elemento <audio>: no iPhone ele sai mesmo com a chave
 * de silencioso e nao depende do contexto WebAudio estar rodando.
 */

import type { Audio } from './sfx';

/** Trilhas do sequenciador. */
type SynthId = 'menu' | 'battle' | 'areia' | 'cozinha' | 'quarto' | 'boss' | 'tense';
/** Trilhas gravadas. */
export type FileId = 'charge' | 'siege';
export type SongId = SynthId | FileId;

/** Arquivo de cada trilha gravada (relativo a pagina). */
export const FILE_SONGS: Readonly<Record<FileId, string>> = {
  charge: 'music/charge_of_the_green_platoon.mp3',
  siege: 'music/silverware_siege.mp3',
};

/** Trilha da abertura e do menu. */
export const MENU_SONG: SongId = 'charge';

/** Trilha de batalha de cada mapa. */
export const MAP_SONG: Readonly<Record<string, SongId>> = {
  quintal: 'charge',
  areia: 'areia',
  cozinha: 'siege',
  quarto: 'quarto',
  porta: 'siege',
  mesa: 'siege',
  boss1: 'boss',
};

function isFile(id: SongId): id is FileId {
  return id in FILE_SONGS;
}

/** Volume das trilhas gravadas (os efeitos ficam por cima). */
const FILE_VOLUME = 0.5;

interface Song {
  bpm: number;
  /** Notas MIDI; 0 = pausa. */
  mel: readonly number[];
  bass: readonly number[];
  /** Caixa: 1 = batida, 2 = rufo (duas no passo), 0 = nada. */
  snare: readonly number[];
  /** Brilho dos metais (frequencia do passa-baixa). */
  brass: number;
}

const _ = 0;

/** Trilhas em re menor. */
export const SONGS: Readonly<Record<SynthId, Song>> = {
  // marcha lenta e solene
  menu: {
    bpm: 92,
    mel: [62, _, 62, 62, 65, _, 69, _, 67, _, 65, 64, 62, _, _, _, 65, _, 65, 65, 69, _, 72, _, 70, _, 69, 67, 69, _, _, _],
    bass: [38, _, 45, _, 38, _, 45, _, 46, _, 41, _, 45, _, 40, _, 41, _, 48, _, 41, _, 48, _, 46, _, 45, _, 38, _, 45, _],
    snare: [1, _, _, 1, 1, _, 2, _, 1, _, _, 1, 1, _, 2, 2, 1, _, _, 1, 1, _, 2, _, 1, _, 1, 1, 2, 2, 2, 2],
    brass: 1100,
  },
  // ostinato de batalha
  battle: {
    bpm: 108,
    mel: [62, _, _, 62, 64, _, 65, _, 64, _, 62, _, 60, _, 62, _, _, _, 65, _, 67, _, 69, _, 70, _, 69, _, 67, _, 64, _],
    bass: [38, 38, _, 38, 38, _, 38, _, 36, 36, _, 36, 36, _, 36, _, 34, 34, _, 34, 34, _, 34, _, 33, 33, _, 33, 40, _, 45, _],
    snare: [_, _, 1, _, 1, _, 2, _, _, _, 1, _, 1, _, 2, 1, _, _, 1, _, 1, _, 2, _, _, _, 1, _, 2, 2, 2, 2],
    brass: 1300,
  },
  // caixa de areia: escala frigia, cheiro de deserto
  areia: {
    bpm: 100,
    mel: [62, _, 63, 62, _, 60, 62, _, 65, _, 63, _, 62, _, _, _, 62, _, 63, 62, _, 60, 58, _, 57, _, 58, _, 62, _, _, _],
    bass: [38, _, 38, 45, 38, _, 38, _, 39, _, 39, 46, 39, _, 39, _, 38, _, 38, 45, 38, _, 36, _, 33, _, 34, _, 38, _, 45, _],
    snare: [1, _, _, 1, _, _, 1, _, 1, _, _, 1, _, _, 2, _, 1, _, _, 1, _, _, 1, _, 1, _, 1, _, 2, 2, 2, 2],
    brass: 1200,
  },
  // cozinha: marcha rapida e picotada
  cozinha: {
    bpm: 122,
    mel: [69, _, 69, _, 68, _, 69, _, 72, _, 69, _, 65, _, _, _, 67, _, 67, _, 65, _, 64, _, 65, _, 64, _, 62, _, _, _],
    bass: [38, 50, 38, 50, 38, 50, 38, 50, 41, 53, 41, 53, 41, 53, 41, 53, 43, 55, 43, 55, 45, 57, 45, 57, 38, 50, 38, 50, 45, 57, 45, 57],
    snare: [_, _, 1, _, _, _, 1, _, _, _, 1, _, _, _, 2, _, _, _, 1, _, _, _, 1, _, _, _, 1, _, 2, 2, 2, 2],
    brass: 1500,
  },
  // quarto a noite: lenta, de tocaia
  quarto: {
    bpm: 84,
    mel: [74, _, _, 72, 70, _, 69, _, 70, _, 69, _, 67, _, _, _, 65, _, _, 67, 69, _, 70, _, 69, _, 67, _, 62, _, _, _],
    bass: [38, _, _, _, 45, _, _, _, 43, _, _, _, 46, _, _, _, 41, _, _, _, 45, _, _, _, 46, _, _, _, 45, _, 40, _],
    snare: [1, _, _, _, _, _, 2, _, 1, _, _, _, _, _, 2, 2, 1, _, _, _, _, _, 2, _, 1, _, _, 1, 2, 2, 2, 2],
    brass: 900,
  },
  // chefe: metais pesados la embaixo
  boss: {
    bpm: 118,
    mel: [50, _, 50, 53, _, 50, 56, _, 55, _, 53, _, 50, _, _, _, 50, _, 50, 53, _, 50, 56, _, 57, _, 56, _, 55, _, 53, _],
    bass: [26, 26, _, 26, 26, _, 26, 26, 32, 32, _, 32, 31, _, 31, _, 26, 26, _, 26, 26, _, 26, 26, 33, 33, _, 33, 32, _, 31, _],
    snare: [1, _, 1, _, 1, _, 2, _, 1, _, 1, _, 1, _, 2, 2, 1, _, 1, _, 1, _, 2, _, 1, _, 1, _, 2, 2, 2, 2],
    brass: 800,
  },
  // perigo: pulsação insistente
  tense: {
    bpm: 138,
    mel: [69, _, 70, 69, _, _, 65, _, 69, _, 70, 69, _, _, 64, _, 69, _, 72, 70, 69, _, 67, _, 65, _, 64, _, 62, _, 61, _],
    bass: [38, 38, 38, 38, 38, 38, 38, 38, 34, 34, 34, 34, 34, 34, 34, 34, 36, 36, 36, 36, 36, 36, 36, 36, 33, 33, 33, 33, 33, 33, 33, 33],
    snare: [1, _, 1, 1, 1, _, 1, 1, 1, _, 1, 1, 2, 2, 2, 2, 1, _, 1, 1, 1, _, 1, 1, 1, _, 1, 1, 2, 2, 2, 2],
    brass: 1600,
  },
};

/** Converte nota MIDI em hertz. */
function midiHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

const LOOKAHEAD = 0.15;

export class Music {
  private song: SongId | null = null;
  private stepIdx = 0;
  private nextAt = 0;
  /** Elementos das trilhas gravadas, criados na primeira vez. */
  private readonly files = new Map<FileId, HTMLAudioElement>();
  /** Trilha gravada que deveria estar tocando agora. */
  private fileWant: FileId | null = null;

  constructor(private readonly audio: Audio) {}

  /** Qual trilha deve estar tocando, dado o estado do jogo. */
  static pick(opts: { menu: boolean; tense: boolean; map?: string }): SongId {
    if (opts.menu) return MENU_SONG;
    if (opts.tense) return 'tense';
    return (opts.map !== undefined ? MAP_SONG[opts.map] : undefined) ?? 'battle';
  }

  /** Para a trilha atual. */
  stop(): void {
    this.song = null;
    this.fileWant = null;
    for (const el of this.files.values()) el.pause();
  }

  /**
   * Chame em todo gesto do usuario: o navegador (e o iPhone em especial) so
   * deixa um <audio> comecar a tocar dentro de um toque, clique ou tecla.
   */
  kick(): void {
    const id = this.fileWant;
    if (!id || !this.audio.music) return;
    const el = this.element(id);
    if (el.paused) void el.play().catch(() => undefined);
  }

  /** Pagina escondida (outro app, tela bloqueada): pausa; visivel: retoma. */
  hidden(yes: boolean): void {
    if (yes) {
      for (const el of this.files.values()) el.pause();
    } else this.kick();
  }

  private element(id: FileId): HTMLAudioElement {
    let el = this.files.get(id);
    if (!el) {
      el = new window.Audio(`${import.meta.env.BASE_URL}${FILE_SONGS[id]}`);
      el.loop = true;
      el.preload = 'auto';
      el.volume = FILE_VOLUME;
      // tocar dentro da pagina no iPhone, sem abrir o player de tela cheia
      el.setAttribute('playsinline', '');
      this.files.set(id, el);
    }
    return el;
  }

  /** Toca a trilha gravada pedida e pausa as outras. */
  private tickFile(id: FileId | null): void {
    if (id !== this.fileWant) {
      for (const [k, el] of this.files) {
        if (k !== id) el.pause();
      }
      this.fileWant = id;
      if (id) {
        const el = this.element(id);
        el.currentTime = 0;
        // fora de um gesto pode ser recusado: o proximo toque tenta de novo (kick)
        void el.play().catch(() => undefined);
      }
    }
  }

  /** Agenda os proximos passos. Chame uma vez por quadro. */
  tick(want: SongId): void {
    if (!this.audio.music) {
      if (this.fileWant) this.stop();
      return;
    }
    if (isFile(want)) {
      this.tickFile(want);
      this.song = want;
      return;
    }
    this.tickFile(null);
    const ctx = this.audio.context();
    const out = this.audio.output();
    if (!ctx || !out || ctx.state !== 'running') return;
    this.audio.noiseBuffer();

    if (this.song !== want) {
      this.song = want;
      this.stepIdx = 0;
      this.nextAt = ctx.currentTime + 0.06;
    }
    if (this.nextAt < ctx.currentTime - 0.3) this.nextAt = ctx.currentTime + 0.05;

    const S = SONGS[want];
    const dt = 60 / S.bpm / 2;

    while (this.nextAt < ctx.currentTime + LOOKAHEAD) {
      const i = this.stepIdx % 32;
      const t = this.nextAt;

      // metais: duas serras levemente desafinadas, abafadas, com ataque macio
      const mel = S.mel[i] ?? 0;
      if (mel) {
        let len = 1;
        while (len < 4 && (S.mel[(i + len) % 32] ?? 0) === 0) len++;
        const dur = dt * len * 0.92;
        this.voice(ctx, out, midiHz(mel), dur, 'sawtooth', 0.022, t, S.brass, 0.03);
        this.voice(ctx, out, midiHz(mel) * 1.004, dur, 'sawtooth', 0.016, t, S.brass * 0.8, 0.04);
        this.voice(ctx, out, midiHz(mel - 12), dur, 'triangle', 0.02, t, 0, 0.03);
      }
      // baixo de cordas grave
      const bass = S.bass[i] ?? 0;
      if (bass) {
        this.voice(ctx, out, midiHz(bass), dt * 0.95, 'sawtooth', 0.045, t, 320, 0.01);
        this.voice(ctx, out, midiHz(bass - 12), dt * 0.95, 'sine', 0.06, t, 0, 0.01);
      }

      // timpano no tempo forte e no contratempo do compasso
      if (i % 8 === 0) this.timpani(ctx, out, t, 0.16);
      if (i % 16 === 14) this.timpani(ctx, out, t, 0.09);

      const sn = S.snare[i] ?? 0;
      if (sn >= 1) this.snare(ctx, out, t, 0.06);
      if (sn === 2) this.snare(ctx, out, t + dt / 2, 0.04);

      this.stepIdx++;
      this.nextAt += dt;
    }
  }

  private voice(
    ctx: AudioContext,
    out: AudioNode,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    t: number,
    lowpass: number,
    attack: number,
  ): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (lowpass > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      f.Q.value = 1.2;
      o.connect(f).connect(g).connect(out);
    } else o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Timpano: seno grave descendo, com um pouco de ruido abafado. */
  private timpani(ctx: AudioContext, out: AudioNode, t: number, vol: number): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.35);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.52);
    this.noiseAt(ctx, out, t, 0.12, vol * 0.4, 260, 'lowpass');
  }

  /** Caixa de marcha: ruido com corpo em banda media. */
  private snare(ctx: AudioContext, out: AudioNode, t: number, vol: number): void {
    this.noiseAt(ctx, out, t, 0.11, vol, 1800, 'bandpass');
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.06);
    g.gain.setValueAtTime(vol * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.08);
  }

  private noiseAt(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    dur: number,
    vol: number,
    freq: number,
    type: BiquadFilterType,
  ): void {
    const buf = this.audio.noiseBuffer();
    if (!buf) return;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 3);
    s.stop(t + dur);
  }
}
