/**
 * Efeitos sonoros sintetizados com WebAudio. Especificacao secao 12.
 * Sem arquivos: osciladores e um buffer de ruido branco de 2 s.
 * O contexto so nasce no primeiro toque do usuario.
 */

export type SfxName =
  | 'blip'
  | 'type'
  | 'sel'
  | 'shot'
  | 'snipe'
  | 'boom'
  | 'thrw'
  | 'launch'
  | 'bounce'
  | 'ping'
  | 'whistle'
  | 'hurt'
  | 'splash'
  | 'flak'
  | 'radio'
  | 'heal'
  | 'pick'
  | 'thud'
  | 'plane'
  | 'boing'
  | 'alarm'
  | 'clack'
  | 'whoosh'
  | 'flame'
  | 'pew'
  | 'vrum'
  | 'winJingle'
  | 'loseJingle';

/** iPhone ou iPad (o iPad novo se diz Mac, mas tem toque). */
const IS_IOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

let silentUrl: string | null = null;
/** WAV de 0,5 s de silencio (8 kHz, 8 bits), criado uma vez. */
function silentWav(): string {
  if (silentUrl) return silentUrl;
  const n = 4000;
  const b = new DataView(new ArrayBuffer(44 + n));
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  b.setUint32(4, 36 + n, true);
  str(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true);
  b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true);
  b.setUint16(34, 8, true);
  str(36, 'data');
  b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  silentUrl = URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  return silentUrl;
}

