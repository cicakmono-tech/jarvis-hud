/* J.A.R.V.I.S. Mark III — Unified Android Capacitor Native & Web PWA Bridge
 * Automatically uses native Android SpeechRecognizer, TextToSpeech, LocalNotifications,
 * Haptics, and custom JarvisAndroid Intent plugin when running inside the Capacitor APK,
 * and falls back transparently to Web Speech / Browser APIs on GitHub Pages PWA.
 */
(() => {
  'use strict';

  function getCap() {
    return window.Capacitor || null;
  }

  function isNative() {
    const cap = getCap();
    try {
      return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
    } catch {
      return false;
    }
  }

  function getPlugin(name) {
    const cap = getCap();
    return cap?.Plugins?.[name] || null;
  }

  function getPlatformLabel() {
    if (isNative()) return 'APK';
    try {
      if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
        return 'PWA';
      }
    } catch {}
    return 'WEB';
  }

  /* -------------------- Haptics -------------------- */
  async function haptic(kind = 'light') {
    const Haptics = getPlugin('Haptics');
    if (isNative() && Haptics) {
      try {
        if (kind === 'alarm') {
          await Haptics.vibrate({ duration: 450 });
        } else if (kind === 'alert') {
          await Haptics.notification({ type: 'ERROR' });
        } else if (kind === 'skill') {
          await Haptics.impact({ style: 'MEDIUM' });
        } else {
          await Haptics.impact({ style: 'LIGHT' });
        }
        return;
      } catch {}
    }
    if (navigator.vibrate) {
      try {
        if (kind === 'alarm') navigator.vibrate([260, 120, 260, 120, 420]);
        else if (kind === 'alert') navigator.vibrate([120, 80, 120]);
        else if (kind === 'skill') navigator.vibrate(25);
        else navigator.vibrate(15);
      } catch {}
    }
  }

  /* -------------------- Local Notifications (Android Timers & Reminders) -------------------- */
  let notifPermissionChecked = false;

  async function ensureNotificationPermission() {
    const LN = getPlugin('LocalNotifications');
    if (!isNative() || !LN) return false;
    try {
      if (!notifPermissionChecked) {
        const st = await LN.checkPermissions();
        if (st.display !== 'granted') {
          const req = await LN.requestPermissions();
          notifPermissionChecked = true;
          return req.display === 'granted';
        }
        notifPermissionChecked = true;
      }
      return true;
    } catch {
      return false;
    }
  }

  async function scheduleLocalNotification({ id, title, body, at }) {
    const LN = getPlugin('LocalNotifications');
    if (!isNative() || !LN) return false;
    const ok = await ensureNotificationPermission();
    if (!ok) return false;
    try {
      const targetDate = new Date(Math.max(Date.now() + 2000, Number(at) || Date.now() + 5000));
      await LN.schedule({
        notifications: [
          {
            id: Math.abs(Math.floor(Number(id) || Date.now() % 1000000)),
            title: String(title || 'J.A.R.V.I.S.'),
            body: String(body || ''),
            schedule: { at: targetDate, allowWhileIdle: true },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  async function cancelLocalNotification(id) {
    const LN = getPlugin('LocalNotifications');
    if (!isNative() || !LN) return;
    try {
      await LN.cancel({ notifications: [{ id: Math.abs(Math.floor(Number(id) || 0)) }] });
    } catch {}
  }

  /* -------------------- Native Android Intent & App Launcher -------------------- */
  async function setAlarm({ hour, minutes, message = 'Alarm J.A.R.V.I.S.', days = [] }) {
    const JA = getPlugin('JarvisAndroid');
    if (isNative() && JA && typeof JA.setAlarm === 'function') {
      return JA.setAlarm({ hour, minutes, message, days, skipUi: false });
    }
    throw new Error('Alarm sistem Android langsung hanya tersedia pada versi APK Android.');
  }

  async function setSystemTimer({ seconds, message = 'Timer J.A.R.V.I.S.' }) {
    const JA = getPlugin('JarvisAndroid');
    if (isNative() && JA && typeof JA.setSystemTimer === 'function') {
      return JA.setSystemTimer({ seconds, message, skipUi: false });
    }
    return { ok: false };
  }

  async function openIntentUri({ intentUri, fallbackUrl, packageName }) {
    const JA = getPlugin('JarvisAndroid');
    if (isNative() && JA && typeof JA.openIntentUri === 'function') {
      try {
        return await JA.openIntentUri({
          intentUri: intentUri || '',
          fallbackUrl: fallbackUrl || '',
          packageName: packageName || '',
        });
      } catch {}
    }
    const target = fallbackUrl || intentUri;
    if (target) {
      window.open(target, '_blank', 'noopener,noreferrer');
      return { ok: true, mode: 'browser' };
    }
    return { ok: false };
  }

  async function launchApp({ packageName, fallbackUrl }) {
    const JA = getPlugin('JarvisAndroid');
    if (isNative() && JA && typeof JA.launchApp === 'function') {
      try {
        return await JA.launchApp({
          packageName: packageName || '',
          fallbackUrl: fallbackUrl || '',
        });
      } catch {}
    }
    if (fallbackUrl) {
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
      return { ok: true, mode: 'browser' };
    }
    return { ok: false };
  }

  /* -------------------- Unified TTS (Capacitor Native Android TTS + Web Speech) -------------------- */
  let cachedVoices = [];
  let speechSessionId = 0;

  async function loadVoices() {
    const TTS = getPlugin('TextToSpeech');
    if (isNative() && TTS && typeof TTS.getSupportedVoices === 'function') {
      try {
        const res = await TTS.getSupportedVoices();
        const raw = Array.isArray(res?.voices) ? res.voices : [];
        cachedVoices = raw.map((v, idx) => ({
          name: v.name || v.voiceURI || `Android Voice ${idx + 1}`,
          lang: v.lang || 'en-US',
          voiceURI: v.voiceURI || v.name || String(idx),
          index: idx,
          native: true,
        }));
        return cachedVoices;
      } catch {
        return cachedVoices;
      }
    }

    if ('speechSynthesis' in window) {
      const raw = window.speechSynthesis.getVoices() || [];
      cachedVoices = raw.map((v, idx) => ({
        name: v.name,
        lang: v.lang,
        voiceURI: v.voiceURI,
        index: idx,
        native: false,
        webVoice: v,
      }));
    }
    return cachedVoices;
  }

  function pickBestVoice(targetLang, preferredVoiceURI = '') {
    const langLower = String(targetLang || 'id-ID').toLowerCase().replace('_', '-');
    const baseLang = langLower.split('-')[0];

    if (preferredVoiceURI) {
      const exact = cachedVoices.find((v) => v.voiceURI === preferredVoiceURI);
      if (exact) {
        const vBase = String(exact.lang || '').toLowerCase().replace('_', '-').split('-')[0];
        // Respect user's explicit voice if language family matches (so Japanese/Korean translations keep native accent!)
        if (vBase === baseLang) return exact;
      }
    }

    const matchLang = (v, re) => re.test(String(v.lang || '').replace('_', '-'));
    const matchName = (v, re) => re.test(`${v.name || ''} ${v.voiceURI || ''}`);

    if (baseLang === 'id') {
      return (
        cachedVoices.find((v) => matchLang(v, /^id-id/i) && matchName(v, /idc|ide|ardi|male|pria/i)) ||
        cachedVoices.find((v) => matchLang(v, /^id-id/i) && matchName(v, /google|network/i)) ||
        cachedVoices.find((v) => matchLang(v, /^id/i)) ||
        null
      );
    }

    if (baseLang === 'en') {
      return (
        cachedVoices.find((v) => matchLang(v, /^en-gb/i) && matchName(v, /rjs|gbd|gbb|male|daniel|george|ryan|uk english male/i)) ||
        cachedVoices.find((v) => matchLang(v, /^en-gb/i)) ||
        cachedVoices.find((v) => matchLang(v, /^en-us/i) && matchName(v, /male|tpd|iol|guy|davis/i)) ||
        cachedVoices.find((v) => matchLang(v, /^en/i)) ||
        null
      );
    }

    return (
      cachedVoices.find((v) => String(v.lang || '').toLowerCase().replace('_', '-') === langLower) ||
      cachedVoices.find((v) => String(v.lang || '').toLowerCase().replace('_', '-').startsWith(baseLang)) ||
      null
    );
  }

  function cleanTextForSpeech(markdown, lang = 'id-ID') {
    const isId = String(lang).toLowerCase().startsWith('id');
    return String(markdown || '')
      .replace(/```[\s\S]*?```/g, isId ? ' blok kode terlampir di layar. ' : ' code block displayed on screen. ')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/Rp\.?\s*(\d)/gi, isId ? 'rupiah $1' : 'IDR $1')
      .replace(/(\d+)\s*°C/gi, isId ? '$1 derajat Celsius' : '$1 degrees Celsius')
      .replace(/(\d+)\s*%/g, isId ? '$1 persen' : '$1 percent')
      .replace(/[*_~#>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function splitSpeechChunks(text, maxLen = 195) {
    if (!text) return [];
    const sentences = text.split(/(?<=[.!?])\s+/);
    const chunks = [];
    let buf = '';
    for (const s of sentences) {
      if ((buf + ' ' + s).trim().length > maxLen && buf) {
        chunks.push(buf.trim());
        buf = s;
      } else {
        buf = (buf + ' ' + s).trim();
      }
    }
    if (buf) chunks.push(buf);
    return chunks;
  }

  async function stopSpeaking() {
    speechSessionId++;
    const TTS = getPlugin('TextToSpeech');
    if (isNative() && TTS && typeof TTS.stop === 'function') {
      try { await TTS.stop(); } catch {}
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  async function speak({ text, lang = 'id-ID', rate = 1.02, pitch = 0.92, voiceURI = '', onStart, onEnd }) {
    await stopSpeaking();
    const mySession = ++speechSessionId;
    const cleaned = cleanTextForSpeech(text, lang);
    const chunks = splitSpeechChunks(cleaned);
    if (!chunks.length) {
      if (onEnd) onEnd(false);
      return;
    }

    if (!cachedVoices.length) await loadVoices();
    const chosen = pickBestVoice(lang, voiceURI);

    const TTS = getPlugin('TextToSpeech');
    if (isNative() && TTS && typeof TTS.speak === 'function') {
      if (onStart) onStart();
      try {
        for (const chunk of chunks) {
          if (mySession !== speechSessionId) return;
          const opts = {
            text: chunk,
            lang: chosen?.lang || lang,
            rate: Number(rate) || 1.02,
            pitch: Number(pitch) || 0.92,
            volume: 1.0,
            queueStrategy: 0,
          };
          if (chosen && typeof chosen.index === 'number') {
            opts.voice = chosen.index;
          }
          await TTS.speak(opts);
        }
        if (mySession === speechSessionId && onEnd) onEnd(true);
      } catch {
        if (mySession === speechSessionId && onEnd) onEnd(false);
      }
      return;
    }

    // Browser / Chrome PWA Fallback
    if (!('speechSynthesis' in window)) {
      if (onEnd) onEnd(false);
      return;
    }
    if (onStart) onStart();
    const queue = [...chunks];
    const next = () => {
      if (mySession !== speechSessionId) return;
      if (!queue.length) {
        if (onEnd) onEnd(true);
        return;
      }
      const chunk = queue.shift();
      const utter = new SpeechSynthesisUtterance(chunk);
      utter.lang = chosen?.lang || lang;
      utter.rate = Number(rate) || 1.02;
      utter.pitch = Number(pitch) || 0.92;
      if (chosen?.webVoice) utter.voice = chosen.webVoice;
      utter.onend = () => next();
      utter.onerror = () => next();
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        if (mySession === speechSessionId && onEnd) onEnd(false);
      }
    };
    next();
  }

  /* -------------------- Unified STT (Android SpeechRecognizer + Web Speech) -------------------- */
  let webRecognition = null;
  let nativeListening = false;
  let nativeCleanupFns = [];

  async function cleanupNativeSttListeners() {
    const fns = nativeCleanupFns.splice(0);
    for (const h of fns) {
      try {
        if (h && typeof h.remove === 'function') await h.remove();
      } catch {}
    }
    const SR = getPlugin('SpeechRecognition');
    if (SR && typeof SR.removeAllListeners === 'function') {
      try { await SR.removeAllListeners(); } catch {}
    }
  }

  async function startRecognition({ lang = 'id-ID', onStart, onPartial, onFinal, onError, onEnd }) {
    const SR = getPlugin('SpeechRecognition');
    if (isNative() && SR && typeof SR.start === 'function') {
      try {
        const avail = await SR.available();
        if (!avail?.available) {
          throw new Error('Layanan pengenalan suara Google/Android tidak tersedia di perangkat ini.');
        }

        const perm = await SR.checkPermissions();
        if (perm?.speechRecognition !== 'granted') {
          const req = await SR.requestPermissions();
          if (req?.speechRecognition !== 'granted') {
            throw new Error('Izin mikrofon ditolak. Aktifkan izin Mikrofon di Pengaturan Aplikasi Android.');
          }
        }

        await cleanupNativeSttListeners();
        nativeListening = true;
        let latestText = '';
        let finalized = false;

        const finishOnce = (capturedText) => {
          if (finalized) return;
          finalized = true;
          nativeListening = false;
          cleanupNativeSttListeners();
          const finalClean = String(capturedText || '').trim();
          if (finalClean) {
            if (onFinal) onFinal(finalClean);
          } else {
            if (onEnd) onEnd();
          }
        };

        const partialHandle = await SR.addListener('partialResults', (data) => {
          const hit = Array.isArray(data?.matches) && data.matches[0] ? String(data.matches[0]).trim() : '';
          if (hit) {
            latestText = hit;
            if (onPartial) onPartial(hit);
          }
        });
        nativeCleanupFns.push(partialHandle);

        const stateHandle = await SR.addListener('listeningState', (data) => {
          if (data?.status === 'stopped' && nativeListening) {
            // Brief settle tick to capture final partial callback
            setTimeout(() => finishOnce(latestText), 140);
          }
        });
        nativeCleanupFns.push(stateHandle);

        if (onStart) onStart();
        const res = await SR.start({
          language: lang,
          maxResults: 1,
          partialResults: true,
          popup: false,
        });

        // Some Android versions resolve start() directly with final matches
        if (res && Array.isArray(res.matches) && res.matches[0]) {
          latestText = String(res.matches[0]).trim();
          finishOnce(latestText);
        }
        return true;
      } catch (err) {
        nativeListening = false;
        await cleanupNativeSttListeners();
        if (onError) onError(err?.message || 'Gagal memulai mikrofon Android.');
        return false;
      }
    }

    // Browser / Chrome PWA Fallback
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      const msg = String(lang).startsWith('id')
        ? 'Browser ini belum mendukung Web Speech Recognition. Gunakan APK J.A.R.V.I.S. / Chrome Android atau ketik perintah di bawah, Sir.'
        : 'Web Speech Recognition is unavailable here. Use the J.A.R.V.I.S. APK / Chrome on Android or type below, Sir.';
      if (onError) onError(msg);
      return false;
    }

    try {
      if (webRecognition) { try { webRecognition.abort(); } catch {} }
      webRecognition = new SpeechRec();
      webRecognition.lang = lang;
      webRecognition.interimResults = true;
      webRecognition.continuous = false;
      webRecognition.maxAlternatives = 1;
      let lastInterim = '';
      let emittedFinal = false;

      webRecognition.onstart = () => { if (onStart) onStart(); };
      webRecognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText += t;
          else interim += t;
        }
        if (interim) {
          lastInterim = interim.trim();
          if (onPartial) onPartial(lastInterim);
        }
        if (finalText.trim()) {
          lastInterim = '';
          emittedFinal = true;
          if (onFinal) onFinal(finalText.trim());
        }
      };
      webRecognition.onerror = (event) => {
        const isId = String(lang).startsWith('id');
        const errMap = {
          'not-allowed': isId
            ? 'Izin mikrofon ditolak. Pastikan dibuka via HTTPS dan izinkan mikrofon di Chrome.'
            : 'Microphone permission denied. Ensure HTTPS and allow microphone access.',
          'no-speech': isId
            ? 'Tidak ada suara terdeteksi. Ketuk inti untuk mencoba lagi.'
            : 'No speech detected. Tap the core to retry.',
          network: 'Gangguan jaringan pada layanan pengenalan suara.',
        };
        if (onError) onError(errMap[event.error] || `Audio error: ${event.error}`);
      };
      webRecognition.onend = () => {
        if (!emittedFinal && lastInterim) {
          const captured = lastInterim;
          lastInterim = '';
          emittedFinal = true;
          if (onFinal) onFinal(captured);
        } else if (!emittedFinal) {
          if (onEnd) onEnd();
        }
      };
      webRecognition.start();
      return true;
    } catch (err) {
      if (onError) onError(`Gagal memulai mikrofon: ${err.message}`);
      return false;
    }
  }

  async function stopRecognition() {
    const SR = getPlugin('SpeechRecognition');
    if (isNative() && SR && nativeListening) {
      try { await SR.stop(); } catch {}
      return;
    }
    if (webRecognition) {
      try { webRecognition.stop(); } catch {}
    }
  }

  window.JarvisNative = {
    isNative,
    getPlatformLabel,
    haptic,
    scheduleLocalNotification,
    cancelLocalNotification,
    setAlarm,
    setSystemTimer,
    openIntentUri,
    launchApp,
    loadVoices,
    pickBestVoice,
    cleanTextForSpeech,
    speak,
    stopSpeaking,
    startRecognition,
    stopRecognition,
  };
})();
