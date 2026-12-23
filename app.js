/**
 * app.js - PulseRemind Interval Task Reminder Engine
 * Built for Anil Dutta - Google Projects
 * Web Audio API synthesizer, Web Speech Synthesis (Hindi & English Voice-Over),
 * Interval Task Scheduler, PIN Security & Profile Management
 */

// ==========================================
// 1. VOICE & SPEECH SYNTHESIS ENGINE (HINDI & ENGLISH)
// ==========================================
class VoiceEngine {
  constructor() {
    this.synth = window.speechSynthesis || null;
    this.voices = [];
    this.isSpeaking = false;
    this.initVoices();
    if (this.synth && this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = () => this.initVoices();
    }
  }

  initVoices() {
    if (!this.synth) return;
    this.voices = this.synth.getVoices();
  }

  getVoice(langCode) {
    if (!this.voices || this.voices.length === 0) {
      this.initVoices();
    }
    const clean = (langCode || 'en').toLowerCase();

    // 1. Punjabi voice matching (pa, pa-IN, Punjabi, Panjabi, etc.)
    if (clean === 'pa' || clean.includes('pa') || clean.includes('punj') || clean.includes('panj')) {
      const paVoice = this.voices.find(v => {
        const vl = (v.lang || '').toLowerCase();
        const vn = (v.name || '').toLowerCase();
        return vl.startsWith('pa') || vl.includes('pa-') || vl.includes('pa_') ||
               vn.includes('punjabi') || vn.includes('panjabi') || vn.includes('ਪੰਜਾਬੀ');
      });
      if (paVoice) return paVoice;

      // Fallback 1: Indian Hindi voice (shares Indic phonetics)
      const hiVoice = this.voices.find(v => (v.lang || '').toLowerCase().includes('hi'));
      if (hiVoice) return hiVoice;

      // Fallback 2: Indian English voice
      const indVoice = this.voices.find(v => (v.lang || '').toLowerCase().includes('in'));
      if (indVoice) return indVoice;
    }

    // 2. Hindi voice matching
    if (clean === 'hi' || clean.includes('hi')) {
      const hiVoice = this.voices.find(v => (v.lang || '').toLowerCase().includes('hi'));
      if (hiVoice) return hiVoice;
      const indVoice = this.voices.find(v => (v.lang || '').toLowerCase().includes('in'));
      if (indVoice) return indVoice;
    }

    // 3. English voice: prefer Indian, UK, or US English
    const enVoice = this.voices.find(v => (v.lang || '').toLowerCase() === 'en-in') ||
                    this.voices.find(v => (v.lang || '').toLowerCase() === 'en-gb') ||
                    this.voices.find(v => (v.lang || '').toLowerCase().startsWith('en'));
    return enVoice || null;
  }

  speak(text, lang = 'en', onDone = null) {
    if (!this.synth || !text) {
      if (onDone) onDone();
      return;
    }
    try {
      if (this.synth.paused) {
        this.synth.resume();
      }
      this.synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.92; // Clear, measured, pleasant cadence
      utterance.pitch = 1.0;

      const isPa = (lang === 'pa' || lang.includes('pa') || lang.includes('punj') || lang.includes('panj'));
      const isHi = (lang === 'hi' || lang.includes('hi'));
      utterance.lang = isPa ? 'pa-IN' : (isHi ? 'hi-IN' : 'en-US');

      const matchedVoice = this.getVoice(lang);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onend = () => {
        this.isSpeaking = false;
        if (onDone) onDone();
      };
      utterance.onerror = (e) => {
        this.isSpeaking = false;
        if (onDone) onDone();
      };

      this.isSpeaking = true;
      this.synth.speak(utterance);
    } catch (e) {
      console.warn('[VoiceEngine] Speech error:', e);
      if (onDone) onDone();
    }
  }

  speakSequence(items, onComplete = null) {
    if (!items || items.length === 0) {
      if (onComplete) onComplete();
      return;
    }
    let idx = 0;
    const playNext = () => {
      if (idx >= items.length) {
        if (onComplete) onComplete();
        return;
      }
      const item = items[idx++];
      this.speak(item.text, item.lang, () => {
        setTimeout(playNext, 450); // slight pause between sentences
      });
    };
    playNext();
  }

  speakTask(task, onDone = null) {
    const lang = task.speechLang || 'both';
    const textEn = task.speechTextEn || `Time to ${task.title}. ${task.description || ''}`;
    const textHi = task.speechTextHi || `${task.title} का समय हो गया है।`;
    const textPa = task.speechTextPa || `${task.title} ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ।`;

    if (lang === 'pa') {
      this.speak(textPa, 'pa', onDone);
    } else if (lang === 'hi') {
      this.speak(textHi, 'hi', onDone);
    } else if (lang === 'en') {
      this.speak(textEn, 'en', onDone);
    } else if (lang === 'en_pa') {
      // Bilingual: English prompt first, then Punjabi prompt
      this.speakSequence([
        { text: textEn, lang: 'en' },
        { text: textPa, lang: 'pa' }
      ], onDone);
    } else if (lang === 'all') {
      // Trilingual: English, Hindi, and Punjabi prompts
      this.speakSequence([
        { text: textEn, lang: 'en' },
        { text: textHi, lang: 'hi' },
        { text: textPa, lang: 'pa' }
      ], onDone);
    } else {
      // Bilingual: English prompt first, then Hindi prompt
      this.speakSequence([
        { text: textEn, lang: 'en' },
        { text: textHi, lang: 'hi' }
      ], onDone);
    }
  }

  stop() {
    if (this.synth) {
      this.synth.cancel();
      this.isSpeaking = false;
    }
  }
}

// ==========================================
// 2. SOUND & AUDIO SYNTHESIS ENGINE
// ==========================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.voice = new VoiceEngine();
    this.volume = 0.85;
    this.isMuted = false;
    this.isUnlocked = false;
    this.activeAlarmInterval = null;
    this.activeTask = null;
    this.audioInitListeners = [];
  }

  async initAudio() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (e) {
        console.warn('[SoundEngine] AudioContext resume failed:', e);
      }
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.isUnlocked = true;
      this.notifyInit();
    }
    return this.isUnlocked;
  }

  notifyInit() {
    this.audioInitListeners.forEach(fn => fn(this.isUnlocked));
  }

  onUnlocked(fn) {
    this.audioInitListeners.push(fn);
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, parseFloat(val)));
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.voice.stop();
    }
    return this.isMuted;
  }

  playTone(toneName = 'chime', customVol = null) {
    this.initAudio();
    if (this.isMuted || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const baseVol = (customVol !== null ? customVol : this.volume);
    if (baseVol <= 0) return;

    const now = this.ctx.currentTime;

    switch (toneName) {
      case 'digital':
        this._playDigitalBeep(now, baseVol);
        break;
      case 'bell':
        this._playZenBell(now, baseVol);
        break;
      case 'marimba':
        this._playMarimba(now, baseVol);
        break;
      case 'harpsichord':
        this._playHarpsichord(now, baseVol);
        break;
      case 'echo':
        this._playRadarEcho(now, baseVol);
        break;
      case 'urgent':
        this._playUrgentSiren(now, baseVol);
        break;
      case 'completion':
        this._playCompletionChime(now, baseVol);
        break;
      case 'chime':
      default:
        this._playCrystalChime(now, baseVol);
        break;
    }
  }

  // 1. Crystal Chime: 4-tone harmonic bell
  _playCrystalChime(t, vol) {
    const freqs = [587.33, 739.99, 880.00, 1174.66]; // D5, F#5, A5, D6
    freqs.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.12);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, t);

      gain.gain.setValueAtTime(0, t + idx * 0.12);
      gain.gain.linearRampToValueAtTime(vol * 0.35, t + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.12 + 1.6);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + idx * 0.12);
      osc.stop(t + idx * 0.12 + 1.7);
    });
  }

  // 2. Digital Beep: Classic electronic double-beep sequence
  _playDigitalBeep(t, vol) {
    const beeps = [0, 0.15, 0.45, 0.60, 0.90, 1.05];
    beeps.forEach(delay => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(1046.5, t + delay); // C6

      gain.gain.setValueAtTime(0, t + delay);
      gain.gain.linearRampToValueAtTime(vol * 0.22, t + delay + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + delay);
      osc.stop(t + delay + 0.09);
    });
  }

  // 3. Zen Bell: Singing bowl resonant ring
  _playZenBell(t, vol) {
    const freqs = [432.0, 864.0, 1296.0, 1728.0];
    const amplitudes = [0.4, 0.2, 0.08, 0.03];

    freqs.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol * amplitudes[i], t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + 2.9);
    });
  }

  // 4. Marimba: Cheerful wooden mallet pluck
  _playMarimba(t, vol) {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.1);

      gain.gain.setValueAtTime(0, t + i * 0.1);
      gain.gain.linearRampToValueAtTime(vol * 0.45, t + i * 0.1 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.1 + 0.7);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + i * 0.1);
      osc.stop(t + i * 0.1 + 0.75);
    });
  }

  // 5. Harpsichord / Harp: Cascading arpeggio
  _playHarpsichord(t, vol) {
    const notes = [440, 554.37, 659.25, 880, 1108.73]; // A4, C#5, E5, A5, C#6
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);

      gain.gain.setValueAtTime(0, t + i * 0.09);
      gain.gain.linearRampToValueAtTime(vol * 0.18, t + i * 0.09 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.9);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.95);
    });
  }

  // 6. Radar Echo: High tech ping with delay
  _playRadarEcho(t, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.18);

    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol * 0.4, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 1.25);
  }

  // 7. Urgent Siren: Alternating two-tone alert
  _playUrgentSiren(t, vol) {
    const pulses = [
      { f: 880, start: 0, dur: 0.18 },
      { f: 660, start: 0.22, dur: 0.18 },
      { f: 880, start: 0.44, dur: 0.18 },
      { f: 660, start: 0.66, dur: 0.24 }
    ];
    pulses.forEach(p => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(p.f, t + p.start);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);

      gain.gain.setValueAtTime(0, t + p.start);
      gain.gain.linearRampToValueAtTime(vol * 0.25, t + p.start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + p.start + p.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + p.start);
      osc.stop(t + p.start + p.dur + 0.05);
    });
  }

  // 8. Reward / Completion Chime
  _playCompletionChime(t, vol) {
    const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.5]; // C5, E5, G5, C6, E6
    freqs.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.08);

      gain.gain.setValueAtTime(0, t + idx * 0.08);
      gain.gain.linearRampToValueAtTime(vol * 0.35, t + idx * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.08 + 1.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + idx * 0.08);
      osc.stop(t + idx * 0.08 + 1.3);
    });
  }

  startAlarm(task) {
    this.stopAlarm();
    this.activeTask = task;
    this.initAudio();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const alertType = task.alertType || 'both'; // 'both', 'voice', or 'sound'
    const tone = task.soundTone || 'chime';

    const triggerCycle = () => {
      if (this.isMuted) return;

      if (alertType === 'sound') {
        this.playTone(tone);
      } else if (alertType === 'voice') {
        this.voice.speakTask(task);
      } else {
        // 'both': First play an attention chime, followed immediately by the spoken voice announcement!
        this.playTone(tone);
        setTimeout(() => {
          if (this.activeTask && this.activeTask.id === task.id && !this.isMuted) {
            this.voice.speakTask(task);
          }
        }, 900);
      }
    };

    // Immediate first trigger
    triggerCycle();

    // Loop interval: if voice is involved, allow 8.5s for speech; if sound only, 3.5s
    const repeatIntervalMs = (alertType === 'sound') ? 3500 : 8500;
    this.activeAlarmInterval = setInterval(triggerCycle, repeatIntervalMs);

    // Safety timeout: stop continuous ringing after 60 seconds if unacknowledged
    this.alarmTimeout = setTimeout(() => {
      this.stopAlarm();
    }, 60000);
  }

  stopAlarm() {
    if (this.activeAlarmInterval) {
      clearInterval(this.activeAlarmInterval);
      this.activeAlarmInterval = null;
    }
    if (this.alarmTimeout) {
      clearTimeout(this.alarmTimeout);
      this.alarmTimeout = null;
    }
    if (this.voice) {
      this.voice.stop();
    }
    this.activeTask = null;
  }
}

// ==========================================
// 3. DATA STORE & API CLIENT
// ==========================================
class DataStore {
  constructor() {
    this.isApiAvailable = false;
    this.profiles = [];
    this.currentProfile = null;
    this.tasks = [];
  }

