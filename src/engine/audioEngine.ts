import { GoingType, SurfaceType } from '../types/game';

/**
 * 100% 程序化 Web Audio API 賽馬現場立體音效引擎
 * 包含：
 * - 動態群馬奔騰馬蹄節奏（草地/泥地/濕滑場地差異 + 周遭馬群低頻隆隆聲）
 * - 現場看台觀眾歡呼聲浪（最後 450m 直路急速沸騰 + 貼身激鬥加壓）
 * - 破風疾馳聲 & 雨天環境雨聲
 * - 開閘倒數提示音、經典馬會金屬閘門鐘聲＋鐵閘彈開碰撞聲
 * - 響亮清脆打鞭破空聲＋馬匹發力噴氣聲、節奏檔位切換聲、最後直路提示與衝線歡呼號角
 */
export class RaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private packRumbleGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private hoofTimer = 0;
  private hoofStep = 0;
  private packHoofTimer = 0;
  private started = false;
  private isRaining = false;

  public init(isRaining = false) {
    this.isRaining = isRaining;
    if (this.started) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Broadcast master bus with gentle limiter/compressor so sound is punchy and never clips
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;

      // 1. Full-spectrum normalized White Noise buffer (for crisp whip cracks, rain, splashes, crowd)
      const whiteBuf = this.ctx.createBuffer(1, sr * 3, sr);
      const wData = whiteBuf.getChannelData(0);
      for (let i = 0; i < wData.length; i++) {
        wData[i] = Math.random() * 2 - 1;
      }
      this.whiteNoiseBuffer = whiteBuf;

      // 2. Normalized Pink Noise buffer (Paul Kellet's filter -> warm natural stadium roar & wind!)
      const pinkBuf = this.ctx.createBuffer(1, sr * 4, sr);
      const pData = pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let maxAbs = 0.001;
      for (let i = 0; i < pData.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const val = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        pData[i] = val;
        if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
      }
      for (let i = 0; i < pData.length; i++) {
        pData[i] = (pData[i] / maxAbs) * 0.95;
      }
      this.pinkNoiseBuffer = pinkBuf;

      // --- Continuous Layer 1: Racecourse Grandstand Crowd Roar ---
      const crowdSrc = this.ctx.createBufferSource();
      crowdSrc.buffer = pinkBuf;
      crowdSrc.loop = true;
      this.crowdFilter = this.ctx.createBiquadFilter();
      this.crowdFilter.type = 'bandpass';
      this.crowdFilter.frequency.value = 720;
      this.crowdFilter.Q.value = 0.65;
      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.value = 0.09;
      crowdSrc.connect(this.crowdFilter);
      this.crowdFilter.connect(this.crowdGain);
      this.crowdGain.connect(this.masterGain);
      crowdSrc.start();

      // --- Continuous Layer 2: High-Speed Wind Rush ---
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = pinkBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 0.9;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.03;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // --- Continuous Layer 3: Distant Pack Hoof Rumble ---
      const packSrc = this.ctx.createBufferSource();
      packSrc.buffer = pinkBuf;
      packSrc.loop = true;
      const packFilter = this.ctx.createBiquadFilter();
      packFilter.type = 'lowpass';
      packFilter.frequency.value = 170;
      this.packRumbleGain = this.ctx.createGain();
      this.packRumbleGain.gain.value = 0.0;
      packSrc.connect(packFilter);
      packFilter.connect(this.packRumbleGain);
      this.packRumbleGain.connect(this.masterGain);
      packSrc.start();

      // --- Continuous Layer 4: Rain Ambience (if raining) ---
      if (isRaining) {
        const rainSrc = this.ctx.createBufferSource();
        rainSrc.buffer = whiteBuf;
        rainSrc.loop = true;
        const rainFilter = this.ctx.createBiquadFilter();
        rainFilter.type = 'bandpass';
        rainFilter.frequency.value = 2600;
        rainFilter.Q.value = 0.45;
        this.rainGain = this.ctx.createGain();
        this.rainGain.gain.value = 0.075;
        rainSrc.connect(rainFilter);
        rainFilter.connect(this.rainGain);
        this.rainGain.connect(this.masterGain);
        rainSrc.start();
      }

      this.started = true;
    } catch {
      // Fail gracefully if Web Audio is unavailable
    }
  }

  public resume() {
    if (!this.started) {
      this.init(this.isRaining);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isRunning(): boolean {
    return !!this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Pre-start countdown tone */
  public playCountdownBeep(isUrgent = false) {
    this.resume();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isUrgent ? 980 : 660, now);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Authentic HKJC Starting Gate Bell + Metallic Stall Clang + Opening Roar */
  public playGateBell() {
    this.resume();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Metallic electric racing bell (rapid 3-strike shimmer)
    const strikeTimes = [0, 0.09, 0.18];
    const harmonics = [1180, 1775, 2410, 3120];
    strikeTimes.forEach((offset) => {
      harmonics.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.28 / (idx + 1), now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.42);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.45);
      });
    });

    // 2. Heavy iron starting-stall doors slamming open
    if (this.whiteNoiseBuffer) {
      const clangSrc = this.ctx.createBufferSource();
      clangSrc.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now);
      bp.frequency.exponentialRampToValueAtTime(190, now + 0.22);
      bp.Q.value = 2.2;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.65, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      clangSrc.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      clangSrc.start(now, Math.random() * 0.5, 0.26);
    }
  }

  /** Crisp, visceral leather Whip Crack + Air Whoosh + Horse Snort/Surge */
  public playWhipCrack() {
    this.resume();
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Fast air whoosh before the snap (0ms -> 38ms)
    const whooshSrc = this.ctx.createBufferSource();
    whooshSrc.buffer = this.whiteNoiseBuffer;
    const whooshFilter = this.ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.setValueAtTime(420, now);
    whooshFilter.frequency.exponentialRampToValueAtTime(2200, now + 0.045);
    whooshFilter.Q.value = 1.6;
    const whooshGain = this.ctx.createGain();
    whooshGain.gain.setValueAtTime(0.01, now);
    whooshGain.gain.linearRampToValueAtTime(0.45, now + 0.032);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    whooshSrc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(this.masterGain);
    whooshSrc.start(now, Math.random() * 1.2, 0.09);

    // 2. Sharp leather whip SNAP (at +28ms)
    const snapTime = now + 0.028;
    const snapSrc = this.ctx.createBufferSource();
    snapSrc.buffer = this.whiteNoiseBuffer;
    const snapFilter = this.ctx.createBiquadFilter();
    snapFilter.type = 'highpass';
    snapFilter.frequency.setValueAtTime(2100, snapTime);
    snapFilter.frequency.exponentialRampToValueAtTime(680, snapTime + 0.07);
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.95, snapTime);
    snapGain.gain.exponentialRampToValueAtTime(0.001, snapTime + 0.085);
    snapSrc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(this.masterGain);
    snapSrc.start(snapTime, Math.random() * 1.5, 0.1);

    // 3. Punchy mid-body leather slap resonance
    const slapOsc = this.ctx.createOscillator();
    const slapGain = this.ctx.createGain();
    slapOsc.type = 'triangle';
    slapOsc.frequency.setValueAtTime(340, snapTime);
    slapOsc.frequency.exponentialRampToValueAtTime(95, snapTime + 0.065);
    slapGain.gain.setValueAtTime(0.42, snapTime);
    slapGain.gain.exponentialRampToValueAtTime(0.001, snapTime + 0.07);
    slapOsc.connect(slapGain);
    slapGain.connect(this.masterGain);
    slapOsc.start(snapTime);
    slapOsc.stop(snapTime + 0.08);
  }

  /** Subtle tactile audio feedback when shifting pace up/down */
  public playPaceShift(up: boolean) {
    this.resume();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(up ? 390 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(up ? 580 : 215, now + 0.085);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Heavy leather/body shoulder bump sound when horses collide mid-race */
  public playCollisionBump(severity: number) {
    this.resume();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const intensity = Math.max(0.25, Math.min(1.0, severity));

    // Deep muscular chest/shoulder thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(118 + intensity * 45, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    thudGain.gain.setValueAtTime(0.45 * intensity, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.17);

    // Saddle leather & stirrup clack transient
    if (this.whiteNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640 + intensity * 480, now);
      bp.Q.value = 1.8;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28 * intensity, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 1.2, 0.12);
    }
  }

  /** Electric final-straight bell & crowd cheer spike at 400m to go */
  public playFinalStraightCue() {
    this.resume();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.22, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.48);
    });
  }

  /** Finish-line stadium cheer + victorious brass chord for Top 3 / 1st */
  public playFinishCheer(position: number) {
    this.resume();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Stadium roar swell at the finish wire
    if (this.pinkNoiseBuffer) {
      const cheerSrc = this.ctx.createBufferSource();
      cheerSrc.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950, now);
      bp.Q.value = 0.6;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.05, now);
      cg.gain.linearRampToValueAtTime(position <= 3 ? 0.55 : 0.3, now + 0.25);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      cheerSrc.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      cheerSrc.start(now, 0, 1.85);
    }

    // Celebratory HKJC broadcast fanfare if 1st or Top 3
    if (position <= 3) {
      const notes = position === 1 ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
      notes.forEach((f, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.09;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.75);
      });
    }
  }

  public updateContinuous(
    dt: number,
    speedMps: number,
    progressRatio: number,
    surface: SurfaceType,
    going: GoingType,
    isRacing: boolean,
    nearbyRivals = 0
  ) {
    if (!this.ctx || !this.masterGain || !this.started || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Stadium crowd swells dramatically down the final straight (and when battling closely!)
    if (this.crowdGain && this.crowdFilter) {
      const straightCurve = Math.pow(Math.max(0, (progressRatio - 0.52) / 0.48), 1.45);
      const battleBoost = Math.min(0.14, nearbyRivals * 0.035);
      const targetCrowd = isRacing ? 0.1 + straightCurve * 0.42 + battleBoost : 0.06;
      const targetFreq = 620 + straightCurve * 620;
      this.crowdGain.gain.setTargetAtTime(targetCrowd, now, 0.2);
      this.crowdFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
    }

    // 2. Rush of wind scales dynamically with gallop speed
    if (this.windGain && this.windFilter) {
      const speedNorm = Math.max(0, Math.min(1, speedMps / 21));
      const targetWind = isRacing ? 0.04 + speedNorm * speedNorm * 0.28 : 0.02;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.12);
      this.windFilter.frequency.setTargetAtTime(260 + speedNorm * 580, now, 0.15);
    }

    // 3. Thundering pack rumble when surrounded by other galloping horses
    if (this.packRumbleGain) {
      const targetPack = isRacing && speedMps > 6 ? 0.08 + Math.min(0.28, nearbyRivals * 0.075) : 0.0;
      this.packRumbleGain.gain.setTargetAtTime(targetPack, now, 0.15);
    }

    // 4. Crisp 4-beat gallop hoofbeats for player's thoroughbred
    if (isRacing && speedMps > 3.5) {
      const strideInterval = Math.max(0.072, 0.19 - (speedMps / 23) * 0.105);
      this.hoofTimer += dt;
      if (this.hoofTimer >= strideInterval) {
        this.hoofTimer %= strideInterval;
        this.triggerHoofbeat(surface, going, this.hoofStep % 4, 1.0);
        this.hoofStep++;
      }

      // Secondary offset rival hoofbeats when racing inside the pack!
      if (nearbyRivals > 0) {
        this.packHoofTimer += dt;
        const packInterval = strideInterval * 1.18;
        if (this.packHoofTimer >= packInterval) {
          this.packHoofTimer %= packInterval;
          const packVol = Math.min(0.55, 0.2 + nearbyRivals * 0.11);
          this.triggerHoofbeat(surface, going, (this.hoofStep + 1) % 4, packVol);
        }
      }
    }
  }

  private triggerHoofbeat(
    surface: SurfaceType,
    going: GoingType,
    beatIndex: number,
    volumeScale: number
  ) {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const isWet = going === 'soft' || going === 'yielding' || going === 'muddy_dirt';

    // Authentic 4-beat gallop accent pattern: ba-da-DUM-dum
    const accent =
      (beatIndex === 0 ? 1.25 : beatIndex === 1 ? 0.88 : beatIndex === 2 ? 1.05 : 0.7) *
      volumeScale;

    // Deep punchy hoof-ground impact thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    const baseFreq = surface === 'dirt' ? 128 : isWet ? 105 : 148;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * (0.93 + Math.random() * 0.14), now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.058);

    oscGain.gain.setValueAtTime(0.38 * accent, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.072);

    // Crisp turf / sand / wet mud kickback transient using full-spectrum white noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isWet ? 1750 : surface === 'dirt' ? 1050 : 760;
    filter.Q.value = isWet ? 1.1 : 0.85;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime((isWet ? 0.34 : surface === 'dirt' ? 0.26 : 0.21) * accent, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now, Math.random() * 1.8, 0.075);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.started = false;
  }
}