export class Audio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  /** Saida mestre: compressor que segura os estrondos graves sem estourar. */
  private out: AudioNode | null = null;
  /** <audio> mudo que segura a sessao de audio do iPhone como midia. */
  private keep: HTMLAudioElement | null = null;
  /** Interruptor escondido que dispara o toque de vibracao do iPhone (iOS 18+). */
  private haptic: HTMLLabelElement | null = null;
  /** Som ligado. */
  sound = true;
  /** Musica ligada. */
  music = true;
  /** Vibracao ligada. */
  vibration = true;

  /** O contexto ja esta tocando (desbloqueado por um gesto). */
  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /**
   * Cria ou retoma o contexto. Chame em todo gesto do usuario (toque, clique,
   * tecla): no iPhone o contexto nasce suspenso, so destrava dentro de um
   * `touchend`/`click` e volta a suspender ao trocar de app ou numa ligacao.
   */
  unlock(): void {
    try {
      // iOS 17+: toca como midia, mesmo com a chave de silencioso ligada
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.25;
        const master = this.ctx.createGain();
        master.gain.value = 1.15;
        comp.connect(master).connect(this.ctx.destination);
        this.out = comp;
      }
      if (this.ctx.state !== 'running') {
        // Safari antigo so destrava tocando algo dentro do gesto: um quadro mudo
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
        // 'interrupted' (iOS, ligacao/troca de app) tambem volta com resume
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      this.ctx = null;
    }
    this.keepAlive();
  }

  /**
   * iPhone: o WebAudio obedece a chave de silencioso e, quando a musica gravada
   * (<audio>) para — ao entrar numa partida com trilha sintetizada —, a sessao
   * de audio volta a "ambiente" e os efeitos somem. Um <audio> mudo em loop
   * mantem a sessao como midia enquanto o jogo esta aberto. So no iOS: no
   * Android ele abriria o controle de midia na barra de notificacoes.
   */
  private keepAlive(): void {
    if (!IS_IOS || (!this.sound && !this.music) || document.hidden) return;
    try {
      if (!this.keep) {
        const el = new window.Audio(silentWav());
        el.loop = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('x-webkit-airplay', 'deny');
        this.keep = el;
      }
      if (this.keep.paused) void this.keep.play().catch(() => undefined);
    } catch {
      // sem <audio>: segue so com o WebAudio
    }
  }

  /** Pagina escondida: pausa o <audio> mudo; visivel: volta no proximo gesto. */
  hidden(yes: boolean): void {
    if (yes) this.keep?.pause();
    else this.unlock();
  }

  /** Contexto, para o sequenciador de musica. */
  context(): AudioContext | null {
    return this.ctx;
  }

  /** No de saida comum (efeitos e musica). */
  output(): AudioNode | null {
    return this.out ?? this.ctx?.destination ?? null;
  }

  /** Buffer de ruido branco, criado uma vez. */
  noiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuf) {
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 4, this.ctx.sampleRate);
      const a = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuf;
  }

  /** Um oscilador com envelope exponencial e deslize opcional. */
  tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.05,
    slide = 0,
    delay = 0,
    lowpass = 0,
  ): void {
    const out = this.output();
    if (!this.ctx || !this.sound || !out) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 0) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (lowpass > 0) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      o.connect(f).connect(g).connect(out);
    } else o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Ruido branco filtrado. */
  noise(dur: number, vol: number, freq = 2000, highpass = false, delay = 0, attack = 0): void {
    const out = this.output();
    if (!this.ctx || !this.sound || !out) return;
    const buf = this.noiseBuffer();
    if (!buf) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = highpass ? 'highpass' : 'lowpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    if (attack > 0) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
    } else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    // ponto de partida sorteado no buffer: cada estrondo soa diferente
    s.start(t, Math.random() * Math.max(0, 3.8 - dur));
    s.stop(t + dur);
  }

  /** Toca um efeito pelo nome. As receitas sao as da especificacao secao 12. */
  play(name: SfxName, arg = 0): void {
    if (!this.ctx || !this.sound) return;
    switch (name) {
      case 'type':
        this.tone(1200, 0.02, 'square', 0.015);
        break;
      case 'blip':
        this.tone(880, 0.05, 'square', 0.04);
        break;
      case 'sel':
        this.tone(660, 0.05, 'square', 0.04);
        this.tone(990, 0.08, 'square', 0.04, 0, 0.05);
        break;
      case 'shot':
        // estalo + corpo grave + eco curto
        this.noise(0.05, 0.35, 2800, true);
        this.noise(0.22, 0.35, 900);
        this.tone(150, 0.12, 'sine', 0.22, -95);
        this.noise(0.35, 0.06, 500, false, 0.07);
        break;
      case 'snipe':
        this.noise(0.08, 0.45, 3000, true);
        this.noise(0.3, 0.4, 1200);
        this.tone(120, 0.25, 'sine', 0.25, -75);
        // eco rolando pelo quintal
        this.noise(0.9, 0.12, 450, false, 0.12, 0.05);
        break;
      case 'boom':
        // estalo, soco sub-grave e estrondo longo que rola
        this.noise(0.09, 0.3, 1800, true);
        this.noise(0.9 + arg * 0.03, 0.75, 320 + arg * 6);
        this.tone(62, 0.9, 'sine', 0.55, -36);
        this.tone(38, 1.1, 'sine', 0.35, -10);
        this.noise(1.8, 0.2, 170, false, 0.12, 0.08);
        break;
      case 'thrw':
        this.tone(320, 0.09, 'triangle', 0.07, 260);
        break;
      case 'launch':
        this.noise(0.7, 0.35, 700, false, 0, 0.04);
        this.tone(90, 0.5, 'sawtooth', 0.06, 160, 0, 500);
        this.tone(60, 0.3, 'sine', 0.25, -25);
        break;
      case 'bounce':
        this.tone(520, 0.03, 'square', 0.03);
        break;
      case 'ping':
        this.tone(1900, 0.05, 'square', 0.04);
        this.tone(1400, 0.06, 'square', 0.03, 0, 0.04);
        break;
      case 'whistle':
        this.tone(1250, 1.4, 'sine', 0.05, -950);
        this.tone(1262, 1.4, 'sine', 0.03, -955);
        break;
      case 'hurt':
        this.tone(210, 0.2, 'sawtooth', 0.07, -120, 0, 900);
        break;
      case 'splash':
        this.noise(0.5, 0.3, 700);
        this.tone(90, 0.2, 'sine', 0.18, -40);
        break;
      case 'flak':
        this.noise(0.06, 0.22, 3000, true);
        this.noise(0.25, 0.18, 600);
        this.tone(110, 0.08, 'sine', 0.12, -50);
        break;
      case 'radio':
        [0, 0.08, 0.16].forEach((d) => this.tone(1200, 0.05, 'square', 0.03, 0, d));
        break;
      case 'heal':
        [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.05, 0, i * 0.07));
        break;
      case 'pick':
        this.tone(784, 0.06, 'square', 0.04);
        this.tone(1175, 0.1, 'square', 0.04, 0, 0.06);
        break;
      case 'thud':
        this.noise(0.22, 0.4, 260);
        this.tone(80, 0.18, 'sine', 0.3, -40);
        break;
      case 'plane':
        // motor grave com batimento de dois cilindros
        this.tone(52, 0.6, 'sawtooth', 0.05, 6, 0, 260);
        this.tone(55, 0.6, 'sawtooth', 0.05, 4, 0, 260);
        break;
      case 'boing':
        this.tone(200, 0.15, 'sine', 0.08, 300);
        break;
      case 'alarm':
        // sirene grave subindo e descendo
        this.tone(330, 0.45, 'sawtooth', 0.04, 260, 0, 1400);
        this.tone(590, 0.45, 'sawtooth', 0.04, -260, 0.45, 1400);
        break;
      case 'clack':
        this.tone(1600, 0.03, 'square', 0.05);
        this.noise(0.06, 0.25, 2500);
        break;
      case 'whoosh':
        this.noise(0.25, 0.12, 700);
        break;
      case 'flame':
        // chiado do lanca-chamas, a cada 5 quadros do jato (MVP noise(.12,.12,900))
        this.noise(0.12, 0.12, 900);
        break;
      case 'pew':
        this.tone(1400, 0.18, 'square', 0.04, -1000);
        break;
      case 'vrum':
        this.tone(55, 0.8, 'sawtooth', 0.08, 25, 0, 300);
        this.tone(41, 0.8, 'square', 0.04, 18, 0, 200);
        break;
      case 'winJingle':
        // toque de clarim
        [392, 523, 659, 784, 659, 784].forEach((f, i) => this.tone(f, i === 5 ? 0.7 : 0.18, 'sawtooth', 0.045, 0, [0, 0.18, 0.36, 0.54, 0.8, 0.98][i], 2200));
        this.tone(98, 1.4, 'sine', 0.2, 0, 0);
        break;
      case 'loseJingle':
        // toque de silencio, lento e grave
        [392, 392, 523, 392, 523, 659].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.06, 0, i * 0.42, 1500));
        this.tone(65, 2.6, 'sine', 0.18, -10, 0);
        break;
      default:
        break;
    }
  }

  /**
   * Vibracao do aparelho. Android: navigator.vibrate. iPhone (o Safari nao tem
   * vibrate): toques curtos do interruptor nativo, que o iOS 18+ acompanha com
   * um toque do motor; mais toques quanto maior o estrondo.
   */
  vibrate(ms: number): void {
    if (!this.vibration) return;
    try {
      // abaixo de ~40 ms muitos celulares nem ligam o motor
      const d = Math.max(40, Math.min(220, Math.round(ms)));
      if (typeof navigator.vibrate === 'function') {
        // estrondo grande: pancada, respiro e o eco do chao tremendo
        navigator.vibrate(d >= 90 ? [d, 40, Math.round(d * 0.45), 30, Math.round(d * 0.2)] : d);
        return;
      }
      if (!IS_IOS) return;
      const taps = d >= 150 ? 3 : d >= 90 ? 2 : 1;
      for (let i = 0; i < taps; i++) {
        if (i === 0) this.iosTap();
        else window.setTimeout(() => this.iosTap(), i * 70);
      }
    } catch {
      // sem vibracao, segue o jogo
    }
  }

  private iosTap(): void {
    if (!this.haptic) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      label.appendChild(input);
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;';
      document.body.appendChild(label);
      this.haptic = label;
    }
    this.haptic.click();
  }
}
