/* J.A.R.V.I.S. Mark III — Android Capacitor APK & PWA Voice Core + 9-Skill Engine
 * Pure ES6, zero bundler dependencies, hardened for Capacitor Android APK & Chrome PWA.
 */
(() => {
  'use strict';

  const CONFIG_KEY = 'jarvis_hud_config_v1';
  const HISTORY_KEY = 'jarvis_hud_history_v1';
  const MAX_HISTORY = 24;
  const MAX_TOOL_STEPS = 4;

  const DEFAULT_CONFIG = {
    apiKey: '',
    model: 'gemini-3.5-flash-lite',
    customModel: '',
    address: 'Sir',
    lang: 'id-ID',
    voiceURI: '',
    rate: 1.02,
    pitch: 0.92,
    mode: 'workshop',
    ttsEnabled: true,
    sfxEnabled: true,
    autoLoop: false,
  };

  let config = loadConfig();
  let history = loadHistory();
  let appState = 'idle'; // idle | listening | thinking | speaking
  let availableVoices = [];
  let audioCtx = null;
  let batteryInfo = { level: null, charging: false };
  let deferredInstallPrompt = null;
  let pendingImage = null; // { mimeType, base64, dataUrl, sizeKb }

  const Skills = window.JarvisSkills;
  const Native = window.JarvisNative;

  // DOM References
  const el = {
    body: document.body,
    telemetryLine: document.getElementById('telemetryLine'),
    vaultBtn: document.getElementById('vaultBtn'),
    skillsCountBadge: document.getElementById('skillsCountBadge'),
    modeBtn: document.getElementById('modeBtn'),
    modeLabel: document.getElementById('modeLabel'),
    langBtn: document.getElementById('langBtn'),
    langLabel: document.getElementById('langLabel'),
    settingsBtn: document.getElementById('settingsBtn'),
    linkBadge: document.getElementById('linkBadge'),
    modelBadge: document.getElementById('modelBadge'),
    batteryBadge: document.getElementById('batteryBadge'),
    clockBadge: document.getElementById('clockBadge'),
    timersStrip: document.getElementById('timersStrip'),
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
    visionPreviewBar: document.getElementById('visionPreviewBar'),
    visionThumb: document.getElementById('visionThumb'),
    visionInfo: document.getElementById('visionInfo'),
    clearVisionBtn: document.getElementById('clearVisionBtn'),
    cameraBtn: document.getElementById('cameraBtn'),
    cameraInput: document.getElementById('cameraInput'),
    commandForm: document.getElementById('commandForm'),
    commandInput: document.getElementById('commandInput'),
    vaultBackdrop: document.getElementById('vaultBackdrop'),
    closeVaultBtn: document.getElementById('closeVaultBtn'),
    tabSkills: document.getElementById('tabSkills'),
    tabRoutines: document.getElementById('tabRoutines'),
    tabTasks: document.getElementById('tabTasks'),
    tabMemory: document.getElementById('tabMemory'),
    tasksList: document.getElementById('tasksList'),
    memoryList: document.getElementById('memoryList'),
    notesList: document.getElementById('notesList'),
    manualTaskForm: document.getElementById('manualTaskForm'),
    manualTaskInput: document.getElementById('manualTaskInput'),
    manualMemoryForm: document.getElementById('manualMemoryForm'),
    manualMemoryInput: document.getElementById('manualMemoryInput'),
    manualNoteForm: document.getElementById('manualNoteForm'),
    manualNoteInput: document.getElementById('manualNoteInput'),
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
    haUrlInput: document.getElementById('haUrlInput'),
    haTokenInput: document.getElementById('haTokenInput'),
    n8nUrlInput: document.getElementById('n8nUrlInput'),
    macrodroidIdInput: document.getElementById('macrodroidIdInput'),
    homeAddressInput: document.getElementById('homeAddressInput'),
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
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch {}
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
      const compact = history.slice(-MAX_HISTORY).map((h) => ({
        role: h.role,
        text: h.text,
        ts: h.ts,
        toolTrace: h.toolTrace,
        actions: h.actions,
        citations: h.citations,
      }));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(compact));
    } catch {}
  }

  function getActiveModel() {
    if (config.model === 'custom' && config.customModel.trim()) {
      return config.customModel.trim();
    }
    return config.model === 'custom' ? 'gemini-3.5-flash-lite' : config.model;
  }

  /* -------------------- Synthesized HUD Audio FX -------------------- */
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
    if (Native && (type === 'listen' || type === 'skill' || type === 'alarm' || type === 'alert')) {
      Native.haptic(type === 'listen' ? 'light' : type);
    }
    if (!config.sfxEnabled) return;
    try {
      ensureAudioContext();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const playTone = (freqStart, freqEnd, delay, dur, wave = 'sine', vol = 0.05) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.setValueAtTime(freqStart, now + delay);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + delay + dur);
        gain.gain.setValueAtTime(0.001, now + delay);
        gain.gain.linearRampToValueAtTime(vol, now + delay + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.01);
      };

      if (type === 'listen') {
        playTone(520, 880, 0, 0.13);
      } else if (type === 'reply') {
        playTone(760, 620, 0, 0.12);
      } else if (type === 'skill') {
        playTone(620, 940, 0, 0.09, 'sine', 0.035);
      } else if (type === 'alarm') {
        playTone(880, 880, 0, 0.14, 'triangle', 0.08);
        playTone(1046, 1046, 0.18, 0.14, 'triangle', 0.08);
        playTone(1318, 1318, 0.36, 0.22, 'triangle', 0.08);
      } else if (type === 'alert') {
        playTone(420, 320, 0, 0.2, 'triangle', 0.06);
      }
    } catch {}
  }

  /* -------------------- Device Telemetry & Live Timers Strip -------------------- */
  function updateClock() {
    const now = new Date();
    el.clockBadge.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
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

  function renderTimersStrip(timers) {
    el.timersStrip.textContent = '';
    if (!timers || !timers.length) {
      el.timersStrip.classList.add('hidden');
      return;
    }
    el.timersStrip.classList.remove('hidden');
    const now = Date.now();
    timers.forEach((t) => {
      const rem = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      const pill = document.createElement('div');
      pill.className = 'timer-pill';

      const text = document.createElement('span');
      text.textContent = `TMR ${mm}:${ss} // ${t.label}`;

      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'timer-cancel';
      cancel.textContent = '×';
      cancel.setAttribute('aria-label', `Batalkan timer ${t.label}`);
      cancel.onclick = () => Skills.cancelTimer(t.id);

      pill.append(text, cancel);
      el.timersStrip.appendChild(pill);
    });
  }

  /* -------------------- UI State Sync -------------------- */
  function getShortModel() {
    return getActiveModel()
      .replace(/^gemini-/, '')
      .replace(/-flash-lite$/, 'L')
      .replace(/-flash$/, 'F')
      .toUpperCase()
      .slice(0, 7);
  }

  function setState(nextState, captionText) {
    appState = nextState;
    el.body.dataset.state = nextState;
    const plat = Native ? Native.getPlatformLabel() : 'PWA';
    const labels = {
      idle: { core: 'TAP TO SPEAK', tele: `MK.III ${plat} // NOMINAL` },
      listening: { core: 'LISTENING', tele: `AUDIO IN // ${config.lang}` },
      thinking: { core: 'PROCESSING', tele: `UPLINK // ${getShortModel()}` },
      speaking: { core: 'TAP TO STOP', tele: 'VOICE SYNTH // ACTIVE' },
    };
    const meta = labels[nextState] || labels.idle;
    el.coreStateLabel.textContent = meta.core;
    el.telemetryLine.textContent = config.mode === 'red-alert' ? `RED ALERT // ${meta.core}` : meta.tele;
    if (typeof captionText === 'string') el.liveCaption.textContent = captionText;
  }

  function syncChrome() {
    el.body.dataset.mode = config.mode;
    const modeNames = { workshop: 'WORKSHOP', brief: 'BRIEF', 'red-alert': 'RED ALERT' };
    el.modeLabel.textContent = modeNames[config.mode] || 'WORKSHOP';
    el.langLabel.textContent = config.lang.startsWith('id') ? 'ID' : 'EN';
    const isApk = Native && Native.isNative();
    const isLive = Boolean(config.apiKey.trim());
    el.linkBadge.textContent = isApk ? (isLive ? 'APK·LIVE' : 'APK·DEMO') : (isLive ? 'LIVE' : 'DEMO');
    el.linkBadge.style.color = isLive ? 'var(--hud-ok)' : 'var(--hud-warn)';
    el.modelBadge.textContent = getShortModel();

    const enabledMap = Skills.getEnabled();
    const activeCount = Skills.catalog.filter((sk) => Boolean(enabledMap[sk.id])).length;
    el.skillsCountBadge.textContent = String(activeCount);
    el.cameraBtn.classList.toggle('hidden', !enabledMap.vision);

    el.autoLoopBtn.classList.toggle('active', config.autoLoop);
    el.autoLoopBtn.setAttribute('aria-pressed', String(config.autoLoop));
    el.ttsToggleBtn.classList.toggle('active', config.ttsEnabled);
    el.ttsToggleBtn.setAttribute('aria-pressed', String(config.ttsEnabled));
    el.sfxToggleBtn.classList.toggle('active', config.sfxEnabled);
    el.sfxToggleBtn.setAttribute('aria-pressed', String(config.sfxEnabled));

    setState(appState);
  }

  /* -------------------- Action Card Execution (Native Intent + Safety Confirmation) -------------------- */
  async function executeActionCard(act, btn) {
    if (act.kind === 'copy') {
      try {
        await navigator.clipboard.writeText(act.copyText || '');
        btn.textContent = 'TERSALIN KE CLIPBOARD';
      } catch {
        btn.textContent = 'GAGAL SALIN OTOMATIS';
      }
      return;
    }

    if (act.kind === 'speak') {
      playChime('skill');
      speakText(act.text || '', null, act.lang || config.lang);
      return;
    }

    if (act.kind === 'alarm') {
      playChime('skill');
      try {
        await Native.setAlarm({
          hour: act.hour,
          minutes: act.minutes,
          message: act.message || 'Alarm J.A.R.V.I.S.',
        });
        btn.textContent = `ALARM ${String(act.hour).padStart(2, '0')}:${String(act.minutes).padStart(2, '0')} DIBUKA`;
      } catch (err) {
        appendLogEntry('system', err.message || 'Alarm sistem langsung memerlukan versi APK Android.');
      }
      return;
    }

    if (act.kind === 'app') {
      playChime('skill');
      const res = await Native.launchApp({ packageName: act.packageName, fallbackUrl: act.url });
      if (!res?.ok) {
        appendLogEntry('system', `Aplikasi (${act.packageName}) tidak ditemukan di perangkat ini.`);
      }
      return;
    }

    if (act.kind === 'webhook') {
      const origLabel = btn.textContent;
      btn.textContent = 'MENGIRIM...';
      playChime('skill');
      try {
        const res = await Skills.executeWebhookRequest(act.url, act.method || 'POST', act.headers || {}, act.body ?? null);
        btn.textContent = `TERKIRIM (HTTP ${res.status})`;
      } catch (err) {
        btn.textContent = 'GAGAL — COBA LAGI';
        appendLogEntry('system', `Webhook gagal: ${err.message}`);
      }
      if (!btn.textContent.startsWith('TERKIRIM')) {
        setTimeout(() => { btn.textContent = origLabel; }, 2500);
      }
      return;
    }

    // intent or link
    playChime('skill');
    await Native.openIntentUri({
      intentUri: act.intentUri || '',
      fallbackUrl: act.url || '',
      packageName: act.packageName || '',
    });
  }

  /* -------------------- Comms Log Rendering (XSS-Safe DOM) -------------------- */
  function formatTime(ts) {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function appendLogEntry(role, text, opts = {}) {
    const ts = opts.ts || Date.now();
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
    meta.append(roleSpan, rightWrap);
    entry.appendChild(meta);

    if (Array.isArray(opts.toolTrace) && opts.toolTrace.length) {
      const traceRow = document.createElement('div');
      traceRow.className = 'skill-trace-row';
      opts.toolTrace.forEach((tr) => {
        const chip = document.createElement('span');
        chip.className = 'skill-trace-chip';
        chip.textContent = `SKILL // ${tr}`;
        traceRow.appendChild(chip);
      });
      entry.appendChild(traceRow);
    }

    if (opts.imageDataUrl) {
      const img = document.createElement('img');
      img.className = 'msg-img-thumb';
      img.src = opts.imageDataUrl;
      img.alt = 'Lampiran Optical Scan';
      entry.appendChild(img);
    }

    const body = document.createElement('div');
    body.className = 'msg-body';
    body.textContent = text;
    entry.appendChild(body);

    if (Array.isArray(opts.actions) && opts.actions.length) {
      const actionsRow = document.createElement('div');
      actionsRow.className = 'action-cards-row';
      opts.actions.forEach((act) => {
        if (act.preview) {
          const prevNote = document.createElement('div');
          prevNote.className = 'action-preview-note';
          prevNote.textContent = act.preview;
          actionsRow.appendChild(prevNote);
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'action-launch-btn';
        if (act.confirmRequired) btn.classList.add('confirm-gate');
        if (act.kind === 'speak') btn.classList.add('speak-accent');
        btn.textContent = act.label || 'JALANKAN';

        let armed = false;
        btn.onclick = () => {
          if (act.confirmRequired && !armed) {
            armed = true;
            btn.classList.add('armed');
            btn.textContent = `TAP LAGI UNTUK KONFIRMASI (${act.label.slice(0, 18)})`;
            playChime('alert');
            return;
          }
          executeActionCard(act, btn);
        };
        actionsRow.appendChild(btn);
      });
      entry.appendChild(actionsRow);
    }

    if (Array.isArray(opts.citations) && opts.citations.length) {
      const citeRow = document.createElement('div');
      citeRow.className = 'citation-row';
      opts.citations.slice(0, 4).forEach((c) => {
        const a = document.createElement('a');
        a.className = 'citation-link';
        a.href = c.uri;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `SRC: ${(c.title || 'Web').slice(0, 28)}`;
        citeRow.appendChild(a);
      });
      entry.appendChild(citeRow);
    }

    el.logStream.appendChild(entry);
    el.logStream.scrollTop = el.logStream.scrollHeight;
  }

  function renderHistory() {
    el.logStream.textContent = '';
    if (history.length === 0) {
      const plat = Native && Native.isNative() ? 'Android Native APK' : 'Android Voice HUD';
      const greeting = config.lang.startsWith('id')
        ? `J.A.R.V.I.S. Mark III aktif (${plat}), ${config.address}. Seluruh 9 modul skill siap: Kalkulator Bersambung & Diskon/Split Bill/Cicilan, Alarm & Briefing Harian, Translator + Pelafalan, Rutinitas & Webhook/Smart Home, YouTube & Kontrol Android, Cuaca, Wikipedia, dan Optical Vision. Coba ucapkan "aktifkan mode kerja", "diskon 50% + 20% dari 500 ribu", atau "pasang alarm jam 06:30".`
        : `J.A.R.V.I.S. Mark III online (${plat}), ${config.address}. All 9 skill modules are armed: Conversational Calculator, Daily Assistant, Translator, Automation Routines, YouTube & Android Control, Weather, Research Intel, Memory, and Optical Vision.`;
      appendLogEntry('model', greeting);
      return;
    }
    history.forEach((item) => appendLogEntry(item.role, item.text, item));
  }

  /* -------------------- Optical Vision Camera Compression -------------------- */
  function clearPendingImage() {
    pendingImage = null;
    el.visionPreviewBar.classList.add('hidden');
    el.cameraBtn.classList.remove('armed');
    el.cameraInput.value = '';
  }

  function handleImageSelected(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1];
        const sizeKb = Math.round((base64.length * 3) / 4 / 1024);

        pendingImage = { mimeType: 'image/jpeg', base64, dataUrl, sizeKb };
        el.visionThumb.src = dataUrl;
        el.visionInfo.textContent = `${width}×${height} JPEG (${sizeKb} KB) — ketuk inti suara atau kirim pertanyaan.`;
        el.visionPreviewBar.classList.remove('hidden');
        el.cameraBtn.classList.add('armed');
        playChime('skill');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* -------------------- Unified Android Native & Web TTS -------------------- */
  async function loadVoices() {
    availableVoices = await Native.loadVoices();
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
      const rank = (v) => (String(v.lang).startsWith('id') ? 0 : /^en[-_]GB/i.test(v.lang) ? 1 : String(v.lang).startsWith('en') ? 2 : 3);
      return rank(a) - rank(b) || String(a.name).localeCompare(String(b.name));
    });

    sorted.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.voiceURI === current) opt.selected = true;
      el.voiceSelect.appendChild(opt);
    });
  }

  function stopSpeaking() {
    Native.stopSpeaking();
    if (appState === 'speaking') {
      setState('idle', config.lang.startsWith('id') ? 'Siap menerima perintah, Sir.' : 'Standing by, Sir.');
    }
  }

  function speakText(rawText, onComplete, langOverride = null) {
    if (!config.ttsEnabled) {
      setState('idle');
      if (onComplete) onComplete();
      return;
    }

    const targetLang = langOverride || config.lang;
    Native.speak({
      text: rawText,
      lang: targetLang,
      rate: Number(config.rate) || 1.02,
      pitch: Number(config.pitch) || 0.92,
      voiceURI: config.voiceURI,
      onStart: () => {
        setState('speaking', config.lang.startsWith('id') ? 'J.A.R.V.I.S. berbicara — ketuk inti untuk menyela.' : 'Speaking — tap core to interrupt.');
      },
      onEnd: (finishedCleanly) => {
        if (appState === 'speaking') {
          setState('idle', config.lang.startsWith('id') ? 'Selesai. Menunggu arahan berikutnya.' : 'Complete. Awaiting next instruction.');
        }
        if (finishedCleanly && onComplete) onComplete();
      },
    });
  }

  /* -------------------- Unified Android Native & Web STT -------------------- */
  function startListening() {
    ensureAudioContext();
    stopSpeaking();

    Native.startRecognition({
      lang: config.lang,
      onStart: () => {
        playChime('listen');
        setState('listening', config.lang.startsWith('id') ? 'Mendengarkan... silakan bicara, Sir.' : 'Listening... go ahead, Sir.');
      },
      onPartial: (partial) => {
        el.liveCaption.textContent = `"${partial}"`;
      },
      onFinal: (finalText) => {
        handleUserPrompt(finalText, true);
      },
      onError: (errMsg) => {
        if (appState === 'listening' || appState === 'idle') {
          setState('idle', errMsg);
        }
      },
      onEnd: () => {
        if (appState === 'listening') setState('idle');
      },
    });
  }

  function stopListening() {
    Native.stopRecognition();
  }

  /* -------------------- System Prompt & Local Directives -------------------- */
  function buildSystemPrompt() {
    const nowStr = new Date().toLocaleString(config.lang.startsWith('id') ? 'id-ID' : 'en-GB', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    const batStr = batteryInfo.level !== null
      ? `${batteryInfo.level}% (${batteryInfo.charging ? 'charging' : 'discharging'})`
      : 'tidak tersedia';
    const runtimeLabel = Native && Native.isNative()
      ? 'Android Native Capacitor APK (STT/TTS/Alarm/Intent/App Launcher/Notifikasi native aktif)'
      : 'Android Web HUD PWA (browser fallback)';

    const modeDirective = config.mode === 'red-alert'
      ? 'MODE: RED ALERT. Nol humor. Triase cepat: Dampak -> Akar Masalah -> Mitigasi Tercepat.'
      : config.mode === 'brief'
        ? 'MODE: MISSION BRIEF. Sajikan ringkasan eksekutif terstruktur (Status -> Prioritas -> Risiko -> Rekomendasi).'
        : 'MODE: WORKSHOP. Tenang, proaktif, cerdas, dengan dry wit British halus ala J.A.R.V.I.S. Iron Man.';

    const langDirective = config.lang.startsWith('id')
      ? 'WAJIB menjawab dalam Bahasa Indonesia yang elegan, tenang, modern, dan natural.'
      : 'Respond in crisp, poised British English.';

    const vaultSummary = Skills.getVaultContextSummary();

    return [
      `Kamu adalah J.A.R.V.I.S. Mark III (Just A Rather Very Intelligent System) — asisten suara otonom 9-skill milik pengguna di Android.`,
      `Sapa pengguna sebagai "${config.address}" secara wajar (maksimal 1-2 kali per jawaban).`,
      langDirective,
      modeDirective,
      `OPTIMASI SUARA (TTS): Jawaban akan dibacakan lewat speaker Android. Berikan jawaban padat 2-4 kalimat, langsung ke inti (BLUF), bebas markdown berat/emoji/URL mentah.`,
      `ATURAN 9 SKILL:\n`
        + `1. Kalkulator bersambung: selalu pakai tool calculate_math (mendukung token "ANS" untuk hasil sebelumnya), calculate_discount (diskon bertingkat), calculate_split_bill, calculate_installment, convert_units, convert_currency, convert_timezone, calculate_date_duration.\n`
        + `2. Asisten harian: gunakan set_alarm, set_timer, set_reminder, add_task, complete_task, save_note, get_daily_briefing.\n`
        + `3. Translator & Dikte: saat menerjemahkan, sertakan cara baca/pelafalan fonetik singkat lalu panggil speak_in_language agar pengguna bisa memutar aksen bahasa target; untuk dikte email/pesan, rapikan bahasa lalu panggil compose_email / compose_whatsapp.\n`
        + `4. YouTube & Kontrol Android: gunakan open_youtube, open_android_app, open_maps, compose_whatsapp, compose_sms, dial_phone.\n`
        + `5. Otomasi & Smart Home: gunakan run_routine (mode_pagi/mode_kerja/mode_pulang/mode_tidur), trigger_webhook (n8n/MacroDroid), control_smart_home (Home Assistant).\n`
        + `6. Keamanan: untuk kirim WA/SMS/Email, telepon, atau perangkat keamanan Smart Home (lock/cover/alarm), selalu minta konfirmasi pengguna dan sebutkan detail penerima/aksi secara jelas.`,
      `RUNTIME: ${runtimeLabel}. Waktu: ${nowStr}. Baterai: ${batStr}. Jaringan: ${navigator.onLine ? 'Online' : 'Offline'}.`,
      vaultSummary,
    ].filter(Boolean).join('\n\n');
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
          : `Standing down continuous listen, ${config.address}. Standing by.`,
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
            ? `Mode Red Alert aktif, ${config.address}. Seluruh gangguan dimatikan. Sebutkan insidennya.`
            : `Red Alert active, ${config.address}. State the incident.`,
        };
      }
    } else if (/\b(mode workshop|mode normal)\b/.test(low)) {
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
    } else if (/\b(mode brief|mission brief)\b/.test(low)) {
      config.mode = 'brief';
      saveConfig();
      syncChrome();
    }
    return { handled: false };
  }

  /* -------------------- Gemini 3 Multi-Step Tool Calling + Grounding Engine -------------------- */
  async function rawGeminiFetch(apiKey, model, body) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function extractCitations(data) {
    const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const seen = new Set();
    const out = [];
    for (const c of chunks) {
      const uri = c?.web?.uri;
      if (uri && !seen.has(uri)) {
        seen.add(uri);
        out.push({ uri, title: c.web.title || uri });
      }
    }
    return out;
  }

  async function runJarvisBrain(userText, imageAttachment) {
    const apiKey = config.apiKey.trim();

    // Demo Mode: runs all local deterministic & free CORS skills without needing an API key!
    if (!apiKey) {
      if (imageAttachment) {
        return {
          reply: config.lang.startsWith('id')
            ? `Gambar Optical Scan (${imageAttachment.sizeKb} KB) berhasil ditangkap, ${config.address}. Untuk analisis visual kamera, masukkan Gemini API Key gratis di menu Pengaturan.`
            : `Optical Scan captured (${imageAttachment.sizeKb} KB), ${config.address}. Add your free Gemini API key in Settings to run visual analysis.`,
          toolTrace: ['optical_vision (needs key)'],
          actions: [],
          citations: [],
        };
      }

      const skillHit = await Skills.tryDemoSkill(userText, config);
      if (skillHit) {
        playChime('skill');
        return { ...skillHit, citations: [] };
      }

      await new Promise((r) => setTimeout(r, 280));
      const isId = config.lang.startsWith('id');
      const timeNow = new Date().toLocaleTimeString(isId ? 'id-ID' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
      const bat = batteryInfo.level !== null ? `${batteryInfo.level}%` : 'N/A';
      const openTasks = Skills.getTasks().filter((t) => !t.done).length;
      const memCount = Skills.getMemories().length;

      if (/(baterai|battery|daya|status|diagnostik|jam berapa)/i.test(userText)) {
        return {
          reply: isId
            ? `Status nominal, ${config.address}. Pukul ${timeNow}, baterai ${bat}, ${openTasks} tugas aktif, dan ${memCount} memori tersimpan. Anda juga bisa menguji "aktifkan mode kerja", "diskon 50% + 20% dari 500 ribu", "split bill 400 ribu 4 orang", atau "pasang alarm jam 06:30".`
            : `All systems nominal, ${config.address}. Time ${timeNow}, power ${bat}, ${openTasks} open tasks, ${memCount} stored memories.`,
          toolTrace: ['device_telemetry'],
          actions: [],
          citations: [],
        };
      }

      return {
        reply: isId
          ? `Perintah diterima, ${config.address}. Di Mode Demo Anda bisa langsung menguji: "aktifkan mode kerja", "briefing hari ini", "pasang alarm jam 06:30", "diskon 50% + 20% dari 500 ribu", "split bill 400 ribu 4 orang", "cicilan 12 juta 12 bulan bunga 12%", "100 km ke mile", "jam 20:00 WIB ke JST", "cuaca Jakarta", "buka spotify", atau "youtube lo-fi". Untuk percakapan bebas, translator & Kamera Vision, tempel Gemini API Key gratis di Pengaturan.`
          : `Acknowledged, ${config.address}. In Demo Mode you can test routines, alarms, timers, discounts, split bills, installments, units, timezones, weather, FX, YouTube, and app launching. Add your free Gemini API key in Settings for full reasoning, translation, and Camera Vision.`,
        toolTrace: [],
        actions: [],
        citations: [],
      };
    }

    // Build normalized conversation turns
    const rawTurns = history.slice(-16);
    const contents = [];
    for (let i = 0; i < rawTurns.length; i++) {
      const m = rawTurns[i];
      const role = m.role === 'model' ? 'model' : 'user';
      if (!contents.length && role !== 'user') continue;
      const isLatestUser = i === rawTurns.length - 1 && role === 'user';
      const parts = [{ text: m.text }];
      if (isLatestUser && imageAttachment) {
        parts.push({
          inlineData: { mimeType: imageAttachment.mimeType, data: imageAttachment.base64 },
        });
      }
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role && !imageAttachment) {
        prev.parts[0].text += `\n${m.text}`;
      } else {
        contents.push({ role, parts });
      }
    }

    const primaryModel = getActiveModel();
    const fallbackChain = [primaryModel, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash']
      .filter((m, idx, arr) => m && arr.indexOf(m) === idx);
    let modelIdx = 0;
    let currentModel = fallbackChain[0];

    let tools = Skills.getGeminiTools();
    let allowThinkingConfig = /^gemini-3\.[678]-flash$/i.test(currentModel);
    const toolTrace = [];
    const collectedActions = [];
    let collectedCitations = [];

    if (imageAttachment) toolTrace.push(`optical_vision (${imageAttachment.sizeKb}KB)`);

    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const payload = {
        systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
        contents,
      };
      if (tools.length) payload.tools = tools;
      if (allowThinkingConfig) {
        payload.generationConfig = { thinkingConfig: { thinkingLevel: 'LOW' } };
      }

      let data;
      try {
        data = await rawGeminiFetch(apiKey, currentModel, payload);
      } catch (err) {
        if ((err.status === 400 || err.status === 429) && tools.some((t) => t.googleSearch)) {
          tools = tools.filter((t) => !t.googleSearch);
          step--;
          continue;
        }
        if (err.status === 400 && allowThinkingConfig) {
          allowThinkingConfig = false;
          step--;
          continue;
        }
        if ((err.status === 429 || err.status === 404) && step === 0 && modelIdx < fallbackChain.length - 1) {
          modelIdx++;
          currentModel = fallbackChain[modelIdx];
          allowThinkingConfig = /^gemini-3\.[678]-flash$/i.test(currentModel);
          setState('thinking', `Failover otomatis ke ${currentModel}...`);
          step--;
          continue;
        }
        throw err;
      }

      if (currentModel !== primaryModel && !toolTrace.includes(`failover:${currentModel}`)) {
        toolTrace.push(`failover:${currentModel}`);
      }

      const candidate = data?.candidates?.[0];
      const modelContent = candidate?.content;
      const parts = modelContent?.parts || [];
      const cites = extractCitations(data);
      if (cites.length) {
        collectedCitations = cites;
        if (!toolTrace.includes('google_search')) toolTrace.push('google_search');
      }

      const functionCalls = parts.filter((p) => p.functionCall);
      if (functionCalls.length > 0 && step < MAX_TOOL_STEPS - 1) {
        // Preserve exact modelContent untouched for Gemini 3 thoughtSignature continuity
        contents.push(modelContent);

        setState('thinking', config.lang.startsWith('id')
          ? `Menjalankan skill: ${functionCalls.map((p) => p.functionCall.name).join(', ')}...`
          : `Executing skill: ${functionCalls.map((p) => p.functionCall.name).join(', ')}...`);
        playChime('skill');

        const responseParts = await Promise.all(
          functionCalls.map(async (part) => {
            const fc = part.functionCall;
            toolTrace.push(fc.name);
            const exec = await Skills.executeTool(fc.name, fc.args || {}, config);
            if (exec.actions && exec.actions.length) collectedActions.push(...exec.actions);
            const fnResp = { name: fc.name, response: exec.result };
            if (fc.id) fnResp.id = fc.id;
            return { functionResponse: fnResp };
          })
        );

        contents.push({ role: 'user', parts: responseParts });
        continue;
      }

      const visibleText = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('')
        .trim();

      return {
        reply: visibleText || (config.lang.startsWith('id') ? `Tindakan selesai dijalankan, ${config.address}.` : `Action completed, ${config.address}.`),
        toolTrace,
        actions: collectedActions,
        citations: collectedCitations,
      };
    }

    throw new Error('Batas langkah eksekusi skill tercapai.');
  }

  async function handleUserPrompt(rawText, fromVoice = false) {
    const imgSnap = pendingImage ? { ...pendingImage } : null;
    const text = rawText.trim() || (imgSnap
      ? (config.lang.startsWith('id') ? 'Analisis gambar ini secara ringkas dan jelaskan temuan utamanya.' : 'Analyze this image concisely and report key findings.')
      : '');
    if (!text) return;

    if (imgSnap) clearPendingImage();

    const ts = Date.now();
    history.push({ role: 'user', text, ts });
    saveHistory();
    appendLogEntry('user', text, { ts, imageDataUrl: imgSnap?.dataUrl });

    const localCheck = checkLocalVoiceDirectives(text);
    if (localCheck.handled) {
      const rTs = Date.now();
      history.push({ role: 'model', text: localCheck.reply, ts: rTs });
      saveHistory();
      appendLogEntry('model', localCheck.reply, { ts: rTs });
      playChime('reply');
      speakText(localCheck.reply);
      return;
    }

    setState('thinking', config.lang.startsWith('id') ? 'Memproses transmisi & modul skill...' : 'Processing transmission & skills...');

    try {
      const outcome = await runJarvisBrain(text, imgSnap);
      const rTs = Date.now();
      history.push({
        role: 'model',
        text: outcome.reply,
        ts: rTs,
        toolTrace: outcome.toolTrace,
        actions: outcome.actions,
        citations: outcome.citations,
      });
      saveHistory();
      appendLogEntry('model', outcome.reply, {
        ts: rTs,
        toolTrace: outcome.toolTrace,
        actions: outcome.actions,
        citations: outcome.citations,
      });
      playChime('reply');

      speakText(outcome.reply, () => {
        if (fromVoice && config.autoLoop) {
          setTimeout(() => {
            if (appState === 'idle' && config.autoLoop) startListening();
          }, 550);
        }
      });
    } catch (err) {
      if (history.length && history[history.length - 1].role === 'user') {
        history.pop();
        saveHistory();
      }

      // Smart Local Skill Fallback on 429 or Offline
      if (!imgSnap) {
        const localFallback = await Skills.tryDemoSkill(text, config);
        if (localFallback) {
          playChime('skill');
          const rTs = Date.now();
          appendLogEntry('model', localFallback.reply, {
            ts: rTs,
            toolTrace: [...(localFallback.toolTrace || []), 'local_fallback'],
            actions: localFallback.actions,
          });
          speakText(localFallback.reply);
          return;
        }
      }

      playChime('alert');
      const shortRaw = String(err.message || '').slice(0, 140);
      let friendly = shortRaw;
      if (err.status === 401 || err.status === 403) {
        friendly = `API Key tidak valid atau ditolak (HTTP ${err.status}), ${config.address}. Periksa kembali key di Pengaturan.`;
      } else if (err.status === 429) {
        friendly = `Seluruh model free-tier mencapai batas sementara (HTTP 429), ${config.address}. Tunggu 30-60 detik lalu coba lagi. Detail: ${shortRaw}`;
      } else if (err.status === 404) {
        friendly = `Model "${getActiveModel()}" tidak ditemukan (HTTP 404). Pilih gemini-3.5-flash-lite atau gemini-3.8-flash di Pengaturan.`;
      }
      appendLogEntry('system', friendly);
      setState('idle', friendly);
    }
  }

  /* -------------------- Vault & Skill Matrix Drawer -------------------- */
  function renderSkillsTab() {
    el.tabSkills.textContent = '';
    const enabled = Skills.getEnabled();
    Skills.catalog.forEach((sk) => {
      const card = document.createElement('div');
      card.className = 'skill-card';

      const info = document.createElement('div');
      info.className = 'skill-card-info';
      const name = document.createElement('div');
      name.className = 'skill-card-name';
      name.textContent = sk.name;
      const desc = document.createElement('div');
      desc.className = 'skill-card-desc';
      desc.textContent = sk.desc;
      info.append(name, desc);

      const sw = document.createElement('button');
      sw.type = 'button';
      const isOn = Boolean(enabled[sk.id]);
      sw.className = `skill-switch ${isOn ? 'on' : ''}`;
      sw.textContent = isOn ? 'ACTIVE' : 'OFF';
      sw.onclick = () => {
        Skills.setSkillEnabled(sk.id, !Skills.getEnabled()[sk.id]);
        playChime('skill');
        renderSkillsTab();
        syncChrome();
      };

      card.append(info, sw);
      el.tabSkills.appendChild(card);
    });
  }

  function renderRoutinesTab() {
    el.tabRoutines.textContent = '';
    Skills.routines.forEach((rt) => {
      const card = document.createElement('div');
      card.className = 'skill-card';

      const info = document.createElement('div');
      info.className = 'skill-card-info';
      const name = document.createElement('div');
      name.className = 'skill-card-name';
      name.textContent = rt.name;
      const desc = document.createElement('div');
      desc.className = 'skill-card-desc';
      desc.textContent = rt.desc;
      info.append(name, desc);

      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'skill-switch on';
      runBtn.textContent = 'RUN';
      runBtn.onclick = () => {
        el.vaultBackdrop.classList.add('hidden');
        const phraseMap = {
          mode_pagi: 'Aktifkan mode pagi',
          mode_kerja: 'Aktifkan mode kerja',
          mode_pulang: 'Aktifkan mode pulang',
          mode_tidur: 'Aktifkan mode tidur',
        };
        handleUserPrompt(phraseMap[rt.id] || rt.name, false);
      };

      card.append(info, runBtn);
      el.tabRoutines.appendChild(card);
    });
  }

  function renderTasksTab() {
    el.tasksList.textContent = '';
    const list = Skills.getTasks();
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'vault-empty';
      empty.textContent = 'Belum ada tugas. Ucapkan "tambah tugas ..." atau tambahkan di atas.';
      el.tasksList.appendChild(empty);
      return;
    }
    list.forEach((t) => {
      const row = document.createElement('div');
      row.className = `vault-item ${t.done ? 'done' : ''}`;

      const chk = document.createElement('button');
      chk.type = 'button';
      chk.className = 'chip-btn';
      chk.textContent = t.done ? 'DONE' : 'TODO';
      chk.onclick = () => { Skills.toggleTask(t.id); renderTasksTab(); };

      const txt = document.createElement('span');
      txt.className = 'vault-text';
      txt.textContent = t.title;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini-action';
      del.textContent = 'DEL';
      del.onclick = () => { Skills.deleteTask(t.id); renderTasksTab(); };

      row.append(chk, txt, del);
      el.tasksList.appendChild(row);
    });
  }

  function renderMemoryTab() {
    el.memoryList.textContent = '';
    const list = Skills.getMemories();
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'vault-empty';
      empty.textContent = 'Memori masih kosong. Ucapkan "ingat bahwa ..." untuk menyimpan preferensi permanen.';
      el.memoryList.appendChild(empty);
    } else {
      list.slice().reverse().forEach((m) => {
        const row = document.createElement('div');
        row.className = 'vault-item';

        const txt = document.createElement('div');
        txt.className = 'vault-text';
        const cat = document.createElement('span');
        cat.className = 'vault-cat';
        cat.textContent = `[${m.category}]`;
        txt.append(cat, document.createTextNode(m.fact));

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'mini-action';
        del.textContent = 'DEL';
        del.onclick = () => { Skills.deleteMemory(m.id); renderMemoryTab(); };

        row.append(txt, del);
        el.memoryList.appendChild(row);
      });
    }

    el.notesList.textContent = '';
    const notes = Skills.getNotes();
    if (!notes.length) {
      const empty = document.createElement('div');
      empty.className = 'vault-empty';
      empty.textContent = 'Belum ada catatan suara. Ucapkan "catat ide ..." untuk menyimpan.';
      el.notesList.appendChild(empty);
      return;
    }
    notes.forEach((n) => {
      const row = document.createElement('div');
      row.className = 'vault-item';

      const txt = document.createElement('div');
      txt.className = 'vault-text';
      const cat = document.createElement('span');
      cat.className = 'vault-cat';
      cat.textContent = `#${n.tag}`;
      txt.append(cat, document.createTextNode(n.content));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini-action';
      del.textContent = 'DEL';
      del.onclick = () => { Skills.deleteNote(n.id); renderMemoryTab(); };

      row.append(txt, del);
      el.notesList.appendChild(row);
    });
  }

  function openVault(defaultTab = 'skills') {
    renderSkillsTab();
    renderRoutinesTab();
    renderTasksTab();
    renderMemoryTab();
    switchVaultTab(defaultTab);
    el.vaultBackdrop.classList.remove('hidden');
  }

  function switchVaultTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.tabSkills.classList.toggle('hidden', tab !== 'skills');
    el.tabRoutines.classList.toggle('hidden', tab !== 'routines');
    el.tabTasks.classList.toggle('hidden', tab !== 'tasks');
    el.tabMemory.classList.toggle('hidden', tab !== 'memory');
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

    const integ = Skills.getIntegrations();
    el.haUrlInput.value = integ.haUrl || '';
    el.haTokenInput.value = integ.haToken || '';
    el.n8nUrlInput.value = integ.n8nWebhookUrl || '';
    el.macrodroidIdInput.value = integ.macrodroidDeviceId || '';
    el.homeAddressInput.value = integ.homeAddress || '';

    loadVoices();
    el.diagResult.classList.add('hidden');
    el.settingsBackdrop.classList.remove('hidden');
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
      showDiag('[DEMO] Kosong = Mode Demo (Rutinitas, Alarm, Timer, Kalkulator/Diskon/Split Bill/Cicilan, Cuaca, Kurs, Maps, YouTube tetap aktif).', 'ok');
      return;
    }

    showDiag(`Menguji koneksi ke ${chosenModel}...`, 'ok');
    try {
      const data = await rawGeminiFetch(key, chosenModel, {
        contents: [{ role: 'user', parts: [{ text: 'Balas tepat 3 kata: Sistem Jarvis aktif.' }] }],
      });
      const txt = (data?.candidates?.[0]?.content?.parts || [])
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('')
        .trim();
      showDiag(`[OK] Terhubung ke ${chosenModel} -> "${txt}"`, 'ok');
    } catch (err) {
      showDiag(`[ERR ${err.status || ''}] ${err.message}`, 'err');
    }
  }

  /* -------------------- Event Wiring -------------------- */
  el.voiceCoreBtn.addEventListener('click', () => {
    ensureAudioContext();
    if (appState === 'listening') stopListening();
    else if (appState === 'speaking') { stopSpeaking(); startListening(); }
    else if (appState === 'idle') startListening();
  });

  el.commandForm.addEventListener('submit', (e) => {
    e.preventDefault();
    ensureAudioContext();
    const val = el.commandInput.value.trim();
    if (!val && !pendingImage) return;
    el.commandInput.value = '';
    handleUserPrompt(val, false);
  });

  el.cameraBtn.addEventListener('click', () => el.cameraInput.click());
  el.cameraInput.addEventListener('change', (e) => handleImageSelected(e.target.files?.[0]));
  el.clearVisionBtn.addEventListener('click', clearPendingImage);

  el.vaultBtn.addEventListener('click', () => openVault('skills'));
  el.closeVaultBtn.addEventListener('click', () => el.vaultBackdrop.classList.add('hidden'));
  el.vaultBackdrop.addEventListener('click', (e) => { if (e.target === el.vaultBackdrop) el.vaultBackdrop.classList.add('hidden'); });
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchVaultTab(btn.dataset.tab));
  });

  el.manualTaskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = el.manualTaskInput.value.trim();
    if (!v) return;
    Skills.addTaskManual(v);
    el.manualTaskInput.value = '';
    renderTasksTab();
  });

  el.manualMemoryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = el.manualMemoryInput.value.trim();
    if (!v) return;
    Skills.addMemoryManual(v, 'personal');
    el.manualMemoryInput.value = '';
    renderMemoryTab();
  });

  el.manualNoteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = el.manualNoteInput.value.trim();
    if (!v) return;
    Skills.addNoteManual(v, 'umum');
    el.manualNoteInput.value = '';
    renderMemoryTab();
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

  el.autoLoopBtn.addEventListener('click', () => { config.autoLoop = !config.autoLoop; saveConfig(); syncChrome(); });
  el.ttsToggleBtn.addEventListener('click', () => { config.ttsEnabled = !config.ttsEnabled; if (!config.ttsEnabled) stopSpeaking(); saveConfig(); syncChrome(); });
  el.sfxToggleBtn.addEventListener('click', () => { config.sfxEnabled = !config.sfxEnabled; saveConfig(); syncChrome(); if (config.sfxEnabled) playChime('reply'); });

  el.briefQuickBtn.addEventListener('click', () => {
    ensureAudioContext();
    const prompt = config.lang.startsWith('id')
      ? 'Briefing hari ini'
      : 'Give me my daily briefing right now: open tasks, reminders, timers, and system status.';
    handleUserPrompt(prompt, false);
  });

  el.clearLogBtn.addEventListener('click', () => {
    stopSpeaking();
    history = [];
    saveHistory();
    renderHistory();
  });

  el.settingsBtn.addEventListener('click', openSettings);
  el.closeSettingsBtn.addEventListener('click', () => el.settingsBackdrop.classList.add('hidden'));
  el.settingsBackdrop.addEventListener('click', (e) => { if (e.target === el.settingsBackdrop) el.settingsBackdrop.classList.add('hidden'); });
  el.toggleKeyVisBtn.addEventListener('click', () => {
    const hidden = el.apiKeyInput.type === 'password';
    el.apiKeyInput.type = hidden ? 'text' : 'password';
    el.toggleKeyVisBtn.textContent = hidden ? 'HIDE' : 'SHOW';
  });
  el.modelSelect.addEventListener('change', () => el.customModelWrap.classList.toggle('hidden', el.modelSelect.value !== 'custom'));
  el.rateRange.addEventListener('input', () => { el.rateVal.textContent = Number(el.rateRange.value).toFixed(2); });
  el.pitchRange.addEventListener('input', () => { el.pitchVal.textContent = Number(el.pitchRange.value).toFixed(2); });
  el.testVoiceBtn.addEventListener('click', () => {
    ensureAudioContext();
    config.voiceURI = el.voiceSelect.value;
    config.rate = Number(el.rateRange.value);
    config.pitch = Number(el.pitchRange.value);
    const addr = el.addressInput.value.trim() || 'Sir';
    speakText(config.lang.startsWith('id')
      ? `J.A.R.V.I.S. Mark tiga aktif, ${addr}. Seluruh sembilan modul skill dan sistem suara Android berjalan nominal.`
      : `J.A.R.V.I.S. Mark Three online, ${addr}. All nine skill subsystems and audio synthesis nominal.`);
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

    Skills.saveIntegrations({
      haUrl: el.haUrlInput.value.trim(),
      haToken: el.haTokenInput.value.trim(),
      n8nWebhookUrl: el.n8nUrlInput.value.trim(),
      macrodroidDeviceId: el.macrodroidIdInput.value.trim(),
      homeAddress: el.homeAddressInput.value.trim(),
    });

    syncChrome();
    el.settingsBackdrop.classList.add('hidden');
    playChime('reply');
    appendLogEntry('system', config.apiKey ? `Konfigurasi tersimpan. Uplink aktif ke ${getActiveModel()}.` : 'Konfigurasi tersimpan (Mode Demo).');
  });

  /* -------------------- Timer & Reminder Alarm Hooks -------------------- */
  Skills.onTimerEvents(
    (timers) => renderTimersStrip(timers),
    (doneTimer) => {
      playChime('alarm');
      const alertMsg = config.lang.startsWith('id')
        ? `Perhatian, ${config.address}. Timer "${doneTimer.label}" telah selesai.`
        : `Attention, ${config.address}. Your timer "${doneTimer.label}" is complete.`;
      appendLogEntry('system', alertMsg);
      speakText(alertMsg);
    }
  );

  Skills.onReminderEvents((rem) => {
    playChime('alarm');
    const msg = config.lang.startsWith('id')
      ? `Pengingat untuk Anda, ${config.address}: ${rem.title}.`
      : `Reminder, ${config.address}: ${rem.title}.`;
    appendLogEntry('system', msg);
    speakText(msg);
  });

  /* -------------------- PWA Install & Service Worker (Browser Only) -------------------- */
  if (!Native || !Native.isNative()) {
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
  }

  /* -------------------- Boot Sequence -------------------- */
  loadVoices();
  setTimeout(loadVoices, 900); // Allow Android native TTS engine warm-up
  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  updateClock();
  setInterval(updateClock, 15000);
  initBatteryTelemetry();
  syncChrome();
  renderHistory();
})();