  async checkApiHealth() {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        this.isApiAvailable = true;
        console.log('[DataStore] Connected to PulseRemind FastAPI backend.');
        return true;
      }
    } catch (e) {
      this.isApiAvailable = false;
      console.log('[DataStore] Running in browser standalone mode (localStorage fallback).');
    }
    return false;
  }

  async loadProfiles() {
    if (this.isApiAvailable) {
      try {
        const res = await fetch('/api/profiles');
        if (res.ok) {
          const list = await res.json();
          if (list && list.length > 0) {
            this.profiles = list;
            return list;
          }
        }
      } catch (e) {
        console.warn('API loadProfiles failed, falling back to localStorage');
      }
    }

    // LocalStorage fallback
    try {
      const raw = localStorage.getItem('pulseremind_profiles');
      if (raw) {
        this.profiles = JSON.parse(raw);
        return this.profiles;
      }
    } catch (e) {}

    // Default Profile
    const defaultProfile = {
      id: 'default-profile',
      name: 'Anil Dutta',
      avatar: '👤',
      pin: '',
      pinEnabled: false,
      voiceLang: 'en',
      autoLockMinutes: 0,
      volume: 0.85,
      alarmSound: 'chime',
      soundRepeatCount: 3,
      soundEnabled: true,
      notificationsEnabled: true,
      theme: 'dark',
      createdAt: new Date().toISOString()
    };
    this.profiles = [defaultProfile];
    this.saveProfilesLocal();
    return this.profiles;
  }

  saveProfilesLocal() {
    try {
      localStorage.setItem('pulseremind_profiles', JSON.stringify(this.profiles));
    } catch (e) {}
  }

  async verifyPin(profileId, pin) {
    if (this.isApiAvailable) {
      try {
        const res = await fetch('/api/verify-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId, pin })
        });
        const data = await res.json();
        return data.success === true;
      } catch (e) {
        console.warn('API verify-pin failed, checking local');
      }
    }

    // Local check - PIN is removed, always succeeds
    return true;
  }

  async changePin(profileId, oldPin, newPin) {
    return true;
  }

  async createProfile(data) {
    if (this.isApiAvailable) {
      try {
        const res = await fetch('/api/profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        if (res.ok) {
          const newProf = await res.json();
          this.profiles.push(newProf);
          return newProf;
        }
      } catch (e) {
        console.warn('API createProfile failed');
      }
    }

    // Local create
    const newId = `profile-${Date.now()}`;
    const newProf = {
      id: newId,
      name: data.name,
      avatar: data.avatar || '👤',
      pin: '',
      pinEnabled: false,
      voiceLang: data.voiceLang || 'en',
      autoLockMinutes: 0,
      volume: data.volume || 0.85,
      alarmSound: data.alarmSound || 'chime',
      soundRepeatCount: 3,
      soundEnabled: true,
      notificationsEnabled: true,
      theme: 'dark',
      createdAt: new Date().toISOString()
    };
    this.profiles.push(newProf);
    this.saveProfilesLocal();

    // Also populate default tasks for this local profile
    const defTasks = this.getDefaultTasksForProfile(newId);
    this.tasks = [...this.tasks, ...defTasks];
    this.saveTasksLocal();

    return newProf;
  }

  async updateProfile(profileId, patch) {
    if (this.isApiAvailable) {
      try {
        const res = await fetch(`/api/profiles/${profileId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch)
        });
        if (res.ok) {
          const updated = await res.json();
          const idx = this.profiles.findIndex(p => p.id === profileId);
          if (idx !== -1) this.profiles[idx] = { ...this.profiles[idx], ...updated };
          return this.profiles[idx];
        }
      } catch (e) {
        console.warn('API updateProfile failed');
      }
    }

    // Local update
    const p = this.profiles.find(x => x.id === profileId);
    if (p) {
      Object.assign(p, patch);
      this.saveProfilesLocal();
      return p;
    }
  }

  getDefaultTasksForProfile(profileId) {
    return [
      {
        id: `${profileId}-task-water`,
        profileId: profileId,
        title: "Drink Water",
        category: "Hydration",
        icon: "💧",
        description: "Drink a 250ml glass of fresh water to keep your body and brain hydrated.",
        startTime: "08:30",
        endTime: "19:30",
        intervalMinutes: 45,
        soundTone: "marimba",
        alertType: "both",
        speechLang: "both",
        speechTextEn: "Time to drink water! Please take a glass of fresh water to stay hydrated.",
        speechTextHi: "पानी पीने का समय हो गया है! कृपया एक गिलास ताज़ा पानी पिएं और स्वस्थ रहें।",
        speechTextPa: "ਪਾਣੀ ਪੀਣ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਗਿਲਾਸ ਤਾਜ਼ਾ ਪਾਣੀ ਪੀਓ ਅਤੇ ਤੰਦਰੁਸਤ ਰਹੋ।",
        enabled: true,
        color: "sky",
        completedCountToday: 0,
        lastCompletedAt: null,
        lastTriggeredAt: null,
        snoozedUntil: null
      },
      {
        id: `${profileId}-task-walk`,
        profileId: profileId,
        title: "Standup and walk",
        category: "Movement",
        icon: "🚶",
        description: "Break sedentary posture! Stand up, walk around for 2 minutes to boost circulation and relieve spine pressure.",
        startTime: "09:00",
        endTime: "18:00",
        intervalMinutes: 60,
        soundTone: "digital",
        alertType: "both",
        speechLang: "both",
        speechTextEn: "Time to stand up and walk! Take a 2-minute walking break to improve blood circulation.",
        speechTextHi: "उठने और टहलने का समय हो गया है! दो मिनट के लिए टहलिए और सक्रिय रहिए।",
        speechTextPa: "ਉੱਠਣ ਅਤੇ ਟਹਿਲਣ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਬਲੱਡ ਸਰਕੂਲੇਸ਼ਨ ਵਧੀਆ ਰੱਖਣ ਲਈ ਦੋ ਮਿੰਟ ਲਈ ਸੈਰ ਕਰੋ।",
        enabled: true,
        color: "emerald",
        completedCountToday: 0,
        lastCompletedAt: null,
        lastTriggeredAt: null,
        snoozedUntil: null
      },
      {
        id: `${profileId}-task-stretch`,
        profileId: profileId,
        title: "Stretch your body",
        category: "Flexibility",
        icon: "🧘",
        description: "Release physical muscle tension! Roll shoulders back, gently stretch neck, wrists, lower back, and hamstrings.",
        startTime: "09:30",
        endTime: "18:30",
        intervalMinutes: 90,
        soundTone: "bell",
        alertType: "both",
        speechLang: "both",
        speechTextEn: "Time to stretch your body! Roll your shoulders back and relax your muscles.",
        speechTextHi: "शरीर को स्ट्रेच करने का समय हो गया है! अपने कंधों और मांसपेशियों को आराम दीजिए।",
        speechTextPa: "ਸਰੀਰ ਨੂੰ ਸਟ੍ਰੈਚ ਕਰਨ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਆਪਣੇ ਮੋਢਿਆਂ, ਗਰਦਨ ਅਤੇ ਮਾਸਪੇਸ਼ੀਆਂ ਨੂੰ ਆਰਾਮ ਦਿਓ।",
        enabled: true,
        color: "amber",
        completedCountToday: 0,
        lastCompletedAt: null,
        lastTriggeredAt: null,
        snoozedUntil: null
      }
    ];
  }

  async loadTasks(profileId) {
    if (this.isApiAvailable) {
      try {
        const res = await fetch(`/api/tasks?profileId=${encodeURIComponent(profileId)}`);
        if (res.ok) {
          const list = await res.json();
          if (list && list.length > 0) {
            this.tasks = list;
            return list;
          }
        }
      } catch (e) {
        console.warn('API loadTasks failed, falling back to localStorage');
      }
    }

    // Local fallback
    try {
      const raw = localStorage.getItem(`pulseremind_tasks_${profileId}`);
      if (raw) {
        this.tasks = JSON.parse(raw);
        return this.tasks;
      }
    } catch (e) {}

    // Default tasks
    this.tasks = this.getDefaultTasksForProfile(profileId);
    this.saveTasksLocal();
    return this.tasks;
  }

  saveTasksLocal() {
    if (this.currentProfile) {
      try {
        localStorage.setItem(`pulseremind_tasks_${this.currentProfile.id}`, JSON.stringify(this.tasks));
      } catch (e) {}
    }
  }

  async saveTask(task) {
    if (this.isApiAvailable) {
      try {
        if (task.id && this.tasks.some(t => t.id === task.id)) {
          const res = await fetch(`/api/tasks/${task.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(task)
          });
          if (res.ok) {
            const saved = await res.json();
            const idx = this.tasks.findIndex(t => t.id === saved.id);
            if (idx !== -1) this.tasks[idx] = saved;
            return saved;
          }
        } else {
          const res = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(task)
          });
          if (res.ok) {
            const saved = await res.json();
            this.tasks.push(saved);
            return saved;
          }
        }
      } catch (e) {
        console.warn('API saveTask failed');
      }
    }

    // Local save
    if (!task.id) {
      task.id = `task-${Date.now()}`;
      task.completedCountToday = 0;
      task.lastCompletedAt = null;
      task.lastTriggeredAt = null;
      task.snoozedUntil = null;
      this.tasks.push(task);
    } else {
      const idx = this.tasks.findIndex(t => t.id === task.id);
      if (idx !== -1) {
        this.tasks[idx] = { ...this.tasks[idx], ...task };
      } else {
        this.tasks.push(task);
      }
    }
    this.saveTasksLocal();
    return task;
  }

  async deleteTask(taskId) {
    if (this.isApiAvailable) {
      try {
        await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      } catch (e) {
        console.warn('API deleteTask failed');
      }
    }
    this.tasks = this.tasks.filter(t => t.id !== taskId);
    this.saveTasksLocal();
  }

  async markTaskCompleted(taskId) {
    if (this.isApiAvailable) {
      try {
        const res = await fetch(`/api/tasks/${taskId}/complete`, { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          const idx = this.tasks.findIndex(t => t.id === taskId);
          if (idx !== -1) this.tasks[idx] = data.task;
          return data.task;
        }
      } catch (e) {}
    }

    const task = this.tasks.find(t => t.id === taskId);
    if (task) {
      task.completedCountToday = (task.completedCountToday || 0) + 1;
      task.lastCompletedAt = new Date().toISOString();
      task.snoozedUntil = null;
      this.saveTasksLocal();
      return task;
    }
  }

  async snoozeTask(taskId, minutes = 5) {
    const snoozeTarget = Date.now() + minutes * 60 * 1000;
    if (this.isApiAvailable) {
      try {
        await fetch(`/api/tasks/${taskId}/snooze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snoozeMinutes: minutes })
        });
      } catch (e) {}
    }
    const task = this.tasks.find(t => t.id === taskId);
    if (task) {
      task.snoozedUntil = snoozeTarget;
      this.saveTasksLocal();
      return task;
    }
  }

  async resetDefaultTasks(profileId) {
    if (this.isApiAvailable) {
      try {
        await fetch(`/api/tasks/reset-defaults?profileId=${encodeURIComponent(profileId)}`, { method: 'POST' });
      } catch (e) {}
    }
    this.tasks = this.getDefaultTasksForProfile(profileId);
    this.saveTasksLocal();
    return this.tasks;
  }
}

// ==========================================
// 4. TASK SCHEDULER & INTERVAL ENGINE
// ==========================================
class TaskScheduler {
  constructor(soundEngine, dataStore, onAlarmTriggered, onTick) {
    this.soundEngine = soundEngine;
    this.dataStore = dataStore;
    this.onAlarmTriggered = onAlarmTriggered;
    this.onTick = onTick;
    this.intervalId = null;
    this.triggeredTasksInAlarm = new Set();
  }

  start() {
    if (this.intervalId) clearInterval(this.intervalId);
    this.tick();
    this.intervalId = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this.intervalId) clearInterval(this.intervalId);
    this.intervalId = null;
  }

  tick() {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const nowTimestamp = Date.now();

    const taskStates = this.dataStore.tasks.map(task => {
      return this.computeTaskState(task, now, currentMins, nowTimestamp);
    });

    // Check if any active task should ring
    taskStates.forEach(state => {
      if (state.shouldTrigger && !this.triggeredTasksInAlarm.has(state.task.id)) {
        this.triggeredTasksInAlarm.add(state.task.id);
        this.onAlarmTriggered(state.task);
      }
    });

    if (this.onTick) {
      this.onTick(taskStates);
    }
  }

  clearAlarmedState(taskId) {
    this.triggeredTasksInAlarm.delete(taskId);
  }

  computeTaskState(task, now, currentMins, nowTimestamp) {
    if (!task.enabled) {
      return {
        task,
        status: 'PAUSED',
        badgeText: 'Paused',
        badgeColor: 'gray',
        secondsRemaining: null,
        percentElapsed: 0,
        shouldTrigger: false
      };
    }

    const [startH, startM] = (task.startTime || '09:00').split(':').map(Number);
    const [endH, endM] = (task.endTime || '18:00').split(':').map(Number);
    const startMins = startH * 60 + startM;
    const endMins = endH * 60 + endM;
    const intervalMins = task.intervalMinutes || 45;

    // 1. Before Start Time
    if (currentMins < startMins) {
      const minsUntilStart = startMins - currentMins;
      return {
        task,
        status: 'UPCOMING',
        badgeText: `Starts at ${task.startTime}`,
        badgeColor: 'blue',
        secondsRemaining: Math.round(minsUntilStart * 60),
        percentElapsed: 0,
        shouldTrigger: false
      };
    }

    // 2. After End Time
    if (currentMins >= endMins) {
      return {
        task,
        status: 'ENDED',
        badgeText: `Ended for today (${task.endTime})`,
        badgeColor: 'purple',
        secondsRemaining: null,
        percentElapsed: 100,
        shouldTrigger: false
      };
    }

    // 3. Snooze Check
    if (task.snoozedUntil) {
      if (task.snoozedUntil > nowTimestamp) {
        const remainingSecs = Math.max(0, Math.round((task.snoozedUntil - nowTimestamp) / 1000));
        return {
          task,
          status: 'SNOOZED',
          badgeText: `Snoozed (${this.formatDuration(remainingSecs)})`,
          badgeColor: 'amber',
          secondsRemaining: remainingSecs,
          percentElapsed: Math.min(100, Math.round(((300 - remainingSecs) / 300) * 100)),
          shouldTrigger: false
        };
      } else {
        // Snooze duration completed!
        const snoozeTarget = task.snoozedUntil;
        task.snoozedUntil = null;
        task._lastFiredTargetMs = snoozeTarget;
        return {
          task,
          status: 'ACTIVE',
          badgeText: `Alarm Triggered!`,
          badgeColor: 'red',
          secondsRemaining: 0,
          percentElapsed: 100,
          shouldTrigger: true
        };
      }
    }

    // 4. Active Window: Calculate next trigger based on lastCompletedAt or interval anchors
    let anchorMs = null;
    if (task.lastCompletedAt) {
      const lastCompletedDate = new Date(task.lastCompletedAt);
      if (lastCompletedDate.toDateString() === now.toDateString()) {
        anchorMs = lastCompletedDate.getTime();
      }
    }

    if (!anchorMs) {
      const windowStartDate = new Date(now);
      windowStartDate.setHours(startH, startM, 0, 0);
      anchorMs = windowStartDate.getTime();
    }

    const intervalMs = intervalMins * 60 * 1000;
    const elapsedSinceAnchor = nowTimestamp - anchorMs;

    let nextTargetMs;
    let shouldTrigger = false;

    if (elapsedSinceAnchor < 0) {
      const remainingMs = Math.max(0, anchorMs - nowTimestamp);
      const remainingSecs = Math.round(remainingMs / 1000);
      return {
        task,
        status: 'UPCOMING',
        badgeText: `Starts in ${this.formatDuration(remainingSecs)}`,
        badgeColor: 'blue',
        secondsRemaining: remainingSecs,
        percentElapsed: 0,
        shouldTrigger: false
      };
    } else {
      const periods = Math.floor(elapsedSinceAnchor / intervalMs);
      const targetReachedMs = anchorMs + periods * intervalMs;
      nextTargetMs = anchorMs + (periods + 1) * intervalMs;

      // On initial task evaluation, align _lastFiredTargetMs to current targetReachedMs so it starts countdown fresh
      if (task._lastFiredTargetMs === undefined) {
        task._lastFiredTargetMs = targetReachedMs;
      } else if (periods >= 1 && targetReachedMs > task._lastFiredTargetMs) {
        // An interval target has elapsed and not yet fired!
        shouldTrigger = true;
        task._lastFiredTargetMs = targetReachedMs;
      }
    }

    // Check if nextTargetMs exceeds end time
    const windowEndDate = new Date(now);
    windowEndDate.setHours(endH, endM, 0, 0);
    if (nextTargetMs > windowEndDate.getTime() && !shouldTrigger) {
      return {
        task,
        status: 'ENDED',
        badgeText: `Final interval completed`,
        badgeColor: 'purple',
        secondsRemaining: null,
        percentElapsed: 100,
        shouldTrigger: false
      };
    }

    const remainingMs = Math.max(0, nextTargetMs - nowTimestamp);
    const remainingSecs = Math.round(remainingMs / 1000);
    const elapsedSecs = (intervalMins * 60) - remainingSecs;
    const percentElapsed = Math.min(100, Math.max(0, Math.round((elapsedSecs / (intervalMins * 60)) * 100)));

    // Also trigger if countdown reaches 0 and hasn't fired for nextTargetMs
    if (remainingSecs <= 0 && (!task._lastFiredTargetMs || task._lastFiredTargetMs < nextTargetMs)) {
      shouldTrigger = true;
      task._lastFiredTargetMs = nextTargetMs;
    }

    return {
      task,
      status: 'ACTIVE',
      badgeText: `Active (${intervalMins}m loop)`,
      badgeColor: 'emerald',
      secondsRemaining: remainingSecs,
      percentElapsed,
      shouldTrigger
    };
  }

  formatDuration(totalSeconds) {
    if (totalSeconds === null || isNaN(totalSeconds)) return '--:--';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) {
      return `${hrs}h ${mins}m ${secs}s`;
    }
    return `${mins}m ${secs.toString().padStart(2, '0')}s`;
  }
}

// ==========================================
// 4.5 CURATED AI TOOLS DIRECTORY DATA (37 TOOLS)
// ==========================================
const AI_TOOLS_DATA = [
  {
    name: "Whispr Flow",
    category: "Speech & Voice",
    catKey: "voice",
    icon: "🎙️",
    desc: "Converts speech to text in real time across apps. Helps users dictate, format, and edit content hands-free.",
    url: "https://outskill.link/wisprflow"
  },
  {
    name: "Gemini",
    category: "Assistants & LLMs",
    catKey: "assistant",
    icon: "✨",
    desc: "Google’s AI assistant integrated into Search and Workspace. Provides conversational, multimodal, and contextual help.",
    url: "https://outskill.link/gemini"
  },
  {
    name: "Emily",
    category: "Code & Dev",
    catKey: "dev",
    icon: "⚙️",
    desc: "AI tool for engineers to scaffold, deploy, and manage ML or microservice projects. Simplifies orchestration and deployment.",
    url: "https://outskill.link/emily"
  },
  {
    name: "Fireflies",
    category: "Speech & Voice",
    catKey: "voice",
    icon: "🪲",
    desc: "Records, transcribes, and summarizes meetings automatically. Integrates with Zoom, Meet, and Teams to extract insights.",
    url: "https://outskill.link/fireflies"
  },
  {
    name: "ChatGPT",
    category: "Assistants & LLMs",
    catKey: "assistant",
    icon: "💬",
    desc: "OpenAI’s conversational assistant that can chat, code, write, summarize, and brainstorm across domains.",
    url: "https://outskill.link/chatgpt"
  },
  {
    name: "Claude",
    category: "Assistants & LLMs",
    catKey: "assistant",
    icon: "🧠",
    desc: "Anthropic’s AI model focused on safe, interpretable, and creative conversations with high contextual reasoning.",
    url: "https://outskill.link/claude"
  },
  {
    name: "Phot AI",
    category: "Image & Design",
    catKey: "design",
    icon: "📸",
    desc: "AI-powered tool for editing, enhancing, and generating photos or visual content. Great for quick creative visuals.",
    url: "https://outskill.link/phot"
  },
  {
    name: "Supergrow",
    category: "Writing & Marketing",
    catKey: "content",
    icon: "📈",
    desc: "AI marketing platform to help grow leads, optimize campaigns, and accelerate audience engagement.",
    url: "https://outskill.link/supergrow"
  },
  {
    name: "Perplexity",
    category: "Assistants & LLMs",
    catKey: "assistant",
    icon: "🔍",
    desc: "AI search engine combining live web data and LLM reasoning to give factual, cited answers.",
    url: "https://outskill.link/perplexity"
  },
  {
    name: "Writesonic",
    category: "Writing & Marketing",
    catKey: "content",
    icon: "✍️",
    desc: "AI content generation platform for blogs, ads, and marketing copy. Boosts productivity for writers and marketers.",
    url: "https://outskill.link/writesonic"
  },
  {
    name: "Numerous AI",
    category: "Research & Ideas",
    catKey: "research",
    icon: "📊",
    desc: "A multi-purpose AI platform offering various automation and generation tools under one suite.",
    url: "https://outskill.link/numerous"
  },
  {
    name: "Genspark",
    category: "Research & Ideas",
    catKey: "research",
    icon: "⚡",
    desc: "Generates creative ideas, articles, and media using generative AI — a “spark” for inspiration.",
    url: "https://outskill.link/genspark"
  },
  {
    name: "Suno",
    category: "Speech & Voice",
    catKey: "voice",
    icon: "🎵",
    desc: "AI music generator for composing songs, jingles, and soundscapes from text prompts.",
    url: "https://outskill.link/suno"
  },
  {
    name: "Notebook LM",
    category: "Assistants & LLMs",
    catKey: "assistant",
    icon: "📓",
    desc: "Google’s AI research assistant that summarizes, queries, and connects your notes and documents intelligently.",
    url: "https://outskill.link/notebook-lm"
  },
  {
    name: "Social Sonic",
    category: "Writing & Marketing",
    catKey: "content",
    icon: "📱",
    desc: "Helps create, schedule, and optimize social media content using AI-driven insights.",
    url: "https://outskill.link/socialsonic"
  },
  {
    name: "Bolt",
    category: "Code & Dev",
    catKey: "dev",
    icon: "⚡",
    desc: "Developer tool or automation assistant built for fast prototyping and deployment of apps or workflows.",
    url: "https://outskill.link/bolt"
  },
  {
    name: "Vapi",
    category: "Speech & Voice",
    catKey: "voice",
    icon: "📞",
    desc: "Voice or visual API platform enabling AI calling agents or multimodal experiences.",
    url: "https://outskill.link/vapi"
  },
  {
    name: "Hey Gen",
    category: "Video & 3D",
    catKey: "video",
    icon: "👤",
    desc: "AI video generator that turns text or scripts into realistic avatar videos with voice and lip sync.",
    url: "https://outskill.link/heygen"
  },
  {
    name: "Chronicle",
    category: "Research & Ideas",
    catKey: "research",
    icon: "📖",
    desc: "AI-powered tool for journaling, storytelling, or knowledge management to capture key moments.",
    url: "https://outskill.link/chronicle"
  },
  {
    name: "Runway ML",
    category: "Video & 3D",
    catKey: "video",
    icon: "🎥",
    desc: "Creative AI suite for video editing, image generation, and media production using machine learning.",
    url: "https://outskill.link/runwayml"
  },
  {
    name: "Midjourney",
    category: "Image & Design",
    catKey: "design",
    icon: "🎨",
    desc: "Text-to-image model producing high-quality, artistic visuals for creators and designers.",
    url: "https://outskill.link/midjourney"
  },
  {
    name: "Kling",
    category: "Video & 3D",
    catKey: "video",
    icon: "🎬",
    desc: "Emerging generative video platform focusing on ultra-realistic, cinematic outputs.",
    url: "https://outskill.link/kling"
  },
  {
    name: "Krea",
    category: "Image & Design",
    catKey: "design",
    icon: "🖌️",
    desc: "AI design and art creation tool enabling rapid visual exploration and creative experimentation.",
    url: "https://outskill.link/krea"
  },
  {
    name: "Leonardo",
    category: "Image & Design",
    catKey: "design",
    icon: "🦁",
    desc: "AI art platform for creating game assets, illustrations, and concept art using text prompts.",
    url: "https://outskill.link/leonardo"
  },
  {
    name: "Eleven Labs",
    category: "Speech & Voice",
    catKey: "voice",
    icon: "🗣️",
    desc: "Industry-leading AI voice synthesis platform for lifelike text-to-speech and dubbing.",
    url: "https://outskill.link/elevenlabs"
  },
  {
    name: "Higgsfield",
    category: "Video & 3D",
    catKey: "video",
    icon: "🌌",
    desc: "Advanced AI company developing realistic 3D / video generation technology for creative industries.",
    url: "https://outskill.link/higgsfield"
  },
  {
    name: "Humanic AI",
    category: "Research & Ideas",
    catKey: "research",
    icon: "🤝",
    desc: "Focuses on human-centric AI for personalization, empathy modeling, and user understanding.",
    url: "https://outskill.link/humanic"
  },
  {
    name: "Magnific AI",
    category: "Image & Design",
    catKey: "design",
    icon: "🔬",
    desc: "AI image upscaler and enhancer that adds detail, improves resolution, and refines visuals.",
    url: "https://outskill.link/magnific"
  },
  {
    name: "Lovable",
    category: "Code & Dev",
    catKey: "dev",
    icon: "❤️",
    desc: "AI design assistant helping teams quickly create delightful, user-friendly web apps.",
    url: "https://outskill.link/lovable"
  },
  {
    name: "Emergent",
    category: "Research & Ideas",
    catKey: "research",
    icon: "💡",
    desc: "AI discovery engine identifying emerging trends, ideas, and insights from large datasets.",
    url: "https://outskill.link/emergent"
  },
  {
    name: "Happenstance",
    category: "Research & Ideas",
    catKey: "research",
    icon: "🎲",
    desc: "AI idea generator fostering serendipitous discoveries, creative prompts, and connections.",
    url: "https://outskill.link/happenstance"
  },
  {
    name: "Granola",
    category: "Speech & Voice",
    catKey: "voice",
    icon: "🥣",
    desc: "AI note-taking assistant for meetings — transcribes, summarizes, and organizes discussions.",
    url: "https://outskill.link/granola"
  },
  {
    name: "Crystal",
    category: "Research & Ideas",
    catKey: "research",
    icon: "💎",
    desc: "AI tool that analyzes personality and communication style to improve interpersonal effectiveness.",
    url: "https://outskill.link/crystal-knows"
  },
  {
    name: "Lyzr AI",
    category: "Code & Dev",
    catKey: "dev",
    icon: "🎯",
    desc: "AI platform for analytics and automation — “laser-focused” insight generation and workflow optimization.",
    url: "https://outskill.link/lyzr"
  },
  {
    name: "Rocket",
    category: "Code & Dev",
    catKey: "dev",
    icon: "🚀",
    desc: "Automation tool that accelerates tasks, launches workflows, or optimizes processes using AI.",
    url: "https://outskill.link/rocket"
  },
  {
    name: "Replit",
    category: "Code & Dev",
    catKey: "dev",
    icon: "💻",
    desc: "Collaborative online IDE with AI code assistance for real-time coding and learning.",
    url: "https://outskill.link/replit"
  },
  {
    name: "Perplexity (Comet)",
    category: "Assistants & LLMs",
    catKey: "assistant",
    icon: "☄️",
    desc: "AI answer engine combining search, web retrieval, and LLM reasoning with citations.",
    url: "https://outskill.link/perplexity-comet"
  }
];

// ==========================================
// 4.6 CURATED INDIAN STOCK MARKET INDICES (16 INDICES)
// ==========================================
const INDIAN_MARKET_DATA = [
  {
    name: "NIFTY 50",
    exchange: "NSE",
    tier: "Headline Benchmark",
    catKey: "headline",
    icon: "🏆",
    constituents: "50 Blue-Chip Leaders",
    coverage: "~60% of NSE free-float market capitalisation",
    keyHoldings: "Reliance Industries, HDFC Bank, ICICI Bank, Infosys, TCS, ITC, Bharti Airtel, L&T",
    desc: "The most heavily traded and tracked benchmark index in India. It tracks the 50 largest, most liquid blue-chip companies listed on the NSE across key sectors.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_50:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-nifty50-index"
  },
  {
    name: "BSE SENSEX",
    exchange: "BSE",
    tier: "Headline Benchmark",
    catKey: "headline",
    icon: "🏛️",
    constituents: "30 Large Established Companies",
    coverage: "India's oldest stock market index (launched 1986)",
    keyHoldings: "Reliance, TCS, HDFC Bank, Infosys, ICICI Bank, Hindustan Unilever, SBI, L&T",
    desc: "India's oldest stock market index (launched in 1986). It comprises 30 large, established, and financially sound companies listed on the BSE, weighted by free-float market capitalisation.",
    quoteUrl: "https://www.google.com/finance/quote/SENSEX:INDEXBOM",
    officialUrl: "https://www.bseindia.com/markets/equity/EQReports/SensexHistory.aspx"
  },
  {
    name: "NIFTY Next 50",
    exchange: "NSE",
    tier: "Large-Cap",
    catKey: "largecap",
    icon: "🏢",
    constituents: "50 Companies (Rank 51–100)",
    coverage: "Pipeline for future NIFTY 50 constituents (~10% of NSE M-Cap)",
    keyHoldings: "Trent, Bharat Electronics (BEL), HAL, Cholamandalam, TVS Motor, Vedanta, Zomato",
    desc: "Tracks companies ranked 51–100 by market cap; often viewed as the pipeline for future NIFTY 50 constituents with strong secular growth potential.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_NEXT_50:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftynext50-index"
  },
  {
    name: "NIFTY 100 / BSE 100",
    exchange: "NSE & BSE",
    tier: "Large-Cap",
    catKey: "largecap",
    icon: "📈",
    constituents: "Top 100 Large-Cap Companies",
    coverage: "Combined NIFTY 50 + NIFTY Next 50 (~70% of total market cap)",
    keyHoldings: "Consolidated top 100 large-cap leaders across private and public sectors",
    desc: "Combines NIFTY 50 and NIFTY Next 50, capturing the top 100 large-cap names and roughly 70% of total Indian listed equity capitalisation.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_100:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-nifty100-index"
  },
  {
    name: "NIFTY Midcap 150 / NIFTY Midcap 100",
    exchange: "NSE",
    tier: "Mid-Cap",
    catKey: "midsmall",
    icon: "🚀",
    constituents: "150 Mid-Cap Companies (Rank 101–250)",
    coverage: "High-growth medium enterprises (~15% of market cap)",
    keyHoldings: "Persistent Systems, Cummins India, Suzlon Energy, Dixon Technologies, Indian Hotels",
    desc: "Measures companies ranked 101–250 by full market capitalisation on the NSE. Key benchmark for active mid-cap mutual funds.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_MIDCAP_100:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftymidcap150-index"
  },
  {
    name: "NIFTY Smallcap 250 / BSE SmallCap",
    exchange: "NSE & BSE",
    tier: "Small-Cap",
    catKey: "midsmall",
    icon: "🌱",
    constituents: "250 Emerging Companies (Rank 251–500)",
    coverage: "Emerging dynamic small-cap companies (~10% of market cap)",
    keyHoldings: "Niche manufacturers, specialty chemicals, emerging fintech, infrastructure suppliers",
    desc: "Tracks smaller emerging companies (ranked 251–500 on the NSE). Features high growth velocity and dynamic industrial momentum.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_SMLCAP_100:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftysmallcap250-index"
  },
  {
    name: "NIFTY 500 / BSE 500",
    exchange: "NSE & BSE",
    tier: "Comprehensive Broad Market",
    catKey: "comprehensive",
    icon: "🌐",
    constituents: "Top 500 Listed Companies",
    coverage: "90–95% of total Indian equity market capitalisation",
    keyHoldings: "Complete equity universe encompassing large, mid, and small-cap leaders",
    desc: "Covers the top 500 listed companies, capturing around 90–95% of total market capitalisation and giving an all-encompassing view of India's equity market.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_500:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-nifty500-index"
  },
  {
    name: "NIFTY Bank (Bank Nifty)",
    exchange: "NSE",
    tier: "Sectoral - Banking",
    catKey: "sectoral",
    icon: "🏦",
    constituents: "12 Liquid Banking Leaders",
    coverage: "Most heavily traded derivatives index after NIFTY 50",
    keyHoldings: "HDFC Bank, ICICI Bank, State Bank of India (SBI), Axis Bank, Kotak Mahindra Bank",
    desc: "The most actively traded derivative index after NIFTY 50. Tracks the 12 most liquid banking stocks (both private and public sector lenders).",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_BANK:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftybank-index"
  },
  {
    name: "NIFTY IT",
    exchange: "NSE",
    tier: "Sectoral - Technology",
    catKey: "sectoral",
    icon: "💻",
    constituents: "Top 10 Indian IT Exporters",
    coverage: "Global software services, AI & digital transformation exporters",
    keyHoldings: "Tata Consultancy Services (TCS), Infosys, HCLTech, Wipro, Tech Mahindra, LTIMindtree",
    desc: "Tracks major global software services exporters such as TCS, Infosys, and HCLTech. Key bellwether for technology exports.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_IT:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftyit-index"
  },
  {
    name: "NIFTY Auto",
    exchange: "NSE",
    tier: "Sectoral - Automobiles",
    catKey: "sectoral",
    icon: "🚗",
    constituents: "15 Vehicle & Auto-Ancillary Makers",
    coverage: "2-wheelers, commercial vehicles, passenger cars & EV manufacturers",
    keyHoldings: "Tata Motors, Mahindra & Mahindra (M&M), Maruti Suzuki, Bajaj Auto, Hero MotoCorp, Eicher",
    desc: "Measures two-wheeler, commercial vehicle, and passenger car manufacturers reflecting nationwide transport and consumer demand.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_AUTO:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftyauto-index"
  },
  {
    name: "NIFTY Pharma & Healthcare",
    exchange: "NSE",
    tier: "Sectoral - Healthcare",
    catKey: "sectoral",
    icon: "💊",
    constituents: "20 Pharma, API & Hospital Chains",
    coverage: "Generic drugs, API makers & nationwide hospital networks",
    keyHoldings: "Sun Pharma, Cipla, Dr. Reddy's Labs, Divi's Labs, Apollo Hospitals, Torrent Pharma",
    desc: "Reflects generic pharmaceutical manufacturers, active pharmaceutical ingredient (API) makers, and hospital chains.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_PHARMA:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftypharma-index"
  },
  {
    name: "NIFTY FMCG",
    exchange: "NSE",
    tier: "Sectoral - Consumer Goods",
    catKey: "sectoral",
    icon: "🛒",
    constituents: "15 Fast-Moving Consumer Goods Giants",
    coverage: "Defensive sector; household staples, packaged foods & personal care",
    keyHoldings: "Hindustan Unilever (HUL), ITC, Nestle India, Britannia Industries, Godrej Consumer, Dabur",
    desc: "Tracks leading fast-moving consumer goods giants like Hindustan Unilever and ITC with steady domestic consumption and cash flows.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_FMCG:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftyfmcg-index"
  },
  {
    name: "NIFTY Metal",
    exchange: "NSE",
    tier: "Sectoral - Metals & Mining",
    catKey: "sectoral",
    icon: "⚙️",
    constituents: "15 Mining, Steel & Non-Ferrous Heavyweights",
    coverage: "Cyclical commodity producers, infrastructure supply chain",
    keyHoldings: "Tata Steel, JSW Steel, Hindalco Industries, Coal India, Vedanta, NMDC, Jindal Steel",
    desc: "Measures cyclical sectors like steel, aluminium, and mining, highly correlated with domestic construction and global commodity prices.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_METAL:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftymetal-index"
  },
  {
    name: "NIFTY Energy",
    exchange: "NSE",
    tier: "Sectoral - Energy & Utilities",
    catKey: "sectoral",
    icon: "⚡",
    constituents: "10 Energy, Petroleum & Power Producers",
    coverage: "Oil & gas, power generation, refining & renewables",
    keyHoldings: "Reliance Industries, NTPC, ONGC, Power Grid Corp, BPCL, Tata Power, Adani Green",
    desc: "Tracks oil & gas, power, petroleum refining, and renewable energy producers powering India's industrial infrastructure.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_ENERGY:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftyenergy-index"
  },
  {
    name: "NIFTY Realty",
    exchange: "NSE",
    tier: "Sectoral - Real Estate",
    catKey: "sectoral",
    icon: "🏗️",
    constituents: "10 Premier Real Estate Developers",
    coverage: "Residential housing, commercial REITs & urban construction",
    keyHoldings: "DLF, Godrej Properties, Macrotech Developers (Lodha), Oberoi Realty, Phoenix Mills",
    desc: "Tracks real estate developers and commercial property builders across residential housing and commercial office developments.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_REALTY:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftyrealty-index"
  },
  {
    name: "NIFTY PSE",
    exchange: "NSE",
    tier: "Sectoral - Public Sector",
    catKey: "sectoral",
    icon: "🏛️",
    constituents: "20 State-Owned Enterprises (PSUs)",
    coverage: "Maharatna & Navratna state-owned enterprises (PSUs)",
    keyHoldings: "State Bank of India (SBI), Coal India, Bharat Electronics (BEL), NTPC, ONGC, PFC, REC, HAL",
    desc: "Tracks Public Sector Enterprises (state-owned companies) providing strategic infrastructure, sovereign utilities, and high dividend yields.",
    quoteUrl: "https://www.google.com/finance/quote/NIFTY_PSE:INDEXNSE",
    officialUrl: "https://www.nseindia.com/products-services/indices-niftycpse-index"
  }
];

// ==========================================
// 5. MAIN APP CONTROLLER & UI
// ==========================================
class PulseRemindApp {
  constructor() {
    this.sound = new SoundEngine();
    this.dataStore = new DataStore();
    this.scheduler = null;
    this.isAppLocked = false;
    this.selectedVoiceLang = 'en';
    this.pendingVoiceLang = 'en';
    this.activeFilter = 'all';
    this.searchQuery = '';
    this.editingTaskId = null;
    this.activeAlarmTask = null;
    this.latestTaskStates = [];
    this.autoLockTimer = null;
    this.titleBlinkInterval = null;
    this.originalDocTitle = document.title;
    this.currentMainTab = 'reminders';
    this.aiToolsActiveCategory = 'all';
    this.aiToolsSearchQuery = '';
    this.aiToolsViewMode = 'grid';
    this.indianMarketActiveCategory = 'all';
    this.indianMarketSearchQuery = '';
    this.indianMarketViewMode = 'grid';
    this.indianMarketClockInterval = null;
  }

  async init() {
    console.log('[PulseRemindApp] Initializing app...');
    // 1. Audio setup listeners
    this.setupAudioUnlockTrigger();

    // 2. Check API health & load profiles
    await this.dataStore.checkApiHealth();
    await this.dataStore.loadProfiles();

    // 3. Determine current profile
    let storedProfId = null;
    try {
      storedProfId = localStorage.getItem('pulseremind_active_profile_id');
    } catch (e) {}
    let profile = this.dataStore.profiles.find(p => p.id === storedProfId);
    if (!profile) profile = this.dataStore.profiles[0];
    this.setCurrentProfile(profile);

    // 4. Setup Task Scheduler
    this.scheduler = new TaskScheduler(
      this.sound,
      this.dataStore,
      (task) => this.handleAlarmTriggered(task),
      (taskStates) => this.handleSchedulerTick(taskStates)
    );
    this.scheduler.start();

    // 5. Setup Live Time Clock
    this.startLiveClock();

    // 6. Bind UI event listeners
    this.bindEvents();

    // 7. Ensure app remains active and unlocked continuously (PIN removed)
    this.unlockApp();
    this.updateVoiceLangUI();

    // 8. Ask user to choose alarm voice language (English / Hindi / Punjabi) if first time
    let hasChosenVoice = null;
    try {
      hasChosenVoice = localStorage.getItem('pulseremind_user_chose_voice_lang');
    } catch (e) {}
    if (!hasChosenVoice) {
      setTimeout(() => {
        this.openVoiceLanguageModal();
      }, 500);
    }

    // 9. Ask notification permission politely if not asked
    this.setupNotifications();

    // 10. Initial render of AI Tools directory & Indian Market Hub
    this.renderAiTools();
    this.renderIndianMarket();
    this.startIndianMarketClock();
  }

  setupAudioUnlockTrigger() {
    const unlockOnFirstInteraction = () => {
      this.sound.initAudio();
      this.updateAudioIndicator();
      window.removeEventListener('click', unlockOnFirstInteraction);
      window.removeEventListener('touchend', unlockOnFirstInteraction);
      window.removeEventListener('keydown', unlockOnFirstInteraction);
    };
    window.addEventListener('click', unlockOnFirstInteraction);
    window.addEventListener('touchend', unlockOnFirstInteraction, { passive: true });
    window.addEventListener('keydown', unlockOnFirstInteraction);

    this.sound.onUnlocked(() => {
      this.updateAudioIndicator();
    });
  }

  updateAudioIndicator() {
    const btn = document.getElementById('audioStatusBtn');
    const label = document.getElementById('audioStatusLabel');
    const icon = document.getElementById('audioStatusIcon');
    if (!btn || !label || !icon) return;

    if (this.sound.isMuted) {
      btn.className = 'flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-900/40 text-red-300 border border-red-700/50 hover:bg-red-800/50 transition cursor-pointer';
      label.textContent = 'Muted';
      icon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />`;
    } else if (this.sound.isUnlocked) {
      btn.className = 'flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-900/40 text-emerald-300 border border-emerald-700/50 hover:bg-emerald-800/50 transition cursor-pointer';
      label.textContent = 'Sound & Voice Ready';
      icon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />`;
    } else {
      btn.className = 'flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-900/40 text-amber-300 border border-amber-700/50 hover:bg-amber-800/50 transition cursor-pointer animate-pulse';
      label.textContent = 'Click to Enable Audio/Voice';
      icon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />`;
    }
  }

  setupNotifications() {
    this.updateNotificationIndicator();
  }

  async requestNotificationPermissionFromUser() {
    if (!('Notification' in window)) {
      this.showToast('Desktop notifications are not supported in this browser.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      this.updateNotificationIndicator();
      if (perm === 'granted') {
        this.showToast('Desktop notifications enabled! Popups will appear over other tabs.');
        const testNotif = new Notification('⏰ PulseRemind: Desktop Popups Active', {
          body: 'You will now see reminder popups even when working on other tabs or apps!',
          icon: '/static/favicon.ico',
          tag: `pulse-test-${Date.now()}`
        });
        testNotif.onclick = () => {
          window.focus();
          testNotif.close();
        };
      } else if (perm === 'denied') {
        alert('Notifications are blocked in Chrome. Please click the tune/padlock icon next to the URL in your address bar and change Notifications to "Allow".');
      }
    } catch (e) {
      console.warn('Error requesting notification permission:', e);
    }
  }

  updateNotificationIndicator() {
    const btn = document.getElementById('notifStatusBtn');
    const label = document.getElementById('notifStatusLabel');
    const icon = document.getElementById('notifStatusIcon');
    if (!btn || !label || !icon) return;

    if (!('Notification' in window)) {
      btn.classList.add('hidden');
      return;
    }

    if (Notification.permission === 'granted') {
      btn.className = 'flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-900/40 text-emerald-300 border border-emerald-700/50 hover:bg-emerald-800/50 transition cursor-pointer';
      label.textContent = 'Popups Ready';
      icon.textContent = '🔔';
      btn.title = 'Desktop popups are active! Alerts will appear over other tabs.';
    } else if (Notification.permission === 'denied') {
      btn.className = 'flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-900/40 text-rose-300 border border-rose-700/50 hover:bg-rose-800/50 transition cursor-pointer';
      label.textContent = 'Popups Blocked';
      icon.textContent = '🔕';
      btn.title = 'Notifications blocked in Chrome. Click site settings next to URL to Allow.';
    } else {
      btn.className = 'flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-900/40 text-amber-300 border border-amber-700/50 hover:bg-amber-800/50 transition cursor-pointer animate-pulse';
      label.textContent = 'Enable Popups';
      icon.textContent = '🔔';
      btn.title = 'Click to enable Windows desktop popups so alarms appear when working in other tabs.';
    }
  }

  setCurrentProfile(profile) {
    this.dataStore.currentProfile = profile;
    try {
      localStorage.setItem('pulseremind_active_profile_id', profile.id);
    } catch (e) {}
    if (profile.voiceLang) {
      this.selectedVoiceLang = profile.voiceLang;
      try {
        localStorage.setItem('pulseremind_voice_lang', profile.voiceLang);
      } catch (e) {}
    }
    if (profile.volume !== undefined) {
      this.sound.setVolume(profile.volume);
      const volSlider = document.getElementById('globalVolumeSlider');
      if (volSlider) volSlider.value = Math.round(profile.volume * 100);
    }
    this.updateProfileBadgeUI();
    this.updateVoiceLangUI();
    this.dataStore.loadTasks(profile.id).then(() => {
      this.renderTasks();
    });
  }

  updateProfileBadgeUI() {
    const prof = this.dataStore.currentProfile;
    if (!prof) return;
    const nameEl = document.getElementById('navProfileName');
    const avatarEl = document.getElementById('navProfileAvatar');
    if (nameEl) nameEl.textContent = prof.name;
    if (avatarEl) avatarEl.textContent = prof.avatar || '👤';
  }

  startLiveClock() {
    const clockEl = document.getElementById('liveClockText');
    const dateEl = document.getElementById('liveDateText');
    const update = () => {
      const now = new Date();
      if (clockEl) {
        clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      }
      if (dateEl) {
        dateEl.textContent = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      }
    };
    update();
    setInterval(update, 1000);
  }

  // ==========================================
  // APP LIFECYCLE & VOICE LANGUAGE SELECTION
  // ==========================================
  unlockApp() {
    this.isAppLocked = false;
    this.sound.initAudio();
    this.updateAudioIndicator();
    this.renderTasks();
  }

  showPinLockScreen() {
    // PIN lock is permanently removed per user request
    this.unlockApp();
  }

  getVoiceLangDisplayName(lang) {
    switch (lang) {
      case 'pa': return 'ਪੰਜਾਬੀ (Punjabi)';
      case 'hi': return 'हिंदी (Hindi)';
      case 'en': return 'English';
      case 'en_pa': return 'English + ਪੰਜਾਬੀ (Bilingual)';
      case 'both': return 'English + हिंदी (Bilingual)';
      case 'all': return 'English + हिंदी + ਪੰਜਾਬੀ (Trilingual)';
      default: return 'English';
    }
  }

  updateVoiceLangUI() {
    const prof = this.dataStore.currentProfile;
    let storedLang = null;
    try {
      storedLang = localStorage.getItem('pulseremind_voice_lang');
    } catch (e) {}
    const currentLang = (prof && prof.voiceLang) || storedLang || this.selectedVoiceLang || 'en';
    this.selectedVoiceLang = currentLang;

    // 1. Update Header Button Label
    const navLabel = document.getElementById('navVoiceLangLabel');
    if (navLabel) {
      let icon = '🗣️';
      let title = 'English';
      if (currentLang === 'pa') { icon = '🌾'; title = 'ਪੰਜਾਬੀ'; }
      else if (currentLang === 'hi') { icon = '🇮🇳'; title = 'हिंदी'; }
      else if (currentLang === 'both') { icon = '🌐'; title = 'En + Hi'; }
      else if (currentLang === 'en_pa') { icon = '🌐'; title = 'En + Pa'; }
      navLabel.textContent = `${icon} Voice: ${title}`;
    }

    // 2. Update Profile Settings Modal Radios
    const radio = document.querySelector(`input[name="profileVoiceLangRadio"][value="${currentLang}"]`);
    if (radio) radio.checked = true;
  }

  openVoiceLanguageModal() {
    const modal = document.getElementById('voiceLanguageModal');
    if (!modal) return;

    const prof = this.dataStore.currentProfile;
    let storedLang = null;
    try {
      storedLang = localStorage.getItem('pulseremind_voice_lang');
    } catch (e) {}
    const currentLang = (prof && prof.voiceLang) || storedLang || this.selectedVoiceLang || 'en';
    this.pendingVoiceLang = currentLang;

    this.selectVoiceLangOption(currentLang);

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  closeVoiceLanguageModal() {
    try {
      localStorage.setItem('pulseremind_user_chose_voice_lang', 'true');
    } catch (e) {}
    const modal = document.getElementById('voiceLanguageModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  selectVoiceLangOption(lang) {
    this.pendingVoiceLang = lang;

    // Reset card highlight borders
    ['en', 'hi', 'pa'].forEach(l => {
      const card = document.getElementById(`voiceCard-${l}`);
      const check = document.getElementById(`voiceCheck-${l}`);
      if (card) {
        if (l === lang) {
          card.classList.add('border-indigo-400', 'bg-slate-800/90', 'ring-2', 'ring-indigo-500/50');
          card.classList.remove('border-slate-700', 'bg-slate-900/80');
        } else {
          card.classList.remove('border-indigo-400', 'bg-slate-800/90', 'ring-2', 'ring-indigo-500/50');
          card.classList.add('border-slate-700', 'bg-slate-900/80');
        }
      }
      if (check) {
        if (l === lang) {
          check.classList.remove('hidden');
          check.classList.add('inline-flex');
        } else {
          check.classList.add('hidden');
          check.classList.remove('inline-flex');
        }
      }
    });

    // Handle bilingual radio options
    const radio = document.querySelector(`input[name="quickVoiceLangModalRadio"][value="${lang}"]`);
    if (radio) {
      radio.checked = true;
    } else {
      document.querySelectorAll('input[name="quickVoiceLangModalRadio"]').forEach(r => r.checked = false);
    }
  }

  async confirmVoiceLanguageChoice() {
    const chosenLang = this.pendingVoiceLang || 'en';
    this.selectedVoiceLang = chosenLang;
    try {
      localStorage.setItem('pulseremind_user_chose_voice_lang', 'true');
      localStorage.setItem('pulseremind_voice_lang', chosenLang);
    } catch (e) {}

    // Close modal immediately so mobile browsers never block on network latency
    this.closeVoiceLanguageModal();

    const prof = this.dataStore.currentProfile;
    if (prof) {
      prof.voiceLang = chosenLang;
    }

    this.updateVoiceLangUI();
    this.showToast(`Voice set to ${this.getVoiceLangDisplayName(chosenLang)}!`);

    // Voice greeting confirmation
    setTimeout(() => {
      try {
        this.previewVoice(chosenLang);
      } catch (e) {}
    }, 200);

    // Persist preference to backend asynchronously in background
    if (prof) {
      try {
        await this.dataStore.updateProfile(prof.id, { voiceLang: chosenLang });
      } catch (e) {
        console.warn('Background profile voiceLang sync warning:', e);
      }
    }
  }

  // ==========================================
  // ALARM TRIGGER & MODAL HANDLING
  // ==========================================
  handleAlarmTriggered(task) {
    console.log(`[PulseRemind] 🔔 ALARM TRIGGERED FOR TASK: ${task.title}`);
    this.activeAlarmTask = task;

    // 1. Play Sound & Spoken Voice
    this.sound.startAlarm(task);

    // 2. Browser Notification if tab not focused
    this.fireBrowserNotification(task);

    // 3. Blink document title
    this.startTitleBlink(task.title);

    // 4. Open Alarm Modal
    this.showAlarmModal(task);
  }

  fireBrowserNotification(task) {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        let bodyText = task.speechTextEn || task.description || `Time to ${task.title}!`;
        if (task.speechLang === 'pa' && task.speechTextPa) {
          bodyText = task.speechTextPa;
        } else if (task.speechLang === 'hi' && task.speechTextHi) {
          bodyText = task.speechTextHi;
        }

        const notif = new Notification(`⏰ PulseRemind: ${task.title}`, {
          body: bodyText,
          icon: '/static/favicon.ico',
          tag: `pulse-alarm-${task.id}-${Date.now()}`,
          requireInteraction: true
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch (e) {
        console.warn('Could not launch browser notification:', e);
      }
    }
  }

  startTitleBlink(taskTitle) {
    if (this.titleBlinkInterval) clearInterval(this.titleBlinkInterval);
    let toggle = false;
    this.titleBlinkInterval = setInterval(() => {
      document.title = toggle ? `🔔 [ALARM] ${taskTitle}!` : `⚠️ PulseRemind Alarm!`;
      toggle = !toggle;
    }, 800);
  }

  stopTitleBlink() {
    if (this.titleBlinkInterval) {
      clearInterval(this.titleBlinkInterval);
      this.titleBlinkInterval = null;
    }
    document.title = this.originalDocTitle;
  }

  showAlarmModal(task) {
    const modal = document.getElementById('activeAlarmModal');
    if (!modal) return;

    const titleEl = document.getElementById('alarmModalTitle');
    if (titleEl) titleEl.textContent = task.title;

    const catEl = document.getElementById('alarmModalCategory');
    if (catEl) catEl.textContent = task.category || 'Routine Task';

    const iconEl = document.getElementById('alarmModalIcon');
    if (iconEl) iconEl.textContent = task.icon || '⏰';

    const descEl = document.getElementById('alarmModalDescription');
    if (descEl) descEl.textContent = task.description || '';

    const intEl = document.getElementById('alarmModalInterval');
    if (intEl) intEl.textContent = `Repeats every ${task.intervalMinutes} mins (${task.startTime} - ${task.endTime})`;

    // Spoken Voice Announcements Preview in Modal
    const voiceCard = document.getElementById('alarmModalVoiceCard');
    const enTextEl = document.getElementById('alarmModalVoiceEn');
    const hiTextEl = document.getElementById('alarmModalVoiceHi');
    const paTextEl = document.getElementById('alarmModalVoicePa');
    const badgeEl = document.getElementById('alarmModalVoiceBadge');

    if (voiceCard) {
      if (task.alertType === 'sound') {
        voiceCard.classList.add('hidden');
      } else {
        voiceCard.classList.remove('hidden');
        const lang = task.speechLang || 'both';

        if (enTextEl) {
          enTextEl.textContent = task.speechTextEn || `Time to ${task.title}!`;
          if (lang === 'hi' || lang === 'pa') {
            enTextEl.classList.add('hidden');
          } else {
            enTextEl.classList.remove('hidden');
          }
        }

        if (hiTextEl) {
          hiTextEl.textContent = task.speechTextHi || `${task.title} का समय हो गया है!`;
          if (lang === 'hi' || lang === 'both' || lang === 'all') {
            hiTextEl.classList.remove('hidden');
          } else {
            hiTextEl.classList.add('hidden');
          }
        }

        if (paTextEl) {
          paTextEl.textContent = task.speechTextPa || `${task.title} ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ!`;
          if (lang === 'pa' || lang === 'en_pa' || lang === 'all') {
            paTextEl.classList.remove('hidden');
          } else {
            paTextEl.classList.add('hidden');
          }
        }

        if (badgeEl) {
          if (lang === 'pa') badgeEl.textContent = 'ਪੰਜਾਬੀ (Punjabi)';
          else if (lang === 'hi') badgeEl.textContent = 'हिंदी (Hindi)';
          else if (lang === 'en') badgeEl.textContent = 'English';
          else if (lang === 'en_pa') badgeEl.textContent = 'English + ਪੰਜਾਬੀ';
          else if (lang === 'all') badgeEl.textContent = 'English, हिंदी & ਪੰਜਾਬੀ';
          else badgeEl.textContent = 'English & हिंदी';
        }
      }
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    modal.style.zIndex = '99999';
  }

  dismissAlarmModal() {
    this.sound.stopAlarm();
    this.stopTitleBlink();
    if (this.activeAlarmTask && this.scheduler) {
      this.scheduler.clearAlarmedState(this.activeAlarmTask.id);
    }
    const modal = document.getElementById('activeAlarmModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
    this.activeAlarmTask = null;
    this.renderTasks();
  }

  async handleAlarmMarkDone() {
    if (!this.activeAlarmTask) return;
    const task = this.activeAlarmTask;

    this.sound.stopAlarm();
    this.stopTitleBlink();

    // Reward sound & celebration confetti!
    this.sound.playTone('completion', 0.85);
    this.fireConfetti();

    // Mark completed in data store
    await this.dataStore.markTaskCompleted(task.id);
    if (this.scheduler) {
      this.scheduler.clearAlarmedState(task.id);
    }

    this.dismissAlarmModal();
  }

  async handleAlarmSnooze(minutes = 5) {
    if (!this.activeAlarmTask) return;
    const task = this.activeAlarmTask;

    this.sound.stopAlarm();
    this.stopTitleBlink();

    await this.dataStore.snoozeTask(task.id, minutes);
    if (this.scheduler) {
      this.scheduler.clearAlarmedState(task.id);
    }

    this.dismissAlarmModal();
  }

  fireConfetti() {
    if (window.confetti) {
      window.confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 }
      });
    }
  }

  // ==========================================
  // SCHEDULER TICK & TASK RENDERING
  // ==========================================
  handleSchedulerTick(taskStates) {
    this.latestTaskStates = taskStates;
    this.updateSummaryWidgets(taskStates);
    this.updateTaskCardsTick(taskStates);
  }

  updateSummaryWidgets(taskStates) {
    const totalActive = taskStates.filter(s => s.status === 'ACTIVE').length;
    const totalCompleted = this.dataStore.tasks.reduce((sum, t) => sum + (t.completedCountToday || 0), 0);

    const activeCountEl = document.getElementById('summaryActiveCount');
    if (activeCountEl) activeCountEl.textContent = totalActive;

    const completedCountEl = document.getElementById('summaryCompletedCount');
    if (completedCountEl) completedCountEl.textContent = totalCompleted;

    // Find nearest upcoming task
    const activeWithTime = taskStates
      .filter(s => s.secondsRemaining !== null && (s.status === 'ACTIVE' || s.status === 'UPCOMING' || s.status === 'SNOOZED'))
      .sort((a, b) => a.secondsRemaining - b.secondsRemaining);

    const nextWidget = document.getElementById('summaryNextAlarmText');
    const nextTaskName = document.getElementById('summaryNextTaskName');
    if (activeWithTime.length > 0) {
      const nearest = activeWithTime[0];
      if (nextWidget) nextWidget.textContent = this.scheduler.formatDuration(nearest.secondsRemaining);
      if (nextTaskName) nextTaskName.textContent = `${nearest.task.icon || '⏰'} ${nearest.task.title}`;
    } else {
      if (nextWidget) nextWidget.textContent = 'None Today';
      if (nextTaskName) nextTaskName.textContent = 'All tasks outside active window';
    }
  }

  renderTasks() {
    const grid = document.getElementById('taskGridContainer');
    if (!grid) return;

    let tasks = this.dataStore.tasks;

    if (this.activeFilter === 'active') {
      tasks = tasks.filter(t => {
        const state = this.latestTaskStates.find(s => s.task.id === t.id);
        return state && state.status === 'ACTIVE';
      });
    } else if (this.activeFilter === 'paused') {
      tasks = tasks.filter(t => !t.enabled);
    } else if (this.activeFilter === 'completed') {
      tasks = tasks.filter(t => (t.completedCountToday || 0) > 0);
    }

    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      tasks = tasks.filter(t => t.title.toLowerCase().includes(q) || (t.category && t.category.toLowerCase().includes(q)));
    }

    if (tasks.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full py-16 text-center rounded-2xl border border-slate-700/60 bg-slate-800/40 p-8">
          <div class="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-700/50 flex items-center justify-center text-3xl">⏰</div>
          <h3 class="text-lg font-semibold text-slate-200 mb-1">No reminder tasks found</h3>
          <p class="text-slate-400 text-sm max-w-md mx-auto mb-6">
            ${this.searchQuery ? `No tasks matched "${this.searchQuery}". Try a different search term.` : 'Create a custom interval task or restore default health habits.'}
          </p>
          <div class="flex items-center justify-center gap-3">
            <button onclick="window.app.openAddTaskModal()" class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-medium text-sm transition shadow-lg shadow-sky-600/30 cursor-pointer">
              + Add Custom Task
            </button>
            <button onclick="window.app.restoreDefaults()" class="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 font-medium text-sm transition cursor-pointer">
              Restore 3 Default Tasks
            </button>
          </div>
        </div>
      `;
      return;
    }

    grid.innerHTML = tasks.map(task => this.generateTaskCardHtml(task)).join('');
  }

  generateTaskCardHtml(task) {
    const state = this.latestTaskStates.find(s => s.task.id === task.id) || {
      status: task.enabled ? 'ACTIVE' : 'PAUSED',
      badgeText: task.enabled ? 'Active' : 'Paused',
      badgeColor: task.enabled ? 'emerald' : 'gray',
      secondsRemaining: null,
      percentElapsed: 0
    };

    const colorAccents = {
      sky: { border: 'border-sky-500/30', badge: 'bg-sky-500/20 text-sky-300 border-sky-500/30', progress: 'bg-sky-500' },
      emerald: { border: 'border-emerald-500/30', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', progress: 'bg-emerald-500' },
      amber: { border: 'border-amber-500/30', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30', progress: 'bg-amber-500' },
      purple: { border: 'border-purple-500/30', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30', progress: 'bg-purple-500' },
      rose: { border: 'border-rose-500/30', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/30', progress: 'bg-rose-500' }
    };
    const accent = colorAccents[task.color || 'sky'] || colorAccents.sky;

    const remainingStr = this.scheduler ? this.scheduler.formatDuration(state.secondsRemaining) : '--:--';

    // Voice announcement badge & summary
    const alertType = task.alertType || 'both';
    let voiceBadge = '';
    if (alertType === 'voice') {
      const langName = task.speechLang === 'hi' ? 'Hindi (हिंदी)' : (task.speechLang === 'en' ? 'English' : 'English + Hindi');
      voiceBadge = `<span class="inline-flex items-center gap-1 text-[11px] text-indigo-400 font-medium">🗣️ Voice: ${langName}</span>`;
    } else if (alertType === 'both') {
      const langName = task.speechLang === 'hi' ? 'Hindi' : (task.speechLang === 'en' ? 'English' : 'Eng + Hindi');
      voiceBadge = `<span class="inline-flex items-center gap-1 text-[11px] text-indigo-400 font-medium">🎵 Chime + 🗣️ ${langName} Voice</span>`;
    } else {
      voiceBadge = `<span class="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">🔔 Chime Only</span>`;
    }

    return `
      <div id="task-card-${task.id}" class="glass-card rounded-2xl p-5 border ${accent.border} flex flex-col justify-between relative overflow-hidden group">
        <!-- Top bar: Category + Status Badge -->
        <div class="flex items-center justify-between gap-2 mb-3">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${accent.badge}">
            <span>${task.icon || '⏰'}</span>
            <span>${task.category || 'Habit'}</span>
          </span>

          <span id="badge-${task.id}" class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${this.getBadgeClass(state.badgeColor)}">
            ${state.badgeText}
          </span>
        </div>

        <!-- Task Title & Note -->
        <div class="mb-3">
          <h3 class="text-lg font-bold text-white group-hover:text-sky-300 transition flex items-center gap-2">
            ${task.title}
          </h3>
          <p class="text-xs text-slate-400 mt-1 line-clamp-2">
            ${task.description || 'Interval routine reminder'}
          </p>
        </div>

        <!-- Spoken Voice Snippet Preview -->
        ${(task.speechTextHi || task.speechTextEn) ? `
          <div class="bg-indigo-950/30 border border-indigo-900/50 rounded-xl p-2.5 mb-3 text-[11px] text-indigo-200">
            <div class="flex items-center justify-between mb-1">
              <span class="text-indigo-400 font-semibold flex items-center gap-1">
                <span>🗣️ Spoken Voice-Over</span>
              </span>
              <button onclick="window.app.previewTaskSpeech('${task.id}')" class="text-[10px] text-sky-400 hover:text-white font-bold bg-indigo-900/60 px-2 py-0.5 rounded cursor-pointer">
                ▶ Listen
              </button>
            </div>
            ${task.speechTextHi ? `<div class="truncate text-slate-300">🇮🇳 <span class="font-sans">${task.speechTextHi}</span></div>` : ''}
            ${task.speechTextEn ? `<div class="truncate text-slate-400 text-[10px]">🇬🇧 ${task.speechTextEn}</div>` : ''}
          </div>
        ` : ''}

        <!-- Schedule Specs (Window & Interval) -->
        <div class="grid grid-cols-2 gap-2 text-xs bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80 mb-3">
          <div>
            <span class="text-slate-500 block text-[10px] uppercase font-bold tracking-wider">Active Window</span>
            <span class="text-slate-200 font-mono font-medium">${task.startTime} — ${task.endTime}</span>
          </div>
          <div>
            <span class="text-slate-500 block text-[10px] uppercase font-bold tracking-wider">Interval</span>
            <span class="text-sky-400 font-semibold">Every ${task.intervalMinutes} mins</span>
          </div>
        </div>

        <!-- Live Countdown & Progress Indicator -->
        <div class="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800 mb-4">
          <div class="flex items-center justify-between text-xs mb-1.5">
            <span class="text-slate-400 font-medium flex items-center gap-1">
              <svg class="w-3.5 h-3.5 text-sky-400 animate-spin" style="animation-duration: 4s;" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" class="opacity-25"></circle>
                <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" class="opacity-75"></path>
              </svg>
              Next alarm in
            </span>
            <span id="countdown-${task.id}" class="font-mono font-bold text-sm text-sky-300">
              ${remainingStr}
            </span>
          </div>

          <div class="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div id="progbar-${task.id}" class="h-2 rounded-full ${accent.progress} transition-all duration-700" style="width: ${state.percentElapsed || 0}%"></div>
          </div>

          <div class="flex items-center justify-between mt-2 pt-1 border-t border-slate-800/60 text-[11px] text-slate-400">
            <span>Completed: <strong class="text-emerald-400">${task.completedCountToday || 0}x</strong> today</span>
            ${voiceBadge}
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-800/80">
          <div class="flex items-center gap-1">
            <button onclick="window.app.triggerTaskNow('${task.id}')" title="Trigger Alarm & Spoken Voice Now" class="p-2 rounded-lg bg-sky-600/30 hover:bg-sky-600/50 text-sky-300 border border-sky-500/40 text-xs font-medium transition cursor-pointer flex items-center gap-1">
              🔔 Ring
            </button>
            <button onclick="window.app.quickLogCompletion('${task.id}')" title="Mark +1 Done" class="p-2 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 text-xs font-medium transition cursor-pointer flex items-center gap-1">
              ✅ Done
            </button>
            <button onclick="window.app.quickSnooze('${task.id}', 5)" title="Snooze 5 Mins" class="p-2 rounded-lg bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 border border-amber-500/40 text-xs font-medium transition cursor-pointer">
              +5m
            </button>
          </div>

          <div class="flex items-center gap-1">
            <button onclick="window.app.toggleTaskPause('${task.id}')" title="${task.enabled ? 'Pause' : 'Resume'}" class="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition cursor-pointer">
              ${task.enabled ? '⏸️' : '▶️'}
            </button>
            <button onclick="window.app.openEditTaskModal('${task.id}')" title="Edit Settings" class="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition cursor-pointer">
              ✏️
            </button>
            <button onclick="window.app.deleteTaskConfirm('${task.id}')" title="Delete Task" class="p-2 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-400 hover:text-red-400 text-xs transition cursor-pointer">
              🗑️
            </button>
          </div>
        </div>
      </div>
    `;
  }

  updateTaskCardsTick(taskStates) {
    taskStates.forEach(state => {
      const cdEl = document.getElementById(`countdown-${state.task.id}`);
      const progEl = document.getElementById(`progbar-${state.task.id}`);
      const badgeEl = document.getElementById(`badge-${state.task.id}`);

      if (cdEl) {
        cdEl.textContent = this.scheduler.formatDuration(state.secondsRemaining);
      }
      if (progEl) {
        progEl.style.width = `${state.percentElapsed}%`;
      }
      if (badgeEl) {
        badgeEl.textContent = state.badgeText;
        badgeEl.className = `px-2.5 py-0.5 rounded-full text-xs font-semibold ${this.getBadgeClass(state.badgeColor)}`;
      }
    });
  }

  getBadgeClass(color) {
    switch (color) {
      case 'emerald':
        return 'bg-emerald-900/50 text-emerald-300 border border-emerald-700/60';
      case 'amber':
        return 'bg-amber-900/50 text-amber-300 border border-amber-700/60';
      case 'blue':
        return 'bg-blue-900/50 text-blue-300 border border-blue-700/60';
      case 'purple':
        return 'bg-purple-900/50 text-purple-300 border border-purple-700/60';
      case 'gray':
      default:
        return 'bg-slate-800 text-slate-400 border border-slate-700';
    }
  }

  formatToneName(tone) {
    const map = {
      chime: 'Crystal Chime',
      digital: 'Digital Beep',
      bell: 'Zen Bowl',
      marimba: 'Marimba',
      harpsichord: 'Harpsichord',
      echo: 'Radar Echo',
      urgent: 'Urgent Siren'
    };
    return map[tone] || 'Chime';
  }

  // ==========================================
  // QUICK ACTIONS ON TASKS
  // ==========================================
  triggerTaskNow(taskId) {
    const task = this.dataStore.tasks.find(t => t.id === taskId);
    if (task) {
      this.sound.initAudio();
      this.handleAlarmTriggered(task);
    }
  }

  previewTaskSpeech(taskId) {
    const task = this.dataStore.tasks.find(t => t.id === taskId);
    if (task) {
      this.sound.initAudio();
      this.sound.voice.speakTask(task);
    }
  }

  previewVoice(lang) {
    this.sound.initAudio();
    if (lang === 'pa') {
      const text = document.getElementById('taskFormSpeechPa')?.value ||
                   'ਸਤਿ ਸ਼੍ਰੀ ਅਕਾਲ! ਇਹ ਤੁਹਾਡੀ ਪੰਜਾਬੀ ਰੀਮਾਈਂਡਰ ਆਵਾਜ਼ ਹੈ। ਤੁਹਾਡੀ ਸਿਹਤ ਅਤੇ ਸਮਾਂ ਸਾਡੀ ਪਹਿਲ ਹੈ।';
      this.sound.voice.speak(text, 'pa');
    } else if (lang === 'hi') {
      const text = document.getElementById('taskFormSpeechHi')?.value ||
                   'नमस्ते! यह आपकी हिंदी रिमाइंडर आवाज़ है। आपका स्वास्थ्य और समय हमारी प्राथमिकता है।';
      this.sound.voice.speak(text, 'hi');
    } else if (lang === 'both') {
      const textEn = document.getElementById('taskFormSpeechEn')?.value || 'PulseRemind voice test.';
      const textHi = document.getElementById('taskFormSpeechHi')?.value || 'पल्स रिमाइंड आवाज़ टेस्ट।';
      this.sound.voice.speakSequence([
        { text: textEn, lang: 'en' },
        { text: textHi, lang: 'hi' }
      ]);
    } else if (lang === 'en_pa') {
      const textEn = document.getElementById('taskFormSpeechEn')?.value || 'PulseRemind voice test.';
      const textPa = document.getElementById('taskFormSpeechPa')?.value || 'ਪਲਸ ਰੀਮਾਈਂਡ ਆਵਾਜ਼ ਟੈਸਟ।';
      this.sound.voice.speakSequence([
        { text: textEn, lang: 'en' },
        { text: textPa, lang: 'pa' }
      ]);
    } else {
      const text = document.getElementById('taskFormSpeechEn')?.value ||
                   'Hello! This is your English reminder voice. Ready to keep you healthy and on track.';
      this.sound.voice.speak(text, 'en');
    }
  }

  async testFullAlarmSequence() {
    if (this.sound.isMuted) {
      this.sound.isMuted = false;
    }
    await this.sound.initAudio();
    this.updateAudioIndicator();

    // Check notification permission if not yet requested
    if ('Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
        this.updateNotificationIndicator();
      } catch (e) {}
    }

    const curLang = (this.dataStore.currentProfile && this.dataStore.currentProfile.voiceLang) ||
                    localStorage.getItem('pulseremind_voice_lang') || this.selectedVoiceLang || 'en';

    // Fire test desktop notification so user sees the Windows popup right now!
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        let notifBody = 'Sound, voice, and desktop popups are working perfectly!';
        if (curLang === 'pa') notifBody = 'ਅਲਾਰਮ ਸਾਊਂਡ, ਪੰਜਾਬੀ ਆਵਾਜ਼ ਅਤੇ ਡੈਸਕਟੌਪ ਪੌਪ-ਅੱਪ ਬਿਲਕੁਲ ਸਹੀ ਕੰਮ ਕਰ ਰਹੇ ਹਨ!';
        else if (curLang === 'hi') notifBody = 'अलार्म साउंड, हिंदी आवाज़ और डेस्कटॉप पॉप-अप बिल्कुल सही काम कर रहे हैं!';

        const notif = new Notification('⏰ PulseRemind: Test Alarm & Voice', {
          body: notifBody,
          icon: '/static/favicon.ico',
          tag: `test-alarm-popup-${Date.now()}`
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch (e) {}
    }

    // 1. Play Crystal Bell Chime
    this.sound.playTone('chime', 0.9);

    // 2. Play Speech in active voice language
    setTimeout(() => {
      if (curLang === 'pa') {
        this.sound.voice.speak('ਪਲਸ ਰੀਮਾਈਂਡ ਆਵਾਜ਼ ਅਤੇ ਅਲਾਰਮ ਬਿਲਕੁਲ ਸਹੀ ਕੰਮ ਕਰ ਰਹੇ ਹਨ!', 'pa', () => {
          this.showToast('Test complete: Sound, Punjabi voice, and popups are active!');
        });
      } else if (curLang === 'hi') {
        this.sound.voice.speak('पल्स रिमाइंड आवाज़ और अलार्म बिल्कुल सही काम कर रहे हैं!', 'hi', () => {
          this.showToast('Test complete: Sound, Hindi voice, and popups are active!');
        });
      } else if (curLang === 'en_pa') {
        this.sound.voice.speakSequence([
          { text: 'PulseRemind sound and voice are working perfectly!', lang: 'en' },
          { text: 'ਪਲਸ ਰੀਮਾਈਂਡ ਆਵਾਜ਼ ਅਤੇ ਅਲਾਰਮ ਬਿਲਕੁਲ ਸਹੀ ਕੰਮ ਕਰ ਰਹੇ ਹਨ!', lang: 'pa' }
        ], () => {
          this.showToast('Test complete: Sound, bilingual English & Punjabi voice active!');
        });
      } else if (curLang === 'both') {
        this.sound.voice.speakSequence([
          { text: 'PulseRemind sound and voice are working perfectly!', lang: 'en' },
          { text: 'पल्स रिमाइंड आवाज़ और अलार्म बिल्कुल सही काम कर रहे हैं!', lang: 'hi' }
        ], () => {
          this.showToast('Test complete: Sound, bilingual English & Hindi voice active!');
        });
      } else {
        this.sound.voice.speak('PulseRemind sound and voice are working perfectly!', 'en', () => {
          this.showToast('Test complete: Sound, English voice, and popups are active!');
        });
      }
    }, 850);

    this.showToast('Testing Alarm: Chime, Voice & Desktop Popup...');
  }

  async quickLogCompletion(taskId) {
    this.sound.playTone('completion', 0.85);
    this.fireConfetti();
    await this.dataStore.markTaskCompleted(taskId);
    if (this.scheduler) this.scheduler.clearAlarmedState(taskId);
    this.renderTasks();
  }

  async quickSnooze(taskId, minutes = 5) {
    await this.dataStore.snoozeTask(taskId, minutes);
    if (this.scheduler) this.scheduler.clearAlarmedState(taskId);
    this.renderTasks();
  }

  async toggleTaskPause(taskId) {
    const task = this.dataStore.tasks.find(t => t.id === taskId);
    if (task) {
      task.enabled = !task.enabled;
      await this.dataStore.saveTask(task);
      this.renderTasks();
    }
  }

  async deleteTaskConfirm(taskId) {
    const task = this.dataStore.tasks.find(t => t.id === taskId);
    if (!task) return;
    if (confirm(`Are you sure you want to delete "${task.title}"?`)) {
      await this.dataStore.deleteTask(taskId);
      this.renderTasks();
    }
  }

  async restoreDefaults() {
    if (confirm('Restore the 3 default tasks with Hindi and English voice reminders?')) {
      const profId = this.dataStore.currentProfile ? this.dataStore.currentProfile.id : 'default-profile';
      await this.dataStore.resetDefaultTasks(profId);
      this.renderTasks();
    }
  }

  // ==========================================
  // TASK ADD / EDIT MODAL
  // ==========================================
  openAddTaskModal(templateName = null) {
    this.editingTaskId = null;
    document.getElementById('taskModalHeading').textContent = 'Add New Interval Task';
    document.getElementById('taskFormId').value = '';
    
    // Default form values
    let title = '';
    let category = 'Movement';
    let icon = '⏰';
    let description = '';
    let startTime = '09:00';
    let endTime = '18:00';
    let interval = 45;
    let soundTone = 'chime';
    let alertType = 'both';
    let speechLang = this.dataStore.currentProfile?.voiceLang || 'both';
    let speechEn = '';
    let speechHi = '';
    let speechPa = '';
    let color = 'sky';

    if (templateName === 'water') {
      title = 'Drink Water';
      category = 'Hydration';
      icon = '💧';
      description = 'Drink a 250ml glass of fresh water to keep your body and brain hydrated.';
      startTime = '08:30';
      endTime = '19:30';
      interval = 45;
      soundTone = 'marimba';
      alertType = 'both';
      speechEn = 'Time to drink water! Please take a glass of fresh water to stay hydrated.';
      speechHi = 'पानी पीने का समय हो गया है! कृपया एक गिलास ताज़ा पानी पिएं और स्वस्थ रहें।';
      speechPa = 'ਪਾਣੀ ਪੀਣ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਗਿਲਾਸ ਤਾਜ਼ਾ ਪਾਣੀ ਪੀਓ ਅਤੇ ਤੰਦਰੁਸਤ ਰਹੋ।';
      color = 'sky';
    } else if (templateName === 'walk') {
      title = 'Standup and walk';
      category = 'Movement';
      icon = '🚶';
      description = 'Break sedentary posture! Stand up, walk around for 2 minutes to boost circulation and relieve spine pressure.';
      startTime = '09:00';
      endTime = '18:00';
      interval = 60;
      soundTone = 'digital';
      alertType = 'both';
      speechEn = 'Time to stand up and walk! Take a 2-minute walking break to improve blood circulation.';
      speechHi = 'उठने और टहलने का समय हो गया है! दो मिनट के लिए टहलिए और सक्रिय रहिए।';
      speechPa = 'ਉੱਠਣ ਅਤੇ ਟਹਿਲਣ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਬਲੱਡ ਸਰਕੂਲੇਸ਼ਨ ਵਧੀਆ ਰੱਖਣ ਲਈ ਦੋ ਮਿੰਟ ਲਈ ਸੈਰ ਕਰੋ।';
      color = 'emerald';
    } else if (templateName === 'stretch') {
      title = 'Stretch your body';
      category = 'Flexibility';
      icon = '🧘';
      description = 'Release physical muscle tension! Roll shoulders back, gently stretch neck, wrists, lower back, and hamstrings.';
      startTime = '09:30';
      endTime = '18:30';
      interval = 90;
      soundTone = 'bell';
      alertType = 'both';
      speechEn = 'Time to stretch your body! Roll your shoulders back and relax your muscles.';
      speechHi = 'शरीर को स्ट्रेच करने का समय हो गया है! अपने कंधों और मांसपेशियों को आराम दीजिए।';
      speechPa = 'ਸਰੀਰ ਨੂੰ ਸਟ੍ਰੈਚ ਕਰਨ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਆਪਣੇ ਮੋਢਿਆਂ, ਗਰਦਨ ਅਤੇ ਮਾਸਪੇਸ਼ੀਆਂ ਨੂੰ ਆਰਾਮ ਦਿਓ।';
      color = 'amber';
    } else if (templateName === 'eye') {
      title = '20-20-20 Eye Rest';
      category = 'Eye Health';
      icon = '👁️';
      description = 'Look at an object 20 feet away for 20 seconds to prevent digital eye strain.';
      startTime = '09:00';
      endTime = '18:00';
      interval = 20;
      soundTone = 'echo';
      alertType = 'both';
      speechEn = 'Time to rest your eyes! Look at an object 20 feet away for 20 seconds.';
      speechHi = 'आंखों को आराम देने का समय हो गया है! बीस फीट दूर देखकर आंखों को विश्राम दें।';
      speechPa = 'ਅੱਖਾਂ ਨੂੰ ਆਰਾਮ ਦੇਣ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ! ਵੀਹ ਸਕਿੰਟਾਂ ਲਈ ਵੀਹ ਫੁੱਟ ਦੂਰ ਕਿਸੇ ਚੀਜ਼ ਨੂੰ ਦੇਖੋ।';
      color = 'purple';
    } else if (templateName === 'posture') {
      title = 'Posture Check & Deep Breath';
      category = 'Ergonomics';
      icon = '🪑';
      description = 'Sit upright, unclench jaw, lower shoulders, and take 3 deep diaphragmatic breaths.';
      startTime = '09:00';
      endTime = '18:00';
      interval = 30;
      soundTone = 'harpsichord';
      alertType = 'both';
      speechEn = 'Posture check! Sit straight and take three slow, deep breaths.';
      speechHi = 'अपनी मुद्रा ठीक करें! सीधे बैठिए और तीन गहरी सांसें लीजिए।';
      speechPa = 'ਆਪਣਾ ਪੋਸਚਰ ਸਹੀ ਕਰੋ! ਸਿੱਧੇ ਬੈਠੋ ਅਤੇ ਤਿੰਨ ਲੰਬੇ ਡੂੰਘੇ ਸਾਹ ਲਓ।';
      color = 'rose';
    } else if (templateName === 'test1m') {
      title = '1-Minute Quick Test Alarm';
      category = 'Quick Test';
      icon = '⚡';
      description = 'Quick 1-minute test alarm to verify sounds and Hindi, English, & Punjabi spoken announcements.';
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      startTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      endTime = '23:59';
      interval = 1;
      soundTone = 'chime';
      alertType = 'both';
      speechEn = 'Quick test successful! PulseRemind alarm and English voice are working properly.';
      speechHi = 'क्विक टेस्ट सफल हुआ! अलार्म और हिंदी आवाज़ बिल्कुल सही काम कर रहे हैं।';
      speechPa = 'ਕਵਿੱਕ ਟੈਸਟ ਸਫਲ ਰਿਹਾ! ਅਲਾਰਮ ਅਤੇ ਪੰਜਾਬੀ ਆਵਾਜ਼ ਬਿਲਕੁਲ ਸਹੀ ਕੰਮ ਕਰ ਰਹੇ ਹਨ।';
      color = 'sky';
    }

    document.getElementById('taskFormTitle').value = title;
    document.getElementById('taskFormCategory').value = category;
    document.getElementById('taskFormIcon').value = icon;
    document.getElementById('taskFormDescription').value = description;
    document.getElementById('taskFormStartTime').value = startTime;
    document.getElementById('taskFormEndTime').value = endTime;
    document.getElementById('taskFormInterval').value = interval;
    document.getElementById('taskFormSoundTone').value = soundTone;
    document.getElementById('taskFormAlertType').value = alertType;
    document.getElementById('taskFormSpeechLang').value = speechLang;
    document.getElementById('taskFormSpeechEn').value = speechEn;
    document.getElementById('taskFormSpeechHi').value = speechHi;
    const paInput = document.getElementById('taskFormSpeechPa');
    if (paInput) paInput.value = speechPa;
    document.getElementById('taskFormColor').value = color;

    const modal = document.getElementById('taskEditModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  openEditTaskModal(taskId) {
    const task = this.dataStore.tasks.find(t => t.id === taskId);
    if (!task) return;

    this.editingTaskId = taskId;
    document.getElementById('taskModalHeading').textContent = 'Edit Interval Task';
    document.getElementById('taskFormId').value = task.id;
    document.getElementById('taskFormTitle').value = task.title;
    document.getElementById('taskFormCategory').value = task.category || '';
    document.getElementById('taskFormIcon').value = task.icon || '⏰';
    document.getElementById('taskFormDescription').value = task.description || '';
    document.getElementById('taskFormStartTime').value = task.startTime || '09:00';
    document.getElementById('taskFormEndTime').value = task.endTime || '18:00';
    document.getElementById('taskFormInterval').value = task.intervalMinutes || 45;
    document.getElementById('taskFormSoundTone').value = task.soundTone || 'chime';
    document.getElementById('taskFormAlertType').value = task.alertType || 'both';
    document.getElementById('taskFormSpeechLang').value = task.speechLang || 'both';
    document.getElementById('taskFormSpeechEn').value = task.speechTextEn || '';
    document.getElementById('taskFormSpeechHi').value = task.speechTextHi || '';
    const paInput = document.getElementById('taskFormSpeechPa');
    if (paInput) paInput.value = task.speechTextPa || '';
    document.getElementById('taskFormColor').value = task.color || 'sky';

    const modal = document.getElementById('taskEditModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  closeTaskModal() {
    const modal = document.getElementById('taskEditModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  async saveTaskFromForm(e) {
    e.preventDefault();
    const profId = this.dataStore.currentProfile ? this.dataStore.currentProfile.id : 'default-profile';

    const taskData = {
      id: document.getElementById('taskFormId').value || null,
      profileId: profId,
      title: document.getElementById('taskFormTitle').value.trim(),
      category: document.getElementById('taskFormCategory').value.trim() || 'General',
      icon: document.getElementById('taskFormIcon').value.trim() || '⏰',
      description: document.getElementById('taskFormDescription').value.trim(),
      startTime: document.getElementById('taskFormStartTime').value || '09:00',
      endTime: document.getElementById('taskFormEndTime').value || '18:00',
      intervalMinutes: parseInt(document.getElementById('taskFormInterval').value, 10) || 45,
      soundTone: document.getElementById('taskFormSoundTone').value || 'chime',
      alertType: document.getElementById('taskFormAlertType').value || 'both',
      speechLang: document.getElementById('taskFormSpeechLang').value || 'both',
      speechTextEn: document.getElementById('taskFormSpeechEn').value.trim(),
      speechTextHi: document.getElementById('taskFormSpeechHi').value.trim(),
      speechTextPa: (document.getElementById('taskFormSpeechPa')?.value || '').trim(),
      color: document.getElementById('taskFormColor').value || 'sky',
      enabled: true
    };

    if (!taskData.title) {
      alert('Please provide a task title');
      return;
    }

    await this.dataStore.saveTask(taskData);
    this.closeTaskModal();
    this.renderTasks();
  }

  // ==========================================
  // PROFILE & SETTINGS MODAL
  // ==========================================
  openProfileModal() {
    const prof = this.dataStore.currentProfile;
    if (!prof) return;

    document.getElementById('settingsProfName').value = prof.name;
    document.getElementById('settingsProfAvatar').value = prof.avatar || '👤';

    // Set voice language radio
    const lang = prof.voiceLang || 'en';
    const radio = document.querySelector(`input[name="profileVoiceLangRadio"][value="${lang}"]`);
    if (radio) radio.checked = true;

    this.renderProfileSwitchList();

    const modal = document.getElementById('profileSettingsModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  closeProfileModal() {
    const modal = document.getElementById('profileSettingsModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  renderProfileSwitchList() {
    const container = document.getElementById('profileSwitchContainer');
    if (!container) return;

    container.innerHTML = this.dataStore.profiles.map(p => {
      const isCurrent = this.dataStore.currentProfile && this.dataStore.currentProfile.id === p.id;
      return `
        <div class="flex items-center justify-between p-3 rounded-xl border ${isCurrent ? 'border-sky-500 bg-sky-950/30' : 'border-slate-700 bg-slate-800/40'}">
          <div class="flex items-center gap-3">
            <span class="text-2xl">${p.avatar || '👤'}</span>
            <div>
              <div class="font-semibold text-sm text-white">${p.name} ${isCurrent ? '<span class="text-xs text-sky-400 font-normal">(Active)</span>' : ''}</div>
              <div class="text-xs text-slate-400">Voice: ${this.getVoiceLangDisplayName(p.voiceLang || 'en')}</div>
            </div>
          </div>
          ${!isCurrent ? `
            <button onclick="window.app.switchProfileTo('${p.id}')" class="px-3 py-1.5 rounded-lg bg-sky-600/30 hover:bg-sky-600 text-sky-300 hover:text-white text-xs font-semibold transition cursor-pointer">
              Switch
            </button>
          ` : `
            <span class="text-xs text-emerald-400 font-medium">Current</span>
          `}
        </div>
      `;
    }).join('');
  }

  openProfileSwitchModal() {
    this.closeProfileModal();
    const container = document.getElementById('quickProfileSwitchContainer');
    if (container) {
      container.innerHTML = this.dataStore.profiles.map(p => {
        const isCurrent = this.dataStore.currentProfile && this.dataStore.currentProfile.id === p.id;
        return `
          <div onclick="window.app.switchProfileTo('${p.id}')" class="flex items-center justify-between p-3.5 rounded-2xl border transition cursor-pointer ${isCurrent ? 'border-sky-500 bg-sky-950/40 ring-1 ring-sky-500/50' : 'border-slate-800 bg-slate-900/60 hover:bg-slate-800/80 hover:border-slate-700'}">
            <div class="flex items-center gap-3">
              <span class="text-3xl">${p.avatar || '👤'}</span>
              <div class="text-left">
                <div class="font-bold text-sm text-white">${p.name} ${isCurrent ? '<span class="text-xs text-sky-400 font-normal">(Active)</span>' : ''}</div>
                <div class="text-xs text-slate-400">🗣️ ${this.getVoiceLangDisplayName(p.voiceLang || 'en')}</div>
              </div>
            </div>
            <div class="text-xs font-semibold ${isCurrent ? 'text-sky-400' : 'text-slate-400'}">
              ${isCurrent ? 'Selected' : 'Tap to Switch →'}
            </div>
          </div>
        `;
      }).join('');
    }

    const modal = document.getElementById('profileQuickSwitchModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  }

  closeProfileSwitchModal() {
    const modal = document.getElementById('profileQuickSwitchModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  switchProfileTo(profId) {
    const prof = this.dataStore.profiles.find(p => p.id === profId);
    if (prof) {
      this.closeProfileModal();
      this.closeProfileSwitchModal();
      this.setCurrentProfile(prof);
      this.unlockApp();
      this.updateVoiceLangUI();
      this.showToast(`Switched profile to ${prof.name}`);
    }
  }

  async saveProfileBasicSettings() {
    const prof = this.dataStore.currentProfile;
    if (!prof) return;

    const name = document.getElementById('settingsProfName').value.trim();
    const avatar = document.getElementById('settingsProfAvatar').value.trim();

    if (!name) {
      alert('Profile name cannot be empty');
      return;
    }

    await this.dataStore.updateProfile(prof.id, { name, avatar });
    prof.name = name;
    prof.avatar = avatar;

    this.updateProfileBadgeUI();
    this.closeProfileModal();
    this.showToast('Profile preferences updated!');
  }

  async saveProfileVoiceLang() {
    const prof = this.dataStore.currentProfile;
    if (!prof) return;

    const sel = document.querySelector('input[name="profileVoiceLangRadio"]:checked')?.value || 'en';
    await this.dataStore.updateProfile(prof.id, { voiceLang: sel });
    prof.voiceLang = sel;
    localStorage.setItem('pulseremind_voice_lang', sel);
    localStorage.setItem('pulseremind_user_chose_voice_lang', 'true');
    this.selectedVoiceLang = sel;

    this.updateVoiceLangUI();
    this.showToast(`Voice language updated to ${this.getVoiceLangDisplayName(sel)}!`);
    this.previewVoice(sel);
  }

  previewSelectedProfileVoice() {
    const sel = document.querySelector('input[name="profileVoiceLangRadio"]:checked')?.value || 'en';
    this.previewVoice(sel);
  }

  openCreateProfileModal() {
    this.closeProfileModal();
    this.closeProfileSwitchModal();
    document.getElementById('newProfName').value = '';
    const langSelect = document.getElementById('newProfVoiceLang');
    if (langSelect) langSelect.value = 'en';
    document.getElementById('newProfAvatar').value = '💼';

    const modal = document.getElementById('createProfileModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  closeCreateProfileModal() {
    const modal = document.getElementById('createProfileModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  async submitCreateProfile(e) {
    e.preventDefault();
    const name = document.getElementById('newProfName').value.trim();
    const avatar = document.getElementById('newProfAvatar').value.trim() || '👤';
    const voiceLang = document.getElementById('newProfVoiceLang')?.value || 'en';

    if (!name) {
      alert('Please enter a profile name');
      return;
    }

    const newProf = await this.dataStore.createProfile({
      name,
      avatar,
      voiceLang,
      pin: '',
      pinEnabled: false
    });

    this.closeCreateProfileModal();
    this.closeProfileSwitchModal();
    this.closeProfileModal();
    this.setCurrentProfile(newProf);
    this.unlockApp();
    this.updateVoiceLangUI();
    this.showToast(`Welcome, ${name}! Profile created with ${this.getVoiceLangDisplayName(voiceLang)} voice.`);
  }

  // ==========================================
  // EVENT BINDINGS
  // ==========================================
  bindEvents() {
    const audioBtn = document.getElementById('audioStatusBtn');
    if (audioBtn) {
      audioBtn.addEventListener('click', async () => {
        await this.sound.initAudio();
        if (this.sound.isMuted) {
          this.sound.isMuted = false;
          this.sound.playTone('chime', 0.6);
          this.showToast('Sound unmuted and ready!');
        } else if (!this.sound.isUnlocked) {
          this.sound.playTone('chime', 0.6);
          this.showToast('Audio unlocked and ready!');
        } else {
          const muted = this.sound.toggleMute();
          if (!muted) {
            this.sound.playTone('chime', 0.6);
            this.showToast('Sound unmuted');
          } else {
            this.showToast('Sound muted');
          }
        }
        this.updateAudioIndicator();
      });
    }

    const volSlider = document.getElementById('globalVolumeSlider');
    if (volSlider) {
      volSlider.addEventListener('input', (e) => {
        const val = e.target.value / 100;
        this.sound.setVolume(val);
      });
    }

    document.querySelectorAll('.filter-tab-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-tab-btn').forEach(b => {
          b.classList.remove('bg-sky-600', 'text-white');
          b.classList.add('bg-slate-800', 'text-slate-300');
        });
        btn.classList.add('bg-sky-600', 'text-white');
        btn.classList.remove('bg-slate-800', 'text-slate-300');
        this.activeFilter = btn.dataset.filter || 'all';
        this.renderTasks();
      });
    });

    const searchInput = document.getElementById('taskSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value;
        this.renderTasks();
      });
    }

    const taskForm = document.getElementById('taskFormElement');
    if (taskForm) {
      taskForm.addEventListener('submit', (e) => this.saveTaskFromForm(e));
    }

    const newProfForm = document.getElementById('newProfileFormElement');
    if (newProfForm) {
      newProfForm.addEventListener('submit', (e) => this.submitCreateProfile(e));
    }
  }

  // ==========================================
  // TOAST NOTIFICATIONS
  // ==========================================
  showToast(msg) {
    let container = document.getElementById('globalToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'globalToastContainer';
      container.className = 'fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-slate-900/95 text-white text-xs font-semibold border border-slate-700 shadow-2xl backdrop-blur-xl transition-all transform translate-y-2 opacity-0 duration-200';
    toast.innerHTML = `<span>✨</span><span>${msg}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    });
    setTimeout(() => {
      toast.classList.add('translate-y-2', 'opacity-0');
      setTimeout(() => toast.remove(), 250);
    }, 3200);
  }

  // ==========================================
  // AI TOOLS HUB CONTROLLER & METHODS
  // ==========================================
  switchMainTab(tabName) {
    this.currentMainTab = tabName;
    const remindersView = document.getElementById('remindersView');
    const aiToolsView = document.getElementById('aiToolsView');
    const indianMarketView = document.getElementById('indianMarketView');
    const navReminders = document.getElementById('navTabReminders');
    const navAi = document.getElementById('navTabAiTools');
    const navIndian = document.getElementById('navTabIndianMarket');

    const inactiveClass = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800/80';

    if (remindersView) remindersView.classList.add('hidden');
    if (aiToolsView) aiToolsView.classList.add('hidden');
    if (indianMarketView) indianMarketView.classList.add('hidden');

    if (navReminders) navReminders.className = inactiveClass;
    if (navAi) navAi.className = inactiveClass;
    if (navIndian) navIndian.className = inactiveClass;

    if (tabName === 'aiTools') {
      if (aiToolsView) aiToolsView.classList.remove('hidden');
      if (navAi) navAi.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer bg-indigo-600 text-white shadow-sm';
      this.renderAiTools();
    } else if (tabName === 'indianMarket') {
      if (indianMarketView) indianMarketView.classList.remove('hidden');
      if (navIndian) navIndian.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer bg-emerald-600 text-white shadow-sm';
      this.renderIndianMarket();
    } else {
      if (remindersView) remindersView.classList.remove('hidden');
      if (navReminders) navReminders.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer bg-sky-600 text-white shadow-sm';
    }
  }

  setAiToolsCategory(catKey) {
    this.aiToolsActiveCategory = catKey;
    document.querySelectorAll('.ai-cat-pill').forEach(btn => {
      if (btn.dataset.cat === catKey) {
        btn.className = 'ai-cat-pill px-3 py-1 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer';
      } else {
        btn.className = 'ai-cat-pill px-3 py-1 rounded-xl text-xs font-semibold bg-slate-800/80 text-slate-300 hover:text-white transition cursor-pointer';
      }
    });
    this.renderAiTools();
  }

  handleAiToolsSearch(query) {
    this.aiToolsSearchQuery = (query || '').toLowerCase().trim();
    this.renderAiTools();
  }

  setAiToolsViewMode(mode) {
    this.aiToolsViewMode = mode;
    const gridEl = document.getElementById('aiToolsGridContainer');
    const tableEl = document.getElementById('aiToolsTableContainer');
    const gridBtn = document.getElementById('aiViewGridBtn');
    const tableBtn = document.getElementById('aiViewTableBtn');

    if (mode === 'table') {
      if (gridEl) gridEl.classList.add('hidden');
      if (tableEl) tableEl.classList.remove('hidden');
      if (gridBtn) gridBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer';
      if (tableBtn) tableBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer';
    } else {
      if (gridEl) gridEl.classList.remove('hidden');
      if (tableEl) tableEl.classList.add('hidden');
      if (gridBtn) gridBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition cursor-pointer';
      if (tableBtn) tableBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer';
    }
  }

  renderAiTools() {
    const gridContainer = document.getElementById('aiToolsGridContainer');
    const tableBody = document.getElementById('aiToolsTableBody');
    const countEl = document.getElementById('aiToolsResultCount');
    if (!gridContainer || !tableBody) return;

    const filtered = AI_TOOLS_DATA.filter(tool => {
      const matchCat = (this.aiToolsActiveCategory === 'all' || tool.catKey === this.aiToolsActiveCategory);
      const matchSearch = (!this.aiToolsSearchQuery ||
        tool.name.toLowerCase().includes(this.aiToolsSearchQuery) ||
        tool.desc.toLowerCase().includes(this.aiToolsSearchQuery) ||
        tool.category.toLowerCase().includes(this.aiToolsSearchQuery));
      return matchCat && matchSearch;
    });

    if (countEl) countEl.textContent = filtered.length;

    if (filtered.length === 0) {
      gridContainer.innerHTML = `
        <div class="col-span-full py-16 text-center text-slate-400 space-y-3">
          <div class="text-4xl">🔍</div>
          <div class="text-base font-semibold text-white">No AI tools found</div>
          <div class="text-xs text-slate-500">Try clearing your search query or picking another category pill.</div>
          <button onclick="window.app.setAiToolsCategory('all'); document.getElementById('aiToolsSearchInput').value=''; window.app.handleAiToolsSearch('')" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 transition cursor-pointer">
            Reset Filters
          </button>
        </div>
      `;
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" class="py-12 text-center text-slate-400">No AI tools matching your filter.</td>
        </tr>
      `;
      return;
    }

    // 1. Render Cards Grid
    gridContainer.innerHTML = filtered.map((tool, idx) => {
      return `
        <div class="glass-panel p-5 rounded-3xl border border-slate-800/90 hover:border-indigo-500/50 hover:shadow-xl hover:shadow-indigo-500/10 transition flex flex-col justify-between group">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-2xl group-hover:scale-110 transition">
                  ${tool.icon}
                </div>
                <div>
                  <h3 class="text-base font-bold text-white group-hover:text-indigo-300 transition">
                    ${tool.name}
                  </h3>
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                    ${tool.category}
                  </span>
                </div>
              </div>
              <button onclick="window.app.copySingleAiLink('${tool.url}', '${tool.name}')" title="Copy Link" class="p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer text-xs">
                📋
              </button>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed min-h-[48px]">
              ${tool.desc}
            </p>
          </div>
          <div class="pt-4 mt-2 border-t border-slate-800/80 flex items-center justify-between">
            <span class="text-[11px] font-mono text-slate-500 truncate max-w-[150px]" title="${tool.url}">
              ${tool.url.replace('https://', '')}
            </span>
            <a href="${tool.url}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition cursor-pointer">
              <span>Open Tool</span>
              <span>↗</span>
            </a>
          </div>
        </div>
      `;
    }).join('');

    // 2. Render Excel Table
    tableBody.innerHTML = filtered.map((tool, idx) => {
      const isEven = (idx % 2 === 0);
      return `
        <tr class="${isEven ? 'bg-slate-900/40' : 'bg-slate-900/80'} hover:bg-indigo-950/30 transition">
          <td class="py-3 px-4 text-center font-mono text-slate-500 font-bold">${idx + 1}</td>
          <td class="py-3 px-4">
            <div class="flex items-center gap-2 font-bold text-white">
              <span>${tool.icon}</span>
              <span>${tool.name}</span>
            </div>
          </td>
          <td class="py-3 px-4">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
              ${tool.category}
            </span>
          </td>
          <td class="py-3 px-4 text-slate-300 leading-relaxed">
            ${tool.desc}
          </td>
          <td class="py-3 px-4 text-right whitespace-nowrap">
            <div class="flex items-center justify-end gap-2">
              <button onclick="window.app.copySingleAiLink('${tool.url}', '${tool.name}')" title="Copy Link" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer text-xs">
                📋
              </button>
              <a href="${tool.url}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition cursor-pointer">
                <span>Visit ↗</span>
              </a>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  copySingleAiLink(url, name) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        this.showToast(`Copied link for ${name}!`);
      }).catch(() => {
        prompt(`Copy link for ${name}:`, url);
      });
    } else {
      prompt(`Copy link for ${name}:`, url);
    }
  }

  copyAllAiToolsLinks() {
    const text = AI_TOOLS_DATA.map(t => `${t.name}\t${t.category}\t${t.desc}\t${t.url}`).join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast(`Copied all 37 AI tools and links to clipboard!`);
      }).catch(() => {
        this.downloadAiToolsCsv();
      });
    } else {
      this.downloadAiToolsCsv();
    }
  }

  downloadAiToolsCsv() {
    const headers = "Name,Category,Description,Link\n";
    const rows = AI_TOOLS_DATA.map(t => {
      const name = `"${t.name.replace(/"/g, '""')}"`;
      const cat = `"${t.category.replace(/"/g, '""')}"`;
      const desc = `"${t.desc.replace(/"/g, '""')}"`;
      const url = `"${t.url.replace(/"/g, '""')}"`;
      return `${name},${cat},${desc},${url}`;
    }).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "AI_Tools_Directory.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.showToast("Downloaded AI_Tools_Directory.csv!");
  }

  // ==========================================
  // INDIAN MARKET INDICES HUB CONTROLLER & METHODS
  // ==========================================
  setIndianMarketCategory(catKey) {
    this.indianMarketActiveCategory = catKey;
    document.querySelectorAll('.in-cat-pill').forEach(btn => {
      if (btn.dataset.cat === catKey) {
        btn.className = 'in-cat-pill px-3 py-1 rounded-xl text-xs font-semibold bg-emerald-600 text-white transition cursor-pointer';
      } else {
        btn.className = 'in-cat-pill px-3 py-1 rounded-xl text-xs font-semibold bg-slate-800/80 text-slate-300 hover:text-white transition cursor-pointer';
      }
    });
    this.renderIndianMarket();
  }

  handleIndianMarketSearch(query) {
    this.indianMarketSearchQuery = (query || '').toLowerCase().trim();
    this.renderIndianMarket();
  }

  setIndianMarketViewMode(mode) {
    this.indianMarketViewMode = mode;
    const gridEl = document.getElementById('indianMarketGridContainer');
    const tableEl = document.getElementById('indianMarketTableContainer');
    const gridBtn = document.getElementById('inViewGridBtn');
    const tableBtn = document.getElementById('inViewTableBtn');

    if (mode === 'table') {
      if (gridEl) gridEl.classList.add('hidden');
      if (tableEl) tableEl.classList.remove('hidden');
      if (gridBtn) gridBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer';
      if (tableBtn) tableBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white transition cursor-pointer';
    } else {
      if (gridEl) gridEl.classList.remove('hidden');
      if (tableEl) tableEl.classList.add('hidden');
      if (gridBtn) gridBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white transition cursor-pointer';
      if (tableBtn) tableBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer';
    }
  }

  startIndianMarketClock() {
    if (this.indianMarketClockInterval) clearInterval(this.indianMarketClockInterval);

    const updateClock = () => {
      // Calculate Indian Standard Time (UTC + 5:30)
      const now = new Date();
      const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
      const istMs = utcMs + (5.5 * 3600000);
      const istDate = new Date(istMs);

      const hours = istDate.getHours();
      const mins = istDate.getMinutes();
      const secs = istDate.getSeconds();
      const day = istDate.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat

      const hours12 = hours % 12 || 12;
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const timeStr = `${hours12.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')} ${ampm} IST`;

      const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const dayStr = daysOfWeek[day];

      const clockEl = document.getElementById('indianMarketClockText');
      if (clockEl) {
        clockEl.textContent = `${dayStr} ${timeStr}`;
      }

      // NSE / BSE Market Session Logic:
      // Mon-Fri:
      // Pre-market: 09:00 - 09:08 IST
      // Normal Trading: 09:15 - 15:30 IST
      // Post-market: 15:40 - 16:00 IST
      const currentIstMinutes = hours * 60 + mins;
      const isWeekday = (day >= 1 && day <= 5);

      const statusBadge = document.getElementById('indianMarketStatusBadge');
      const statusDot = document.getElementById('indianMarketStatusDot');
      const statusText = document.getElementById('indianMarketStatusText');

      if (statusText && statusDot) {
        if (!isWeekday) {
          statusText.textContent = 'Market Closed (Weekend)';
          statusDot.className = 'w-2 h-2 rounded-full bg-rose-500';
          if (statusBadge) statusBadge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-950/40 text-rose-300 border border-rose-800/60';
        } else if (currentIstMinutes >= 9 * 60 + 15 && currentIstMinutes < 15 * 60 + 30) {
          statusText.textContent = 'Live Market Open (09:15 - 15:30 IST)';
          statusDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
          if (statusBadge) statusBadge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/60 text-emerald-300 border border-emerald-700/80';
        } else if (currentIstMinutes >= 9 * 60 && currentIstMinutes <= 9 * 60 + 8) {
          statusText.textContent = 'Pre-Open Session (09:00 - 09:08 IST)';
          statusDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
          if (statusBadge) statusBadge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-950/60 text-amber-300 border border-amber-700/80';
        } else if (currentIstMinutes >= 15 * 60 + 40 && currentIstMinutes <= 16 * 60) {
          statusText.textContent = 'Post-Closing Session (15:40 - 16:00 IST)';
          statusDot.className = 'w-2 h-2 rounded-full bg-sky-400';
          if (statusBadge) statusBadge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-950/60 text-sky-300 border border-sky-700/80';
        } else {
          statusText.textContent = 'Market Closed (Opens 09:15 AM IST)';
          statusDot.className = 'w-2 h-2 rounded-full bg-slate-400';
          if (statusBadge) statusBadge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-900/90 text-slate-300 border border-slate-700';
        }
      }
    };

    updateClock();
    this.indianMarketClockInterval = setInterval(updateClock, 1000);
  }

  renderIndianMarket() {
    const gridContainer = document.getElementById('indianMarketGridContainer');
    const tableBody = document.getElementById('indianMarketTableBody');
    const countEl = document.getElementById('indianMarketResultCount');
    if (!gridContainer || !tableBody) return;

    const filtered = INDIAN_MARKET_DATA.filter(item => {
      const matchCat = (this.indianMarketActiveCategory === 'all' || item.catKey === this.indianMarketActiveCategory);
      const matchSearch = (!this.indianMarketSearchQuery ||
        item.name.toLowerCase().includes(this.indianMarketSearchQuery) ||
        item.desc.toLowerCase().includes(this.indianMarketSearchQuery) ||
        item.keyHoldings.toLowerCase().includes(this.indianMarketSearchQuery) ||
        item.tier.toLowerCase().includes(this.indianMarketSearchQuery) ||
        item.exchange.toLowerCase().includes(this.indianMarketSearchQuery));
      return matchCat && matchSearch;
    });

    if (countEl) countEl.textContent = filtered.length;

    if (filtered.length === 0) {
      gridContainer.innerHTML = `
        <div class="col-span-full py-16 text-center text-slate-400 space-y-3">
          <div class="text-4xl">🔍</div>
          <div class="text-base font-semibold text-white">No Indian market indices found</div>
          <div class="text-xs text-slate-500">Try clearing your search query or picking another category pill.</div>
          <button onclick="window.app.setIndianMarketCategory('all'); document.getElementById('indianMarketSearchInput').value=''; window.app.handleIndianMarketSearch('')" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 transition cursor-pointer">
            Reset Filters
          </button>
        </div>
      `;
      tableBody.innerHTML = `
        <tr>
          <td colspan="6" class="py-12 text-center text-slate-400">No indices matching your filter.</td>
        </tr>
      `;
      return;
    }

    // 1. Render Cards Grid
    gridContainer.innerHTML = filtered.map((item, idx) => {
      return `
        <div class="glass-panel p-5 rounded-3xl border border-slate-800/90 hover:border-emerald-500/50 hover:shadow-xl hover:shadow-emerald-500/10 transition flex flex-col justify-between group">
          <div class="space-y-3.5">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-2xl group-hover:scale-110 transition">
                  ${item.icon}
                </div>
                <div>
                  <h3 class="text-base font-bold text-white group-hover:text-emerald-300 transition">
                    ${item.name}
                  </h3>
                  <div class="flex items-center gap-1.5 mt-0.5">
                    <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                      ${item.exchange}
                    </span>
                    <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                      ${item.tier}
                    </span>
                  </div>
                </div>
              </div>
              <button onclick="window.app.copySingleIndexLink('${item.quoteUrl}', '${item.name}')" title="Copy Google Finance Link" class="p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer text-xs">
                📋
              </button>
            </div>

            <!-- Universe & Coverage Metric -->
            <div class="p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 space-y-1">
              <div class="flex items-center justify-between text-[11px]">
                <span class="text-slate-400 font-medium">Constituents:</span>
                <span class="font-bold text-emerald-300">${item.constituents}</span>
              </div>
              <div class="flex items-center justify-between text-[11px]">
                <span class="text-slate-400 font-medium">Market Coverage:</span>
                <span class="font-semibold text-slate-200 text-right truncate max-w-[170px]" title="${item.coverage}">${item.coverage}</span>
              </div>
            </div>

            <p class="text-xs text-slate-300 leading-relaxed min-h-[44px]">
              ${item.desc}
            </p>

            <div class="text-[11px] text-slate-400 bg-slate-900/50 p-2 rounded-xl border border-slate-800/60">
              <span class="font-bold text-slate-300">Key Stocks:</span> ${item.keyHoldings}
            </div>
          </div>

          <!-- Bottom Actions -->
          <div class="pt-4 mt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
            <a href="${item.officialUrl}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-slate-400 hover:text-sky-400 font-semibold transition cursor-pointer" title="Exchange factsheet & methodology">
              Factsheet ↗
            </a>
            <a href="${item.quoteUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md shadow-emerald-600/30 transition cursor-pointer">
              <span>Live Chart</span>
              <span>↗</span>
            </a>
          </div>
        </div>
      `;
    }).join('');

    // 2. Render Excel Table
    tableBody.innerHTML = filtered.map((item, idx) => {
      const isEven = (idx % 2 === 0);
      return `
        <tr class="${isEven ? 'bg-slate-900/40' : 'bg-slate-900/80'} hover:bg-emerald-950/30 transition">
          <td class="py-3 px-4 text-center font-mono text-slate-500 font-bold">${idx + 1}</td>
          <td class="py-3 px-4">
            <div class="flex items-center gap-2 font-bold text-white">
              <span>${item.icon}</span>
              <div>
                <div>${item.name}</div>
                <span class="text-[10px] text-emerald-400 font-normal font-mono">${item.exchange}</span>
              </div>
            </div>
          </td>
          <td class="py-3 px-4">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
              ${item.tier}
            </span>
          </td>
          <td class="py-3 px-4">
            <div class="font-semibold text-white text-xs">${item.constituents}</div>
            <div class="text-[11px] text-slate-400">${item.coverage}</div>
          </td>
          <td class="py-3 px-4 text-slate-300 leading-relaxed">
            <div class="mb-1">${item.desc}</div>
            <div class="text-[11px] text-slate-400 font-mono"><strong class="text-slate-300">Constituents:</strong> ${item.keyHoldings}</div>
          </td>
          <td class="py-3 px-4 text-right whitespace-nowrap">
            <div class="flex items-center justify-end gap-2">
              <button onclick="window.app.copySingleIndexLink('${item.quoteUrl}', '${item.name}')" title="Copy Chart Link" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer text-xs">
                📋
              </button>
              <a href="${item.officialUrl}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition cursor-pointer" title="Exchange factsheet">
                Factsheet ↗
              </a>
              <a href="${item.quoteUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer">
                <span>Chart ↗</span>
              </a>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  copySingleIndexLink(url, name) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        this.showToast(`Copied live chart link for ${name}!`);
      }).catch(() => {
        prompt(`Copy chart link for ${name}:`, url);
      });
    } else {
      prompt(`Copy chart link for ${name}:`, url);
    }
  }

  copyAllIndianMarketIndices() {
    const text = INDIAN_MARKET_DATA.map(i => `${i.name}\t${i.exchange}\t${i.tier}\t${i.constituents}\t${i.coverage}\t${i.keyHoldings}\t${i.quoteUrl}`).join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast(`Copied all 16 Indian market indices & live chart links to clipboard!`);
      }).catch(() => {
        this.downloadIndianMarketCsv();
      });
    } else {
      this.downloadIndianMarketCsv();
    }
  }

  downloadIndianMarketCsv() {
    window.location.href = '/indian_market_indices.csv';
    this.showToast("Downloading indian_market_indices.csv!");
  }
}

// Instantiate and expose globally
window.addEventListener('DOMContentLoaded', () => {
  window.app = new PulseRemindApp();
  window.app.init();
});
