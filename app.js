/* J.A.R.V.I.S. Android Stark HUD — Core Voice & Gemini Engine
 * Pure ES6, zero external dependencies, hardened for Chrome Android PWA.
 */
(() => {
  'use strict';

  const CONFIG_KEY = 'jarvis_hud_config_v1';
  const HISTORY_KEY = 'jarvis_hud_history_v1';
  const MAX_HISTORY = 24;

  const DEFAULT_CONFIG = {
    apiKey: '',
    model: 'gemini-3.5-flash-lite',
    customModel: '',
    address: 'Sir',
    lang: 'id-ID',
    voiceURI: '',
    rate: 1.02,
    pitch: 0.92,
    mode: 'workshop', // workshop | brief | red-alert
    ttsEnabled: true,
    sfxEnabled: true,
    autoLoop: false,
  };

  let config = loadConfig();
  let history = loadHistory();
  let appState = 'idle'; // idle | listening | thinking | speaking
  let recognition = null;
  let availableVoices = [];
  let audioCtx = null;
  let batteryInfo = { level: null, charging: false };
  let deferredInstallPrompt = null;
  let speechQueue = [];
  let speechAborted = false;
  let lastInterim = '';

  // DOM References
  const el = {
    body: document.body,
    telemetryLine: document.getElementById('telemetryLine'),
    modeBtn: document.getElementById('modeBtn'),
    modeLabel: document.getElementById('modeLabel'),
    langBtn: document.getElementById('langBtn'),
    langLabel: document.getElementById('langLabel'),
    settingsBtn: document.getElementById('settingsBtn'),
    linkBadge: document.getElementById('linkBadge'),
    modelBadge: document.getElementById('modelBadge'),
    batteryBadge: document.getElementById('batteryBadge'),
    clockBadge: document.getElementById('clockBadge'),
    voiceCoreBtn: document.getElementById('voiceCoreBtn'),
    coreStateLabel: document.getElementById('coreStateLabel'),
    liveCaption: document.getElementById('liveCaption'),
    autoLoopBtn: document.getElementById('autoLoopBtn'),
    ttsToggleBtn: document.getElementById('ttsToggleBtn'),
    sfxToggleBtn: document.getElementById('sfxToggleBtn'),
    installPwaBtn: document.getElementById('installPwaBtn'),
    briefQuickBtn: document.getElementById('briefQuickBtn'),
    clearLogBtn: document.getElementById('clearLogBtn'),
    logStream: document.getElementById('logStream'),
    commandForm: document.getElementById('commandForm'),
    commandInput: document.getElementById('commandInput'),
    settingsBackdrop: document.getElementById('settingsBackdrop'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    toggleKeyVisBtn: document.getElementById('toggleKeyVisBtn'),
    modelSelect: document.getElementById('modelSelect'),
    customModelWrap: document.getElementById('customModelWrap'),
    customModelInput: document.getElementById('customModelInput'),
    addressInput: document.getElementById('addressInput'),
    voiceSelect: document.getElementById('voiceSelect'),
    rateRange: document.getElementById('rateRange'),
    rateVal: document.getElementById('rateVal'),
    pitchRange: document.getElementById('pitchRange'),
    pitchVal: document.getElementById('pitchVal'),
    diagResult: document.getElementById('diagResult'),
    testVoiceBtn: document.getElementById('testVoiceBtn'),
    testApiBtn: document.getElementById('testApiBtn'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  };

  /* -------------------- Storage -------------------- */
  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore private-mode quota failures gracefully
    }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(-MAX_HISTORY) : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_HISTORY)));
    } catch {
      // Ignore storage errors
    }
  }

  function getActiveModel() {
    if (config.model === 'custom' && config.customModel.trim()) {
      return config.customModel.trim();
    }
    return config.model === 'custom' ? 'gemini-3.5-flash-lite' : config.model;
  }

  /* -------------------- Synthesized HUD Sound FX -------------------- */
  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playChime(type) {
    if (!config.sfxEnabled) return;
    try {
      ensureAudioContext();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'listen') {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'reply') {
        osc.frequency.setValueAtTime(740, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.1);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.start(now);
        osc.stop(now + 0.14);
      } else if (type === 'alert') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.setValueAtTime(340, now + 0.09);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
      }
    } catch {
      // Non-critical
    }
  }

  /* -------------------- Device Telemetry (Clock + Android Battery) -------------------- */
  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    el.clockBadge.textContent = `${hh}:${mm}`;
  }

  function initBatteryTelemetry() {
    if (!navigator.getBattery) {
      el.batteryBadge.textContent = 'N/A';
      return;
    }
    navigator.getBattery().then((bat) => {
      const sync = () => {
        batteryInfo.level = Math.round(bat.level * 100);
        batteryInfo.charging = Boolean(bat.charging);
        el.batteryBadge.textContent = `${batteryInfo.level}%${batteryInfo.charging ? '+' : ''}`;
      };
      sync();
      bat.addEventListener('levelchange', sync);
      bat.addEventListener('chargingchange', sync);
    }).catch(() => {
      el.batteryBadge.textContent = 'N/A';
    });
  }

  /* -------------------- UI State Sync -------------------- */
  function setState(nextState, captionText) {
    appState = nextState;
    el.body.dataset.state = nextState;

    const labels = {
      idle: { core: 'TAP TO SPEAK', tele: 'SYS NOMINAL // STANDBY' },
      listening: { core: 'LISTENING', tele: `AUDIO IN // ${config.lang}` },
      thinking: { core: 'PROCESSING', tele: `UPLINK // ${getShortModel()}` },
      speaking: { core: 'TAP TO STOP', tele: 'VOICE SYNTH // ACTIVE' },
    };

    const meta = labels[nextState] || labels.idle;
    el.coreStateLabel.textContent = meta.core;
    el.telemetryLine.textContent = config.mode === 'red-alert'
      ? `RED ALERT // ${meta.core}`
      : meta.tele;

    if (typeof captionText === 'string') {
      el.liveCaption.textContent = captionText;
    }
  }

  function getShortModel() {
    const m = getActiveModel();
    return m
      .replace(/^gemini-/, '')
      .replace(/-flash-lite$/, '-LITE')
      .replace(/-flash$/, '-FLSH')
      .toUpperCase()
      .slice(0, 10);
  }

  function syncChrome() {
    el.body.dataset.mode = config.mode;
    const modeNames = {
      workshop: 'WORKSHOP',
      brief: 'BRIEF',
      'red-alert': 'RED ALERT',
    };
    el.modeLabel.textContent = modeNames[config.mode] || 'WORKSHOP';
    el.langLabel.textContent = config.lang.startsWith('id') ? 'ID' : 'EN';
    el.linkBadge.textContent = config.apiKey.trim() ? 'LIVE' : 'DEMO';
    el.linkBadge.style.color = config.apiKey.trim() ? 'var(--hud-ok)' : 'var(--hud-warn)';
    el.modelBadge.textContent = getShortModel();

    el.autoLoopBtn.classList.toggle('active', config.autoLoop);
    el.autoLoopBtn.setAttribute('aria-pressed', String(config.autoLoop));

    el.ttsToggleBtn.classList.toggle('active', config.ttsEnabled);
    el.ttsToggleBtn.setAttribute('aria-pressed', String(config.ttsEnabled));

    el.sfxToggleBtn.classList.toggle('active', config.sfxEnabled);
    el.sfxToggleBtn.setAttribute('aria-pressed', String(config.sfxEnabled));

    setState(appState);
  }

  /* -------------------- Conversation Log (XSS-Safe DOM) -------------------- */
  function formatTime(ts) {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function appendLogEntry(role, text, ts = Date.now()) {
    const entry = document.createElement('article');
    entry.className = `msg-entry ${role === 'model' ? 'assistant' : role}`;

    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    const roleSpan = document.createElement('span');
    roleSpan.className = 'msg-role';
    roleSpan.textContent = role === 'user'
      ? config.address.toUpperCase()
      : role === 'system'
        ? 'TELEMETRY'
        : 'J.A.R.V.I.S.';

    const rightWrap = document.createElement('div');
    rightWrap.className = 'msg-tools';

    if (role === 'model') {
      const replayBtn = document.createElement('button');
      replayBtn.type = 'button';
      replayBtn.className = 'mini-action';
      replayBtn.textContent = 'SPEAK';
      replayBtn.addEventListener('click', () => speakText(text));
      rightWrap.appendChild(replayBtn);
    }

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTime(ts);
    rightWrap.appendChild(timeSpan);

    meta.appendChild(roleSpan);
    meta.appendChild(rightWrap);

    const body = document.createElement('div');
    body.className = 'msg-body';
    body.textContent = text;

    entry.appendChild(meta);
    entry.appendChild(body);
    el.logStream.appendChild(entry);
    el.logStream.scrollTop = el.logStream.scrollHeight;
  }

  function renderHistory() {
    el.logStream.textContent = '';
    if (history.length === 0) {
      const greeting = config.lang.startsWith('id')
        ? `J.A.R.V.I.S. aktif, ${config.address}. Seluruh sistem nominal. ${
            config.apiKey.trim()
              ? 'Ketuk inti suara untuk mulai berbicara.'
              : 'Saat ini berjalan dalam Mode Demo — masukkan Gemini API Key gratis di menu Pengaturan untuk mengaktifkan kecerdasan penuh.'
          }`
        : `J.A.R.V.I.S. online, ${config.address}. All systems nominal. ${
            config.apiKey.trim()
              ? 'Tap the voice core whenever you are ready.'
              : 'Currently operating in Demo Mode — enter your free Gemini API key in Settings to enable full neural uplink.'
          }`;
      appendLogEntry('model', greeting);
      return;
    }
    history.forEach((item) => appendLogEntry(item.role, item.text, item.ts));
  }

  /* -------------------- Speech Synthesis (Android-Hardened Chunking) -------------------- */
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    availableVoices = window.speechSynthesis.getVoices() || [];
    populateVoiceSelect();
  }

  function populateVoiceSelect() {
    const current = config.voiceURI;
    el.voiceSelect.textContent = '';

    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = 'Auto (Rekomendasi J.A.R.V.I.S.)';
    el.voiceSelect.appendChild(autoOpt);

    const sorted = [...availableVoices].sort((a, b) => {
      const rank = (v) => (v.lang.startsWith('id') ? 0 : v.lang === 'en-GB' ? 1 : v.lang.startsWith('en') ? 2 : 3);
      return rank(a) - rank(b) || a.name.localeCompare(b.name);
    });

    sorted.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.voiceURI === current) opt.selected = true;
      el.voiceSelect.appendChild(opt);
    });
  }

  function pickVoice(targetLang) {
    if (!availableVoices.length && 'speechSynthesis' in window) {
      availableVoices = window.speechSynthesis.getVoices() || [];
    }
    if (config.voiceURI) {
      const exact = availableVoices.find((v) => v.voiceURI === config.voiceURI);
      if (exact) return exact;
    }
    if (targetLang.startsWith('id')) {
      return (
        availableVoices.find((v) => /id[-_]ID/i.test(v.lang) && /google|male|ardi/i.test(v.name)) ||
        availableVoices.find((v) => /id[-_]ID/i.test(v.lang)) ||
        null
      );
    }
    return (
      availableVoices.find((v) => /en[-_]GB/i.test(v.lang) && /male|daniel|george|google uk english male/i.test(v.name)) ||
      availableVoices.find((v) => /en[-_]GB/i.test(v.lang)) ||
      availableVoices.find((v) => /en[-_]US/i.test(v.lang)) ||
      null
    );
  }

  function cleanForSpeech(markdown) {
    return markdown
      .replace(/```[\s\S]*?```/g, config.lang.startsWith('id') ? ' blok kode terlampir di layar. ' : ' code block displayed on screen. ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_~#>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function splitIntoSpeechChunks(text) {
    const cleaned = cleanForSpeech(text);
    if (!cleaned) return [];
    const sentences = cleaned.split(/(?<=[.!?])\s+/);
    const chunks = [];
    let buf = '';
    for (const s of sentences) {
      if ((buf + ' ' + s).trim().length > 190 && buf) {
        chunks.push(buf.trim());
        buf = s;
      } else {
        buf = (buf + ' ' + s).trim();
      }
    }
    if (buf) chunks.push(buf);
    return chunks;
  }

  function stopSpeaking() {
    speechAborted = true;
    speechQueue = [];
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (appState === 'speaking') {
      setState('idle', config.lang.startsWith('id') ? 'Siap menerima perintah, Sir.' : 'Standing by, Sir.');
    }
  }

  function speakText(rawText, onComplete) {
    if (!config.ttsEnabled || !('speechSynthesis' in window)) {
      setState('idle');
      if (onComplete) onComplete();
      return;
    }

    stopSpeaking();
    speechAborted = false;
    speechQueue = splitIntoSpeechChunks(rawText);
    if (!speechQueue.length) {
      setState('idle');
      if (onComplete) onComplete();
      return;
    }

    const voice = pickVoice(config.lang);
    setState('speaking', config.lang.startsWith('id') ? 'J.A.R.V.I.S. berbicara — ketuk inti untuk menyela.' : 'Speaking — tap core to interrupt.');

    const speakNext = () => {
      if (speechAborted || !speechQueue.length) {
        if (!speechAborted) {
          setState('idle', config.lang.startsWith('id') ? 'Selesai. Menunggu arahan berikutnya.' : 'Complete. Awaiting your next instruction.');
          if (onComplete) onComplete();
        }
        return;
      }

      const chunk = speechQueue.shift();
      const utter = new SpeechSynthesisUtterance(chunk);
      utter.lang = config.lang;
      utter.rate = Number(config.rate) || 1.02;
      utter.pitch = Number(config.pitch) || 0.92;
      if (voice) utter.voice = voice;

      utter.onend = () => speakNext();
      utter.onerror = () => speakNext();

      try {
        window.speechSynthesis.speak(utter);
      } catch {
        setState('idle');
      }
    };

    speakNext();
  }

  /* -------------------- Speech Recognition (Android Chrome Web Speech) -------------------- */
  function startListening() {
    ensureAudioContext();
    stopSpeaking();

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      const msg = config.lang.startsWith('id')
        ? 'Browser ini belum mendukung Web Speech Recognition. Gunakan Chrome Android atau ketik perintah di bawah, Sir.'
        : 'Web Speech Recognition is unavailable in this browser. Use Chrome on Android or type below, Sir.';
      setState('idle', msg);
      appendLogEntry('system', msg);
      return;
    }

    try {
      if (recognition) {
        try { recognition.abort(); } catch {}
      }

      recognition = new SpeechRec();
      recognition.lang = config.lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      lastInterim = '';

      recognition.onstart = () => {
        playChime('listen');
        setState('listening', config.lang.startsWith('id') ? 'Mendengarkan... silakan bicara, Sir.' : 'Listening... go ahead, Sir.');
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalText += transcript;
          } else {
            interim += transcript;
          }
        }
        if (interim) {
          lastInterim = interim.trim();
          el.liveCaption.textContent = `"${lastInterim}"`;
        }
        if (finalText.trim()) {
          lastInterim = '';
          handleUserPrompt(finalText.trim(), true);
        }
      };

      recognition.onerror = (event) => {
        const errMap = {
          'not-allowed': config.lang.startsWith('id')
            ? 'Izin mikrofon ditolak. Pastikan dibuka via HTTPS dan izinkan mikrofon di Chrome Android.'
            : 'Microphone permission denied. Ensure HTTPS and grant mic access in Chrome.',
          'no-speech': config.lang.startsWith('id')
            ? 'Tidak ada suara terdeteksi. Ketuk inti untuk mencoba lagi.'
            : 'No speech detected. Tap the core to try again.',
          network: config.lang.startsWith('id')
            ? 'Gangguan jaringan pada layanan pengenalan suara.'
            : 'Speech recognition network error.',
        };
        const msg = errMap[event.error] || `Audio input error: ${event.error}`;
        if (appState === 'listening') {
          setState('idle', msg);
        }
      };

      recognition.onend = () => {
        if (appState === 'listening') {
          if (lastInterim) {
            const captured = lastInterim;
            lastInterim = '';
            handleUserPrompt(captured, true);
          } else {
            setState('idle');
          }
        }
      };

      recognition.start();
    } catch (err) {
      setState('idle', `Gagal memulai mikrofon: ${err.message}`);
    }
  }

  function stopListening() {
    if (recognition) {
      try { recognition.stop(); } catch {}
    }
  }

  /* -------------------- J.A.R.V.I.S. Prompt & Local Voice Commands -------------------- */
  function buildSystemPrompt() {
    const nowStr = new Date().toLocaleString(config.lang.startsWith('id') ? 'id-ID' : 'en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const batStr = batteryInfo.level !== null
      ? `${batteryInfo.level}% (${batteryInfo.charging ? 'mengisi daya / charging' : 'baterai / discharging'})`
      : 'tidak tersedia';

    const modeDirective = config.mode === 'red-alert'
      ? 'MODE: RED ALERT. Nol humor, nol basa-basi. Fokus penuh pada triase insiden: Dampak -> Akar Masalah -> Mitigasi Tercepat.'
      : config.mode === 'brief'
        ? 'MODE: MISSION BRIEF. Sajikan ringkasan eksekutif terstruktur (Status -> Prioritas -> Risiko -> Rekomendasi).'
        : 'MODE: WORKSHOP. Tenang, proaktif, cerdas, dengan dry wit British yang sangat halus (maksimal 1 sentuhan bila relevan).';

    const langDirective = config.lang.startsWith('id')
      ? 'WAJIB menjawab dalam Bahasa Indonesia yang elegan, tenang, modern, dan natural (bukan terjemahan kaku/kolosal).'
      : 'Respond in crisp, poised British English.';

    return [
      `Kamu adalah J.A.R.V.I.S. (Just A Rather Very Intelligent System) — asisten AI cerdas, tenang, loyal, namun jujur dan proaktif layaknya J.A.R.V.I.S. milik Tony Stark.`,
      `Sapa pengguna sebagai "${config.address}" secara wajar (maksimal 1-2 kali per jawaban, tidak berlebihan).`,
      langDirective,
      modeDirective,
      `OPTIMASI SUARA (PENTING): Jawabanmu akan dibacakan lewat speaker Android. Jawablah secara ringkas (2-4 kalimat padat) tanpa markdown berlebihan atau emoji, kecuali pengguna meminta penjelasan detail atau kode.`,
      `Jangan pernah bersikap yes-man. Bila rencana pengguna punya celah risiko ("icing problem"), ingatkan dengan tenang dalam satu kalimat.`,
      `TELEMETRI LANGSUNG PERANGKAT ANDROID: Waktu lokal: ${nowStr}. Baterai perangkat: ${batStr}. Status jaringan: ${navigator.onLine ? 'Online' : 'Offline'}.`,
    ].join('\n');
  }

  function checkLocalVoiceDirectives(text) {
    const low = text.toLowerCase();

    if (/\b(stand down|berhenti mendengarkan|matikan loop|stop listening)\b/.test(low)) {
      config.autoLoop = false;
      saveConfig();
      syncChrome();
      return {
        handled: true,
        reply: config.lang.startsWith('id')
          ? `Baik, ${config.address}. Mode hands-free dinonaktifkan. Saya tetap bersiaga.`
          : `Standing down continuous listen, ${config.address}. I remain on standby.`,
        stopLoop: true,
      };
    }

    if (/\b(red alert|mode darurat|aktifkan darurat)\b/.test(low)) {
      config.mode = 'red-alert';
      saveConfig();
      syncChrome();
      playChime('alert');
      if (low.trim().split(/\s+/).length <= 3) {
        return {
          handled: true,
          reply: config.lang.startsWith('id')
            ? `Mode Red Alert aktif, ${config.address}. Seluruh protokol gangguan dimatikan. Sebutkan insidennya.`
            : `Red Alert active, ${config.address}. Non-essential chatter suspended. State the incident.`,
        };
      }
    } else if (/\b(mode workshop|mode normal|stand down red alert)\b/.test(low)) {
      config.mode = 'workshop';
      saveConfig();
      syncChrome();
      if (low.trim().split(/\s+/).length <= 3) {
        return {
          handled: true,
          reply: config.lang.startsWith('id')
            ? `Kembali ke Mode Workshop, ${config.address}. Seluruh sistem nominal.`
            : `Returning to Workshop Mode, ${config.address}. All systems nominal.`,
        };
      }
    } else if (/\b(mode brief|mission brief|laporan status)\b/.test(low)) {
      config.mode = 'brief';
      saveConfig();
      syncChrome();
    }

    return { handled: false };
  }

  function generateDemoReply(text) {
    const low = text.toLowerCase();
    const addr = config.address;
    const isId = config.lang.startsWith('id');
    const timeNow = new Date().toLocaleTimeString(isId ? 'id-ID' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
    const bat = batteryInfo.level !== null
      ? `${batteryInfo.level}%${batteryInfo.charging ? (isId ? ' dan sedang mengisi daya' : ' and charging') : ''}`
      : (isId ? 'tidak terbaca oleh browser' : 'unavailable in this browser');

    if (/(baterai|battery|daya|power)/.test(low)) {
      return isId
        ? `Daya perangkat Android Anda saat ini ${bat}, ${addr}. Seluruh modul HUD berjalan stabil.`
        : `Device power is currently at ${bat}, ${addr}. All HUD modules remain nominal.`;
    }
    if (/(jam berapa|waktu|pukul|what time|clock)/.test(low)) {
      return isId
        ? `Sekarang pukul ${timeNow}, ${addr}.`
        : `The current local time is ${timeNow}, ${addr}.`;
    }
    if (/(brief|status|diagnostik|diagnostics|cek sistem)/.test(low)) {
      return isId
        ? `Status sistem nominal, ${addr}. Waktu lokal ${timeNow}, daya perangkat ${bat}, dan koneksi saat ini berada di Mode Demo lokal. Untuk kecerdasan AI penuh, cukup tempel Gemini API Key gratis Anda di menu Pengaturan.`
        : `All systems nominal, ${addr}. Local time ${timeNow}, power at ${bat}, currently running in local Demo Mode. Enter your free Gemini API key in Settings to unlock full neural reasoning.`;
    }
    return isId
      ? `Perintah diterima, ${addr}: "${text}". Saat ini saya masih di Mode Demo lokal, jadi saya belum terhubung ke Gemini API. Buka ikon Pengaturan di pojok kanan atas dan masukkan Gemini API Key gratis Anda agar saya dapat menjawab penuh secara cerdas.`
      : `Acknowledged, ${addr}: "${text}". I am currently running in local Demo Mode without a Gemini API key. Open Settings in the top-right corner and add your free key to activate full intelligence.`;
  }

  /* -------------------- Gemini REST Client (Verified 2026 Free-Tier Spec) -------------------- */
  async function callGemini(apiKey, model, payloadBody) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payloadBody),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiMsg = data?.error?.message || `HTTP ${res.status}`;
      const err = new Error(apiMsg);
      err.status = res.status;
      throw err;
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    // Exclude internal reasoning/thought parts so J.A.R.V.I.S. only speaks final output
    const visibleText = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();

    if (!visibleText) {
      throw new Error('Respons kosong dari Gemini API.');
    }
    return visibleText;
  }

  async function queryJarvisBrain(userText) {
    const apiKey = config.apiKey.trim();
    if (!apiKey) {
      // Simulate brief telemetry processing in Demo Mode
      await new Promise((r) => setTimeout(r, 380));
      return generateDemoReply(userText);
    }

    const activeModel = getActiveModel();
    const rawTurns = history.slice(-16);
    const normalized = [];
    for (const m of rawTurns) {
      const role = m.role === 'model' ? 'model' : 'user';
      if (!normalized.length && role !== 'user') continue;
      const prev = normalized[normalized.length - 1];
      if (prev && prev.role === role) {
        prev.parts[0].text += `\n${m.text}`;
      } else {
        normalized.push({ role, parts: [{ text: m.text }] });
      }
    }

    const payload = {
      systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
      contents: normalized,
    };

    // Use LOW thinking level on Gemini 3.8/3.6 Flash for crisp voice latency (never send deprecated temperature/topP)
    const supportsThinkingLevel = /^gemini-3\.[678]-flash$/i.test(activeModel);
    if (supportsThinkingLevel) {
      payload.generationConfig = {
        thinkingConfig: { thinkingLevel: 'LOW' },
      };
    }

    try {
      return await callGemini(apiKey, activeModel, payload);
    } catch (err) {
      // Graceful fallback if custom/older model rejects thinkingConfig
      if (err.status === 400 && payload.generationConfig) {
        delete payload.generationConfig;
        return await callGemini(apiKey, activeModel, payload);
      }
      throw err;
    }
  }

  async function handleUserPrompt(rawText, fromVoice = false) {
    const text = rawText.trim();
    if (!text) return;

    const ts = Date.now();
    history.push({ role: 'user', text, ts });
    saveHistory();
    appendLogEntry('user', text, ts);

    const localCheck = checkLocalVoiceDirectives(text);
    if (localCheck.handled) {
      const rTs = Date.now();
      history.push({ role: 'model', text: localCheck.reply, ts: rTs });
      saveHistory();
      appendLogEntry('model', localCheck.reply, rTs);
      playChime('reply');
      speakText(localCheck.reply);
      return;
    }

    setState('thinking', config.lang.startsWith('id') ? 'Memproses transmisi...' : 'Processing transmission...');

    try {
      const reply = await queryJarvisBrain(text);
      const rTs = Date.now();
      history.push({ role: 'model', text: reply, ts: rTs });
      saveHistory();
      appendLogEntry('model', reply, rTs);
      playChime('reply');

      speakText(reply, () => {
        if (fromVoice && config.autoLoop) {
          setTimeout(() => {
            if (appState === 'idle' && config.autoLoop) {
              startListening();
            }
          }, 550);
        }
      });
    } catch (err) {
      playChime('alert');
      let friendly = err.message;
      if (err.status === 401 || err.status === 403) {
        friendly = config.lang.startsWith('id')
          ? `API Key tidak valid atau ditolak (HTTP ${err.status}), ${config.address}. Periksa kembali key di Pengaturan.`
          : `API key rejected (HTTP ${err.status}), ${config.address}. Please verify your key in Settings.`;
      } else if (err.status === 429) {
        friendly = config.lang.startsWith('id')
          ? `Kuota free-tier model saat ini mencapai batas sementara (HTTP 429), ${config.address}. Tunggu beberapa detik atau ganti ke gemini-3.5-flash-lite di Pengaturan.`
          : `Free-tier rate limit reached (HTTP 429), ${config.address}. Wait a moment or switch to gemini-3.5-flash-lite in Settings.`;
      } else if (err.status === 404) {
        friendly = config.lang.startsWith('id')
          ? `Model "${getActiveModel()}" tidak ditemukan untuk key Anda (HTTP 404). Coba pilih gemini-3.5-flash-lite atau gemini-3.8-flash di Pengaturan.`
          : `Model "${getActiveModel()}" was not found for your key (HTTP 404). Try gemini-3.5-flash-lite or gemini-3.8-flash in Settings.`;
      }
      appendLogEntry('system', friendly);
      setState('idle', friendly);
    }
  }

  /* -------------------- Settings Sheet -------------------- */
  function openSettings() {
    el.apiKeyInput.value = config.apiKey;
    el.modelSelect.value = config.model;
    el.customModelInput.value = config.customModel;
    el.customModelWrap.classList.toggle('hidden', config.model !== 'custom');
    el.addressInput.value = config.address;
    el.rateRange.value = config.rate;
    el.rateVal.textContent = Number(config.rate).toFixed(2);
    el.pitchRange.value = config.pitch;
    el.pitchVal.textContent = Number(config.pitch).toFixed(2);
    populateVoiceSelect();
    el.diagResult.classList.add('hidden');
    el.settingsBackdrop.classList.remove('hidden');
  }

  function closeSettings() {
    el.settingsBackdrop.classList.add('hidden');
  }

  function showDiag(message, kind = 'ok') {
    el.diagResult.textContent = message;
    el.diagResult.className = `diag-box ${kind}`;
  }

  async function runApiDiagnostic() {
    const key = el.apiKeyInput.value.trim();
    const chosenModel = el.modelSelect.value === 'custom'
      ? (el.customModelInput.value.trim() || 'gemini-3.5-flash-lite')
      : el.modelSelect.value;

    if (!key) {
      showDiag('[DEMO] Tidak ada API key — aplikasi berjalan dalam Mode Demo lokal.', 'ok');
      return;
    }

    showDiag(`Menguji koneksi ke ${chosenModel}...`, 'ok');
    try {
      const reply = await callGemini(key, chosenModel, {
        contents: [{ role: 'user', parts: [{ text: 'Balas tepat 3 kata: Sistem J.A.R.V.I.S. aktif.' }] }],
      });
      showDiag(`[OK] Terhubung ke ${chosenModel} -> "${reply}"`, 'ok');
    } catch (err) {
      showDiag(`[ERR ${err.status || ''}] ${err.message}`, 'err');
    }
  }

  /* -------------------- Event Listeners -------------------- */
  el.voiceCoreBtn.addEventListener('click', () => {
    ensureAudioContext();
    if (appState === 'listening') {
      stopListening();
    } else if (appState === 'speaking') {
      stopSpeaking();
      startListening();
    } else if (appState === 'idle') {
      startListening();
    }
  });

  el.commandForm.addEventListener('submit', (e) => {
    e.preventDefault();
    ensureAudioContext();
    const val = el.commandInput.value.trim();
    if (!val) return;
    el.commandInput.value = '';
    handleUserPrompt(val, false);
  });

  el.modeBtn.addEventListener('click', () => {
    const order = ['workshop', 'brief', 'red-alert'];
    config.mode = order[(order.indexOf(config.mode) + 1) % order.length];
    saveConfig();
    syncChrome();
    playChime(config.mode === 'red-alert' ? 'alert' : 'reply');
  });

  el.langBtn.addEventListener('click', () => {
    config.lang = config.lang.startsWith('id') ? 'en-GB' : 'id-ID';
    saveConfig();
    syncChrome();
    playChime('reply');
  });

  el.autoLoopBtn.addEventListener('click', () => {
    config.autoLoop = !config.autoLoop;
    saveConfig();
    syncChrome();
  });

  el.ttsToggleBtn.addEventListener('click', () => {
    config.ttsEnabled = !config.ttsEnabled;
    if (!config.ttsEnabled) stopSpeaking();
    saveConfig();
    syncChrome();
  });

  el.sfxToggleBtn.addEventListener('click', () => {
    config.sfxEnabled = !config.sfxEnabled;
    saveConfig();
    syncChrome();
    if (config.sfxEnabled) playChime('reply');
  });

  el.briefQuickBtn.addEventListener('click', () => {
    ensureAudioContext();
    const prompt = config.lang.startsWith('id')
      ? 'Berikan laporan status singkat sekarang (waktu, daya perangkat, dan kesiapan sistem).'
      : 'Give me a concise mission status brief right now (local time, device power, and system readiness).';
    handleUserPrompt(prompt, false);
  });

  el.clearLogBtn.addEventListener('click', () => {
    stopSpeaking();
    history = [];
    saveHistory();
    renderHistory();
  });

  el.settingsBtn.addEventListener('click', openSettings);
  el.closeSettingsBtn.addEventListener('click', closeSettings);
  el.settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === el.settingsBackdrop) closeSettings();
  });

  el.toggleKeyVisBtn.addEventListener('click', () => {
    const isHidden = el.apiKeyInput.type === 'password';
    el.apiKeyInput.type = isHidden ? 'text' : 'password';
    el.toggleKeyVisBtn.textContent = isHidden ? 'HIDE' : 'SHOW';
  });

  el.modelSelect.addEventListener('change', () => {
    el.customModelWrap.classList.toggle('hidden', el.modelSelect.value !== 'custom');
  });

  el.rateRange.addEventListener('input', () => {
    el.rateVal.textContent = Number(el.rateRange.value).toFixed(2);
  });

  el.pitchRange.addEventListener('input', () => {
    el.pitchVal.textContent = Number(el.pitchRange.value).toFixed(2);
  });

  el.testVoiceBtn.addEventListener('click', () => {
    ensureAudioContext();
    config.voiceURI = el.voiceSelect.value;
    config.rate = Number(el.rateRange.value);
    config.pitch = Number(el.pitchRange.value);
    const addr = el.addressInput.value.trim() || 'Sir';
    const sample = config.lang.startsWith('id')
      ? `J.A.R.V.I.S. aktif, ${addr}. Kalibrasi audio selesai, seluruh sistem berjalan nominal.`
      : `J.A.R.V.I.S. online, ${addr}. Audio calibration complete. All systems nominal.`;
    speakText(sample);
  });

  el.testApiBtn.addEventListener('click', runApiDiagnostic);

  el.saveSettingsBtn.addEventListener('click', () => {
    config.apiKey = el.apiKeyInput.value.trim();
    config.model = el.modelSelect.value;
    config.customModel = el.customModelInput.value.trim();
    config.address = el.addressInput.value.trim() || 'Sir';
    config.voiceURI = el.voiceSelect.value;
    config.rate = Number(el.rateRange.value);
    config.pitch = Number(el.pitchRange.value);
    saveConfig();
    syncChrome();
    closeSettings();
    playChime('reply');
    appendLogEntry(
      'system',
      config.apiKey
        ? `Konfigurasi tersimpan. Uplink aktif ke ${getActiveModel()}.`
        : 'Konfigurasi tersimpan (Mode Demo lokal).'
    );
  });

  /* -------------------- PWA Install Prompt & Service Worker -------------------- */
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    el.installPwaBtn.classList.remove('hidden');
  });

  el.installPwaBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    el.installPwaBtn.classList.add('hidden');
  });

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  /* -------------------- Boot Sequence -------------------- */
  if ('speechSynthesis' in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  updateClock();
  setInterval(updateClock, 15000);
  initBatteryTelemetry();
  syncChrome();
  renderHistory();
})();
