/**
 * MasalaArcade Reusable Comedy Audio Manager
 * Supports local MP3/OGG voice clips (via manifest.json), Web Audio procedural cartoon SFX,
 * user-gesture audio unlock, mute/volume persistence, cooldowns, non-overlapping voice playback,
 * and non-repetitive random selection.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'masalaarcade_audio_prefs';

  class MasalaAudioManager {
    constructor(options = {}) {
      this.manifestUrl = options.manifestUrl || 'assets/audio/manifest.json';
      this.basePath = options.basePath || 'assets/audio/';
      this.manifest = null;
      this.ctx = null;
      this.unlocked = false;
      this.activeVoice = null;
      this.activeBuzzNode = null;
      this.spriteBuffers = { main: null, machar: null };
      this.spritesLoading = false;
      this.lastGlobalVoiceAt = 0;
      this.lastTriggerAt = {};
      this.lastClipIdByTrigger = {};
      this.preferredExt = this._detectAudioFormat();
      this.prefs = this._loadPrefs();
      this.onReaction = typeof options.onReaction === 'function' ? options.onReaction : null;
    }

    _detectAudioFormat() {
      if (typeof Audio === 'undefined') return 'mp3';
      try {
        const probe = new Audio();
        if (probe.canPlayType('audio/ogg; codecs="vorbis"').replace(/no/i, '')) return 'ogg';
        if (probe.canPlayType('audio/mpeg').replace(/no/i, '')) return 'mp3';
      } catch (_) {
        // Fallback safely
      }
      return 'mp3';
    }

    _loadPrefs() {
      const defaults = { muted: false, masterVolume: 0.85, sfxVolume: 0.8, voiceVolume: 0.95 };
      try {
        const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return {
          muted: Boolean(parsed.muted),
          masterVolume: this._clamp01(parsed.masterVolume, defaults.masterVolume),
          sfxVolume: this._clamp01(parsed.sfxVolume, defaults.sfxVolume),
          voiceVolume: this._clamp01(parsed.voiceVolume, defaults.voiceVolume)
        };
      } catch (_) {
        return defaults;
      }
    }

    _savePrefs() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
        }
      } catch (_) {
        // Ignore storage quota / private mode issues
      }
    }

    _clamp01(val, fallback) {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
    }

    async init() {
      try {
        const res = await fetch(this.manifestUrl, { cache: 'no-cache' });
        if (res.ok) {
          this.manifest = await res.json();
          if (this.manifest && this.manifest.basePath) {
            this.basePath = this.manifest.basePath;
          }
        }
      } catch (_) {
        // Manifest optional; procedural SFX & fallback lines still work
      }
    }

    unlock() {
      if (!this.ctx && (global.AudioContext || global.webkitAudioContext)) {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        try {
          this.ctx = new Ctx();
        } catch (_) {
          this.ctx = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      this._loadSpriteBuffers();
    }

    _loadSpriteBuffers() {
      if (this.spritesLoading || !this.ctx) return;
      this.spritesLoading = true;
      const load = (url, key) => {
        fetch(url)
          .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
          .then(buf => this.ctx.decodeAudioData(buf))
          .then(decoded => {
            this.spriteBuffers[key] = decoded;
          })
          .catch(() => {
            // Keep procedural fallback if decode fails
          });
      };
      load(`${this.basePath}master-cuter-sounds.mp3`, 'main');
      load(`${this.basePath}hit-machar-sound.mp3`, 'machar');
    }

    isMuted() {
      return this.prefs.muted;
    }

    setMuted(muted) {
      this.prefs.muted = Boolean(muted);
      if (this.prefs.muted) {
        this.stopVoice();
        this.stopMacharBuzz();
      }
      this._savePrefs();
      return this.prefs.muted;
    }

    toggleMute() {
      return this.setMuted(!this.prefs.muted);
    }

    getVolume() {
      return this.prefs.masterVolume;
    }

    setVolume(vol) {
      this.prefs.masterVolume = this._clamp01(vol, this.prefs.masterVolume);
      if (this.activeVoice) {
        this.activeVoice.volume = this._effectiveVoiceVolume();
      }
      this._savePrefs();
      return this.prefs.masterVolume;
    }

    _effectiveSfxVolume() {
      if (this.prefs.muted) return 0;
      return this.prefs.masterVolume * this.prefs.sfxVolume;
    }

    _effectiveVoiceVolume() {
      if (this.prefs.muted) return 0;
      return this.prefs.masterVolume * this.prefs.voiceVolume;
    }

    stopVoice() {
      if (this.activeVoice) {
        try {
          this.activeVoice.pause();
          this.activeVoice.currentTime = 0;
        } catch (_) {
          // Ignore
        }
        this.activeVoice = null;
      }
    }

    /**
     * Trigger a comedy voice reaction (plus optional callback for comic bubble).
     * Respects global & per-trigger cooldowns, non-overlapping playback, and anti-repeat.
     */
    triggerReaction(triggerName, options = {}) {
      const now = performance.now();
      const force = Boolean(options.force);
      const cooldowns = (this.manifest && this.manifest.cooldownsMs) || {};
      const globalCooldown = cooldowns.globalVoice ?? 2800;
      const triggerCooldown = cooldowns[triggerName] ?? 3500;

      if (!force) {
        if (now - this.lastGlobalVoiceAt < globalCooldown) return null;
        if (now - (this.lastTriggerAt[triggerName] || 0) < triggerCooldown) return null;
        if (this.activeVoice && !this.activeVoice.paused && !this.activeVoice.ended) return null;
      }

      const pool = this._getReactionPool(triggerName);
      if (!pool.length) return null;

      const lastId = this.lastClipIdByTrigger[triggerName];
      const candidates = pool.length > 1 ? pool.filter(item => item.id !== lastId) : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];

      this.lastGlobalVoiceAt = now;
      this.lastTriggerAt[triggerName] = now;
      this.lastClipIdByTrigger[triggerName] = chosen.id;

      if (this.onReaction) {
        this.onReaction({ trigger: triggerName, id: chosen.id, text: chosen.text });
      }

      if (this.unlocked && !this.prefs.muted && chosen.recorded && chosen.file && typeof Audio !== 'undefined') {
        this.stopVoice();
        const url = `${this.basePath}${chosen.file}.${this.preferredExt}`;
        const audio = new Audio(url);
        audio.volume = this._effectiveVoiceVolume();
        audio.addEventListener('ended', () => {
          if (this.activeVoice === audio) this.activeVoice = null;
        });
        audio.addEventListener('error', () => {
          if (this.activeVoice === audio) this.activeVoice = null;
        });
        this.activeVoice = audio;
        audio.play().catch(() => {
          if (this.activeVoice === audio) this.activeVoice = null;
        });
      }

      return chosen;
    }

    _getReactionPool(triggerName) {
      if (this.manifest && this.manifest.triggers && Array.isArray(this.manifest.triggers[triggerName])) {
        return this.manifest.triggers[triggerName];
      }
      return [];
    }

    stopMacharBuzz() {
      if (this.activeBuzzNode) {
        try {
          this.activeBuzzNode.stop();
        } catch (_) {
          // Ignore
        }
        this.activeBuzzNode = null;
      }
    }

    playMacharBuzz() {
      if (!this.unlocked || this.prefs.muted || !this.ctx || !this.spriteBuffers.machar) return;
      if (this.activeBuzzNode) return;
      const vol = this._effectiveSfxVolume() * 0.75;
      if (vol <= 0.001) return;

      const clips = [
        { start: 0.0, dur: 3.82 },
        { start: 4.0, dur: 4.67 }
      ];
      const clip = clips[Math.floor(Math.random() * clips.length)];
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.spriteBuffers.machar;
        const gain = this.ctx.createGain();
        gain.gain.value = vol;
        src.connect(gain);
        gain.connect(this.ctx.destination);
        src.onended = () => {
          if (this.activeBuzzNode === src) this.activeBuzzNode = null;
        };
        this.activeBuzzNode = src;
        src.start(0, clip.start, clip.dur);
      } catch (_) {
        this.activeBuzzNode = null;
      }
    }

    _playSpriteSlice(bufferKey, start, dur, vol) {
      if (!this.ctx || !this.spriteBuffers[bufferKey]) return false;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.spriteBuffers[bufferKey];
        const gain = this.ctx.createGain();
        gain.gain.value = vol;
        src.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(0, start, dur);
        return true;
      } catch (_) {
        return false;
      }
    }

    /**
     * Play Hit Machar local audio sprites + procedural cartoon SFX using Web Audio API.
     */
    playSfx(name) {
      if (!this.unlocked || this.prefs.muted || !this.ctx) return;
      const vol = this._effectiveSfxVolume();
      if (vol <= 0.001) return;

      const t = this.ctx.currentTime;
      switch (name) {
        case 'slap':
          if (!this._playSpriteSlice('main', 83, 1.48, vol)) {
            this._playSlap(t, vol);
          }
          break;
        case 'miss':
          if (!this._playSpriteSlice('main', 85, 1.49, vol)) {
            this._playWhoosh(t, vol * 0.55);
          }
          break;
        case 'combo':
          this._playArpeggio(t, vol * 0.55, [523.25, 659.25, 783.99, 1046.5], 0.055);
          break;
        case 'bonus':
          this._playArpeggio(t, vol * 0.65, [587.33, 739.99, 880, 1174.66, 1479.98], 0.06);
          break;
        case 'escape':
          this._playSlide(t, vol * 0.45, 520, 190, 0.28, 'triangle');
          break;
        case 'life_lost':
          this._playArpeggio(t, vol * 0.6, [392, 349.23, 311.13, 261.63], 0.09, 'sawtooth');
          break;
        case 'gameover':
          this._playArpeggio(t, vol * 0.65, [392, 369.99, 349.23, 293.66], 0.14, 'triangle');
          break;
        case 'highscore':
          this._playArpeggio(t, vol * 0.7, [523.25, 659.25, 783.99, 1046.5, 1318.5], 0.075, 'triangle');
          break;
        case 'click':
          this._playTone(t, vol * 0.35, 660, 0.05, 'sine');
          break;
        default:
          break;
      }
    }

    _playSlap(t, vol) {
      // Crisp comic thwack + boing
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, t);
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol * 0.85, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(t);

      // Pop pitch
      this._playSlide(t, vol * 0.45, 240, 520, 0.08, 'sine');
    }

    _playWhoosh(t, vol) {
      this._playSlide(t, vol * 0.4, 420, 180, 0.11, 'sine');
    }

    _playSlide(t, vol, startFreq, endFreq, dur, type) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    }

    _playTone(t, vol, freq, dur, type) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    }

    _playArpeggio(t, vol, freqs, stepDur, type) {
      freqs.forEach((f, idx) => {
        this._playTone(t + idx * stepDur, vol, f, stepDur * 1.4, type || 'triangle');
      });
    }
  }

  global.MasalaAudioManager = MasalaAudioManager;
})(window);
