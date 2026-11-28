/* J.A.R.V.I.S. Mark II — Modular Skill Engine
 * Provides 8 client-side skills + Gemini 3 Function Calling schemas & dispatcher.
 * Zero eval(), zero backend, CORS-verified free APIs (Open-Meteo, Frankfurter, Wikipedia).
 */
(() => {
  'use strict';

  const MEMORY_KEY = 'jarvis_hud_memory_v1';
  const TASKS_KEY = 'jarvis_hud_tasks_v1';
  const SKILLS_KEY = 'jarvis_hud_skills_v1';

  const DEFAULT_SKILLS = {
    memory: true,
    tasksTimers: true,
    weather: true,
    financeMath: true,
    androidActions: true,
    wikiIntel: true,
    vision: true,
    googleSearch: false, // Paid Tier only on Gemini 3 text models (Free Tier limit = 0 -> HTTP 429)
  };

  const SKILL_CATALOG = [
    {
      id: 'memory',
      name: 'LONG-TERM MEMORY',
      desc: 'Menyimpan fakta, preferensi, dan proyek Anda secara permanen di perangkat.',
    },
    {
      id: 'tasksTimers',
      name: 'TASKS & LIVE TIMERS',
      desc: 'Daftar tugas suara + timer mundur dengan alarm audio & getar Android.',
    },
    {
      id: 'weather',
      name: 'WEATHER & GPS TELEMETRY',
      desc: 'Cuaca real-time kota mana saja atau lokasi GPS Android (Open-Meteo gratis).',
    },
    {
      id: 'financeMath',
      name: 'LIVE FX & CALCULATOR',
      desc: 'Konversi kurs mata uang live (USD/IDR/EUR/JPY) dan kalkulator presisi.',
    },
    {
      id: 'androidActions',
      name: 'ANDROID QUICK LAUNCH',
      desc: 'Kartu peluncur instan untuk Google Maps, WhatsApp, YouTube, dan Clipboard.',
    },
    {
      id: 'wikiIntel',
      name: 'WIKIPEDIA INTEL (GRATIS)',
      desc: 'Ringkasan ensiklopedia live dari Wikipedia Bahasa Indonesia & Inggris.',
    },
    {
      id: 'vision',
      name: 'OPTICAL VISION (CAMERA)',
      desc: 'Foto dokumen, error layar, atau objek lewat kamera Android untuk dianalisis.',
    },
    {
      id: 'googleSearch',
      name: 'GOOGLE SEARCH (PAID TIER)',
      desc: 'Grounding pencarian Google live. Matikan pada Gemini 3 Free Tier agar tidak kena HTTP 429.',
    },
  ];

  const WMO_ID = {
    0: 'Cerah',
    1: 'Cerah berawan',
    2: 'Berawan sebagian',
    3: 'Mendung',
    45: 'Berkabut',
    48: 'Kabut tebal',
    51: 'Gerimis ringan',
    53: 'Gerimis sedang',
    55: 'Gerimis lebat',
    61: 'Hujan ringan',
    63: 'Hujan sedang',
    65: 'Hujan lebat',
    71: 'Salju ringan',
    80: 'Hujan lokal ringan',
    81: 'Hujan lokal sedang',
    82: 'Hujan lokal deras',
    95: 'Badai petir',
    96: 'Badai petir disertai hujan es',
    99: 'Badai petir ekstrem',
  };

  const WMO_EN = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Dense fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Light rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    80: 'Light rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Severe thunderstorm',
  };

  /* -------------------- Storage Helpers -------------------- */
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore quota errors
    }
  }

  let enabledSkills = { ...DEFAULT_SKILLS, ...loadJSON(SKILLS_KEY, {}) };
  let memories = Array.isArray(loadJSON(MEMORY_KEY, [])) ? loadJSON(MEMORY_KEY, []) : [];
  let tasks = Array.isArray(loadJSON(TASKS_KEY, [])) ? loadJSON(TASKS_KEY, []) : [];
  let activeTimers = [];
  let timerCallbacks = { onTick: null, onComplete: null };

  function saveSkills() { saveJSON(SKILLS_KEY, enabledSkills); }
  function saveMemories() { saveJSON(MEMORY_KEY, memories.slice(-60)); }
  function saveTasks() { saveJSON(TASKS_KEY, tasks.slice(-80)); }

  /* -------------------- Safe Recursive-Descent Math Evaluator (Zero eval) -------------------- */
  function safeEvaluateMath(expr) {
    const cleaned = String(expr || '')
      .replace(/,/g, '.')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/\s+/g, '');

    if (!cleaned || cleaned.length > 160) {
      throw new Error('Ekspresi matematika tidak valid atau terlalu panjang.');
    }

    let pos = 0;
    const peek = () => cleaned[pos];
    const consume = () => cleaned[pos++];

    function parseExpression() {
      let val = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = consume();
        const rhs = parseTerm();
        val = op === '+' ? val + rhs : val - rhs;
      }
      return val;
    }

    function parseTerm() {
      let val = parsePower();
      while (peek() === '*' || peek() === '/' || peek() === '%') {
        const op = consume();
        const rhs = parsePower();
        if (op === '*') val *= rhs;
        else if (op === '/') {
          if (rhs === 0) throw new Error('Pembagian dengan nol.');
          val /= rhs;
        } else {
          val %= rhs;
        }
      }
      return val;
    }

    function parsePower() {
      let base = parseUnary();
      if (peek() === '^') {
        consume();
        const exp = parsePower();
        base = Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (peek() === '+') { consume(); return parseUnary(); }
      if (peek() === '-') { consume(); return -parseUnary(); }
      return parsePrimary();
    }

    function parsePrimary() {
      if (peek() === '(') {
        consume();
        const val = parseExpression();
        if (consume() !== ')') throw new Error('Tanda kurung tidak seimbang.');
        return val;
      }

      // Functions & constants
      const fnMatch = cleaned.slice(pos).match(/^(sqrt|abs|round|floor|ceil|sin|cos|tan|log10|ln|pi|e)/i);
      if (fnMatch) {
        const token = fnMatch[1].toLowerCase();
        pos += token.length;
        if (token === 'pi') return Math.PI;
        if (token === 'e') return Math.E;
        if (consume() !== '(') throw new Error(`Fungsi ${token} butuh tanda kurung.`);
        const arg = parseExpression();
        if (consume() !== ')') throw new Error('Tanda kurung fungsi tidak tertutup.');
        switch (token) {
          case 'sqrt': return Math.sqrt(arg);
          case 'abs': return Math.abs(arg);
          case 'round': return Math.round(arg);
          case 'floor': return Math.floor(arg);
          case 'ceil': return Math.ceil(arg);
          case 'sin': return Math.sin(arg);
          case 'cos': return Math.cos(arg);
          case 'tan': return Math.tan(arg);
          case 'log10': return Math.log10(arg);
          case 'ln': return Math.log(arg);
        }
      }

      const numMatch = cleaned.slice(pos).match(/^(\d+(\.\d+)?|\.\d+)/);
      if (!numMatch) throw new Error(`Token tidak dikenali di posisi ${pos}.`);
      pos += numMatch[0].length;
      return parseFloat(numMatch[0]);
    }

    const result = parseExpression();
    if (pos !== cleaned.length) {
      throw new Error(`Karakter berlebih di posisi ${pos}.`);
    }
    if (!Number.isFinite(result)) {
      throw new Error('Hasil perhitungan tidak terbatas (NaN/Infinity).');
    }
    return Math.round(result * 1e10) / 1e10;
  }

  /* -------------------- Live Countdown Timers -------------------- */
  let timerInterval = null;

  function ensureTimerLoop() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
      if (!activeTimers.length) {
        clearInterval(timerInterval);
        timerInterval = null;
        return;
      }
      const now = Date.now();
      const finished = [];
      activeTimers = activeTimers.filter((t) => {
        if (t.endsAt <= now) {
          finished.push(t);
          return false;
        }
        return true;
      });

      if (timerCallbacks.onTick) timerCallbacks.onTick(activeTimers);
      finished.forEach((t) => {
        if (navigator.vibrate) {
          try { navigator.vibrate([260, 120, 260, 120, 420]); } catch {}
        }
        if (timerCallbacks.onComplete) timerCallbacks.onComplete(t);
      });
    }, 500);
  }

  function addTimer(seconds, label) {
    const secs = Math.max(5, Math.min(86400, Math.round(Number(seconds) || 60)));
    const timer = {
      id: `tmr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: (label || 'Timer').trim().slice(0, 40),
      durationSec: secs,
      endsAt: Date.now() + secs * 1000,
    };
    activeTimers.push(timer);
    ensureTimerLoop();
    if (timerCallbacks.onTick) timerCallbacks.onTick(activeTimers);
    return timer;
  }

  function cancelTimer(id) {
    activeTimers = activeTimers.filter((t) => t.id !== id);
    if (timerCallbacks.onTick) timerCallbacks.onTick(activeTimers);
  }

  /* -------------------- External Free CORS APIs -------------------- */
  function getDevicePosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('GPS/Geolocation tidak tersedia di browser ini.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        (err) => reject(new Error(`Izin lokasi gagal: ${err.message}`)),
        { enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 }
      );
    });
  }

  async function fetchWeather(location, lang = 'id-ID') {
    let lat, lon, resolvedName;
    const isId = lang.startsWith('id');
    const cleanLoc = String(location || '').trim();

    if (!cleanLoc || /^(disini|di sini|sekarang|current|here|my location|lokasi saya)$/i.test(cleanLoc)) {
      const coords = await getDevicePosition();
      lat = coords.lat;
      lon = coords.lon;
      resolvedName = isId ? 'Lokasi GPS Anda' : 'Your GPS Location';
    } else {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanLoc)}&count=1&language=${isId ? 'id' : 'en'}`;
      const geoRes = await fetch(geoUrl);
      if (!geoRes.ok) throw new Error(`Geocoding gagal (HTTP ${geoRes.status})`);
      const geoData = await geoRes.json();
      const hit = geoData?.results?.[0];
      if (!hit) throw new Error(`Lokasi "${cleanLoc}" tidak ditemukan.`);
      lat = hit.latitude;
      lon = hit.longitude;
      resolvedName = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
    }

    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`;
    const wxRes = await fetch(wxUrl);
    if (!wxRes.ok) throw new Error(`Open-Meteo gagal (HTTP ${wxRes.status})`);
    const wx = await wxRes.json();
    const cur = wx.current || {};
    const daily = wx.daily || {};
    const wmoMap = isId ? WMO_ID : WMO_EN;
    const condition = wmoMap[cur.weather_code] || `Kode cuaca ${cur.weather_code}`;

    return {
      location: resolvedName,
      temperature_c: cur.temperature_2m,
      feels_like_c: cur.apparent_temperature,
      humidity_pct: cur.relative_humidity_2m,
      wind_kmh: cur.wind_speed_10m,
      condition,
      today_high_c: daily.temperature_2m_max?.[0],
      today_low_c: daily.temperature_2m_min?.[0],
      rain_chance_pct: daily.precipitation_probability_max?.[0],
    };
  }

  async function fetchCurrency(amount, fromCur, toCur) {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error('Jumlah mata uang harus angka positif.');
    }
    const base = String(fromCur || 'USD').trim().toUpperCase().slice(0, 3);
    const target = String(toCur || 'IDR').trim().toUpperCase().slice(0, 3);
    if (base === target) {
      return { amount: amt, from: base, to: target, converted: amt, rate: 1, date: new Date().toISOString().slice(0, 10) };
    }

    const url = `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(target)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Mata uang ${base}/${target} tidak didukung atau layanan sibuk (HTTP ${res.status}).`);
    const data = await res.json();
    const rate = data?.rates?.[target];
    if (!rate) throw new Error(`Kurs ${base} -> ${target} tidak tersedia.`);
    return {
      amount: amt,
      from: base,
      to: target,
      rate,
      converted: Math.round(amt * rate * 100) / 100,
      date: data.date,
    };
  }

  async function fetchWikipedia(topic, lang = 'id-ID') {
    const sub = lang.startsWith('id') ? 'id' : 'en';
    const q = String(topic || '').trim();
    if (!q) throw new Error('Topik pencarian kosong.');

    let title = q;
    try {
      const searchUrl = `https://${sub}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=1&format=json&origin=*`;
      const sRes = await fetch(searchUrl, { headers: { Accept: 'application/json' } });
      if (sRes.ok) {
        const sData = await sRes.json();
        if (sData?.[1]?.[0]) title = sData[1][0];
      }
    } catch {
      // Fallback to direct title lookup below
    }

    const sumUrl = `https://${sub}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
    const res = await fetch(sumUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Artikel "${q}" tidak ditemukan di Wikipedia (${sub}).`);
    const d = await res.json();
    return {
      title: d.title,
      summary: (d.extract || '').slice(0, 650),
      url: d.content_urls?.mobile?.page || d.content_urls?.desktop?.page || '',
    };
  }

  /* -------------------- Gemini Function Declarations Builder -------------------- */
  function getGeminiTools() {
    const declarations = [];

    if (enabledSkills.memory) {
      declarations.push(
        {
          name: 'remember_fact',
          description: 'Simpan fakta penting, preferensi, nama, kebiasaan, atau target pengguna ke memori permanen J.A.R.V.I.S.',
          parameters: {
            type: 'OBJECT',
            properties: {
              fact: { type: 'STRING', description: 'Fakta singkat dan jelas untuk diingat.' },
              category: { type: 'STRING', description: 'Kategori: personal, work, preference, atau project.' },
            },
            required: ['fact'],
          },
        },
        {
          name: 'forget_fact',
          description: 'Hapus fakta tertentu dari memori permanen J.A.R.V.I.S. berdasarkan kata kunci.',
          parameters: {
            type: 'OBJECT',
            properties: {
              keyword: { type: 'STRING', description: 'Kata kunci fakta yang ingin dihapus.' },
            },
            required: ['keyword'],
          },
        }
      );
    }

    if (enabledSkills.tasksTimers) {
      declarations.push(
        {
          name: 'add_task',
          description: 'Tambahkan tugas atau pengingat baru ke daftar tugas pengguna.',
          parameters: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING', description: 'Deskripsi tugas.' },
              priority: { type: 'STRING', description: 'Prioritas: high, normal, atau low.' },
            },
            required: ['title'],
          },
        },
        {
          name: 'complete_task',
          description: 'Tandai tugas selesai berdasarkan kata kunci judulnya.',
          parameters: {
            type: 'OBJECT',
            properties: {
              keyword: { type: 'STRING', description: 'Kata kunci nama tugas yang sudah selesai.' },
            },
            required: ['keyword'],
          },
        },
        {
          name: 'list_tasks',
          description: 'Ambil daftar tugas aktif yang belum selesai milik pengguna.',
          parameters: { type: 'OBJECT', properties: {} },
        },
        {
          name: 'set_timer',
          description: 'Pasang timer hitung mundur live di HP Android dengan alarm audio dan getar.',
          parameters: {
            type: 'OBJECT',
            properties: {
              seconds: { type: 'NUMBER', description: 'Durasi timer dalam detik (mis. 5 menit = 300).' },
              label: { type: 'STRING', description: 'Nama/label timer singkat.' },
            },
            required: ['seconds'],
          },
        }
      );
    }

    if (enabledSkills.weather) {
      declarations.push({
        name: 'get_weather',
        description: 'Cek cuaca real-time hari ini (suhu, kondisi, kelembapan, peluang hujan) untuk suatu kota atau lokasi GPS Android saat ini.',
        parameters: {
          type: 'OBJECT',
          properties: {
            location: { type: 'STRING', description: 'Nama kota (mis. Jakarta, Bandung) atau "current" untuk GPS perangkat.' },
          },
          required: ['location'],
        },
      });
    }

    if (enabledSkills.financeMath) {
      declarations.push(
        {
          name: 'convert_currency',
          description: 'Konversi kurs mata uang secara real-time (mis. USD ke IDR, EUR ke IDR, JPY ke IDR).',
          parameters: {
            type: 'OBJECT',
            properties: {
              amount: { type: 'NUMBER', description: 'Nominal uang yang akan dikonversi.' },
              from_currency: { type: 'STRING', description: 'Kode mata uang asal 3 huruf ISO (mis. USD, EUR, SGD).' },
              to_currency: { type: 'STRING', description: 'Kode mata uang tujuan 3 huruf ISO (mis. IDR, USD).' },
            },
            required: ['amount', 'from_currency', 'to_currency'],
          },
        },
        {
          name: 'calculate_math',
          description: 'Hitung ekspresi matematika secara deterministik dan presisi (mendukung + - * / ^ % () sqrt round sin cos).',
          parameters: {
            type: 'OBJECT',
            properties: {
              expression: { type: 'STRING', description: 'Ekspresi matematika, mis. "(250000 * 1.11) / 3".' },
            },
            required: ['expression'],
          },
        }
      );
    }

    if (enabledSkills.androidActions) {
      declarations.push(
        {
          name: 'open_maps',
          description: 'Siapkan tombol peluncur Google Maps Android untuk navigasi atau mencari lokasi.',
          parameters: {
            type: 'OBJECT',
            properties: {
              destination: { type: 'STRING', description: 'Tujuan atau alamat yang dicari di Google Maps.' },
              navigate: { type: 'BOOLEAN', description: 'True untuk langsung mode rute/navigasi, false untuk pencarian lokasi.' },
            },
            required: ['destination'],
          },
        },
        {
          name: 'compose_whatsapp',
          description: 'Siapkan tombol peluncur WhatsApp Android berisi draf pesan siap kirim.',
          parameters: {
            type: 'OBJECT',
            properties: {
              phone: { type: 'STRING', description: 'Nomor WA format internasional tanpa tanda +, mis. 6281234567890 (opsional).' },
              message: { type: 'STRING', description: 'Isi draf pesan WhatsApp.' },
            },
            required: ['message'],
          },
        },
        {
          name: 'open_app_search',
          description: 'Siapkan tombol cepat untuk membuka pencarian di YouTube, Google, atau Spotify pada Android.',
          parameters: {
            type: 'OBJECT',
            properties: {
              platform: { type: 'STRING', description: 'youtube, google, atau spotify.' },
              query: { type: 'STRING', description: 'Kata kunci pencarian.' },
            },
            required: ['platform', 'query'],
          },
        },
        {
          name: 'copy_to_clipboard',
          description: 'Salin teks penting ke clipboard HP Android pengguna.',
          parameters: {
            type: 'OBJECT',
            properties: {
              text: { type: 'STRING', description: 'Teks yang akan disalin.' },
            },
            required: ['text'],
          },
        }
      );
    }

    if (enabledSkills.wikiIntel) {
      declarations.push({
        name: 'lookup_wikipedia',
        description: 'Cari ringkasan faktual ensiklopedia dari Wikipedia (Bahasa Indonesia atau Inggris) secara langsung.',
        parameters: {
          type: 'OBJECT',
          properties: {
            topic: { type: 'STRING', description: 'Topik atau tokoh yang dicari.' },
          },
          required: ['topic'],
        },
      });
    }

    const tools = [];
    if (enabledSkills.googleSearch) {
      tools.push({ googleSearch: {} });
    }
    if (declarations.length) {
      tools.push({ functionDeclarations: declarations });
    }
    return tools;
  }

  /* -------------------- Tool Execution Dispatcher -------------------- */
  async function executeTool(name, args = {}, context = {}) {
    const lang = context.lang || 'id-ID';
    const actions = [];

    switch (name) {
      case 'remember_fact': {
        const fact = String(args.fact || '').trim();
        if (!fact) return { result: { ok: false, error: 'Fakta kosong.' }, actions };
        const entry = {
          id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          fact,
          category: String(args.category || 'general').toLowerCase(),
          ts: Date.now(),
        };
        memories.push(entry);
        saveMemories();
        return { result: { ok: true, saved: entry.fact, total_memories: memories.length }, actions };
      }

      case 'forget_fact': {
        const kw = String(args.keyword || '').trim().toLowerCase();
        const before = memories.length;
        memories = memories.filter((m) => !m.fact.toLowerCase().includes(kw));
        saveMemories();
        return { result: { ok: true, removed_count: before - memories.length, remaining: memories.length }, actions };
      }

      case 'add_task': {
        const title = String(args.title || '').trim();
        if (!title) return { result: { ok: false, error: 'Judul tugas kosong.' }, actions };
        const task = {
          id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          title,
          priority: ['high', 'normal', 'low'].includes(args.priority) ? args.priority : 'normal',
          done: false,
          ts: Date.now(),
        };
        tasks.unshift(task);
        saveTasks();
        return { result: { ok: true, task, open_tasks: tasks.filter((t) => !t.done).length }, actions };
      }

      case 'complete_task': {
        const kw = String(args.keyword || '').trim().toLowerCase();
        const hit = tasks.find((t) => !t.done && t.title.toLowerCase().includes(kw));
        if (!hit) return { result: { ok: false, error: `Tidak ditemukan tugas aktif dengan kata "${kw}".` }, actions };
        hit.done = true;
        saveTasks();
        return { result: { ok: true, completed: hit.title, remaining_open: tasks.filter((t) => !t.done).length }, actions };
      }

      case 'list_tasks': {
        const open = tasks.filter((t) => !t.done).map((t) => ({ title: t.title, priority: t.priority }));
        return { result: { ok: true, open_count: open.length, tasks: open }, actions };
      }

      case 'set_timer': {
        const timer = addTimer(args.seconds, args.label);
        return {
          result: { ok: true, label: timer.label, seconds: timer.durationSec, ends_at: new Date(timer.endsAt).toLocaleTimeString() },
          actions,
        };
      }

      case 'get_weather': {
        try {
          const wx = await fetchWeather(args.location, lang);
          return { result: { ok: true, ...wx }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'convert_currency': {
        try {
          const fx = await fetchCurrency(args.amount, args.from_currency, args.to_currency);
          return { result: { ok: true, ...fx }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'calculate_math': {
        try {
          const value = safeEvaluateMath(args.expression);
          return { result: { ok: true, expression: args.expression, value }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'open_maps': {
        const dest = String(args.destination || '').trim();
        const url = args.navigate
          ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}`;
        actions.push({ label: `BUKA GOOGLE MAPS: ${dest.toUpperCase().slice(0, 28)}`, url, kind: 'link' });
        return { result: { ok: true, action_card_ready: true, destination: dest }, actions };
      }

      case 'compose_whatsapp': {
        const phone = String(args.phone || '').replace(/[^\d]/g, '');
        const msg = String(args.message || '').trim();
        const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
        const url = `${base}?text=${encodeURIComponent(msg)}`;
        actions.push({ label: phone ? `KIRIM WHATSAPP (${phone})` : 'BUKA DRAF WHATSAPP', url, kind: 'link' });
        return { result: { ok: true, action_card_ready: true, phone: phone || 'pilih kontak di WA' }, actions };
      }

      case 'open_app_search': {
        const plat = String(args.platform || 'google').toLowerCase();
        const q = String(args.query || '').trim();
        let url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
        let label = `CARI DI GOOGLE: ${q.slice(0, 26)}`;
        if (plat === 'youtube') {
          url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
          label = `BUKA YOUTUBE: ${q.slice(0, 26)}`;
        } else if (plat === 'spotify') {
          url = `https://open.spotify.com/search/${encodeURIComponent(q)}`;
          label = `BUKA SPOTIFY: ${q.slice(0, 26)}`;
        }
        actions.push({ label: label.toUpperCase(), url, kind: 'link' });
        return { result: { ok: true, action_card_ready: true, platform: plat, query: q }, actions };
      }

      case 'copy_to_clipboard': {
        const txt = String(args.text || '');
        let copiedNow = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(txt);
            copiedNow = true;
          }
        } catch {
          copiedNow = false;
        }
        actions.push({ label: copiedNow ? 'TERSALIN (SALIN ULANG)' : 'SALIN KE CLIPBOARD', copyText: txt, kind: 'copy' });
        return { result: { ok: true, copied_automatically: copiedNow }, actions };
      }

      case 'lookup_wikipedia': {
        try {
          const wiki = await fetchWikipedia(args.topic, lang);
          if (wiki.url) {
            actions.push({ label: `WIKIPEDIA: ${wiki.title.toUpperCase().slice(0, 26)}`, url: wiki.url, kind: 'link' });
          }
          return { result: { ok: true, ...wiki }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      default:
        return { result: { ok: false, error: `Skill "${name}" tidak terdaftar.` }, actions };
    }
  }

  /* -------------------- Demo-Mode Smart Local Skill Router (Works Even Without API Key!) -------------------- */
  async function tryDemoSkill(rawText, config) {
    const text = String(rawText || '').replace(/^(?:hey\s+|hai\s+)?(?:jarvis|servis|jarpis|jafis)[,\s]+/i, '').trim();
    const low = text.toLowerCase();
    const addr = config.address || 'Sir';
    const isId = (config.lang || 'id-ID').startsWith('id');

    // Timer
    const tmrMatch = low.match(/(?:timer|hitung mundur|alarm)\s+(\d+)\s*(detik|menit|jam|seconds?|sec|minutes?|min|hours?)/i);
    if (tmrMatch && enabledSkills.tasksTimers) {
      const val = parseInt(tmrMatch[1], 10);
      const unit = tmrMatch[2].toLowerCase();
      const mult = /^(jam|hour)/.test(unit) ? 3600 : /^(menit|min)/.test(unit) ? 60 : 1;
      const lbl = text.replace(tmrMatch[0], '').replace(/^(pasang|set|buat|jarvis|untuk)\s*/gi, '').trim() || 'Timer HUD';
      const out = await executeTool('set_timer', { seconds: val * mult, label: lbl }, config);
      return {
        toolTrace: [`set_timer (${val} ${unit})`],
        actions: out.actions,
        reply: isId
          ? `Timer ${val} ${unit} untuk "${lbl}" sudah berjalan, ${addr}. Saya akan memberi sinyal audio dan getar saat selesai.`
          : `Timer set for ${val} ${unit} (${lbl}), ${addr}. I will alert you upon completion.`,
      };
    }

    // Add task
    const taskMatch = text.match(/(?:tambah(?:kan)?\s+tugas|catat\s+tugas|add\s+task|ingatkan\s+saya\s+untuk)\s+(.+)/i);
    if (taskMatch && enabledSkills.tasksTimers) {
      const title = taskMatch[1].trim();
      const out = await executeTool('add_task', { title, priority: 'normal' }, config);
      return {
        toolTrace: ['add_task'],
        actions: out.actions,
        reply: isId
          ? `Tugas "${title}" telah dicatat ke Vault, ${addr}. Total tugas aktif saat ini: ${out.result.open_tasks}.`
          : `Task "${title}" logged to your Vault, ${addr}. Active open tasks: ${out.result.open_tasks}.`,
      };
    }

    // Remember fact
    const memMatch = text.match(/(?:ingat(?:kan)?\s+bahwa|ingat\s+saya|remember\s+that|remember)\s+(.+)/i);
    if (memMatch && enabledSkills.memory) {
      const fact = memMatch[1].trim();
      const out = await executeTool('remember_fact', { fact, category: 'personal' }, config);
      return {
        toolTrace: ['remember_fact'],
        actions: out.actions,
        reply: isId
          ? `Tersimpan di memori permanen, ${addr}: "${fact}".`
          : `Committed to long-term memory, ${addr}: "${fact}".`,
      };
    }

    // Weather
    const wxCityMatch = text.match(/(?:cuaca|weather)\s+(?:di|in|at|kota)\s+([a-zA-Z\s]{2,30})/i);
    if ((wxCityMatch || /\b(cuaca|weather)\b/i.test(low)) && enabledSkills.weather) {
      const loc = wxCityMatch
        ? wxCityMatch[1].replace(/\b(hari ini|sekarang|besok|gimana|bagaimana|today|now)\b/gi, '').trim()
        : 'current';
      const out = await executeTool('get_weather', { location: loc || 'current' }, config);
      if (out.result.ok) {
        const w = out.result;
        return {
          toolTrace: [`get_weather (${w.location})`],
          actions: out.actions,
          reply: isId
            ? `Cuaca di ${w.location}: ${w.condition}, suhu ${w.temperature_c}°C (terasa ${w.feels_like_c}°C), kelembapan ${w.humidity_pct}%, peluang hujan ${w.rain_chance_pct ?? 0}%, ${addr}.`
            : `Weather in ${w.location}: ${w.condition}, ${w.temperature_c}°C (feels like ${w.feels_like_c}°C), humidity ${w.humidity_pct}%, rain probability ${w.rain_chance_pct ?? 0}%, ${addr}.`,
        };
      }
      return { toolTrace: ['get_weather (err)'], actions: [], reply: `Gagal mengambil data cuaca, ${addr}: ${out.result.error}` };
    }

    // Currency
    const fxMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(usd|idr|eur|jpy|sgd|myr|gbp|aud|dolar|dollar|euro|yen)\s*(?:ke|to|dalam|berapa|=)\s*(usd|idr|eur|jpy|sgd|myr|gbp|aud|rupiah)/i);
    if (fxMatch && enabledSkills.financeMath) {
      const norm = (c) => ({ dolar: 'USD', dollar: 'USD', euro: 'EUR', yen: 'JPY', rupiah: 'IDR' }[c.toLowerCase()] || c.toUpperCase());
      const amt = parseFloat(fxMatch[1].replace(',', '.'));
      const from = norm(fxMatch[2]);
      const to = norm(fxMatch[3]);
      const out = await executeTool('convert_currency', { amount: amt, from_currency: from, to_currency: to }, config);
      if (out.result.ok) {
        const r = out.result;
        const formatted = r.converted.toLocaleString(isId ? 'id-ID' : 'en-US');
        return {
          toolTrace: [`convert_currency (${from}->${to})`],
          actions: out.actions,
          reply: isId
            ? `${amt} ${from} setara dengan ${formatted} ${to} berdasarkan kurs acuan ${r.date} (1 ${from} = ${r.rate} ${to}), ${addr}.`
            : `${amt} ${from} equals ${formatted} ${to} at the ${r.date} reference rate (1 ${from} = ${r.rate} ${to}), ${addr}.`,
        };
      }
      return { toolTrace: ['convert_currency (err)'], actions: [], reply: `Gagal mengambil kurs: ${out.result.error}` };
    }

    // Math calculator
    const mathMatch = text.match(/(?:hitung|calculate|berapa)\s+([0-9+\-*/^%().\s×÷]{3,})/i);
    if (mathMatch && enabledSkills.financeMath) {
      const expr = mathMatch[1].trim();
      const out = await executeTool('calculate_math', { expression: expr }, config);
      if (out.result.ok) {
        return {
          toolTrace: ['calculate_math'],
          actions: out.actions,
          reply: isId
            ? `Hasil dari ${expr} adalah ${out.result.value.toLocaleString('id-ID')}, ${addr}.`
            : `${expr} equals ${out.result.value}, ${addr}.`,
        };
      }
    }

    // Maps Android quick launch
    const mapsMatch = text.match(/(?:rute ke|arahkan ke|buka maps|navigate to|directions to)\s+(.+)/i);
    if (mapsMatch && enabledSkills.androidActions) {
      const dest = mapsMatch[1].trim();
      const out = await executeTool('open_maps', { destination: dest, navigate: true }, config);
      return {
        toolTrace: ['open_maps'],
        actions: out.actions,
        reply: isId
          ? `Rute Google Maps menuju ${dest} siap diluncurkan, ${addr}. Ketuk tombol di bawah.`
          : `Google Maps navigation to ${dest} is ready, ${addr}. Tap the launcher below.`,
      };
    }

    // YouTube quick launch
    const ytMatch = text.match(/(?:cari di youtube|buka youtube|youtube)\s+(.+)/i);
    if (ytMatch && enabledSkills.androidActions) {
      const q = ytMatch[1].trim();
      const out = await executeTool('open_app_search', { platform: 'youtube', query: q }, config);
      return {
        toolTrace: ['open_app_search (youtube)'],
        actions: out.actions,
        reply: isId
          ? `Pencarian YouTube untuk "${q}" siap dibuka, ${addr}.`
          : `YouTube search for "${q}" is ready, ${addr}.`,
      };
    }

    return null;
  }

  /* -------------------- Memory & Tasks Context Summary for System Prompt -------------------- */
  function getVaultContextSummary() {
    const lines = [];
    if (enabledSkills.memory && memories.length) {
      const memText = memories.slice(-15).map((m) => `- [${m.category}] ${m.fact}`).join('\n');
      lines.push(`MEMORI PERMANEN PENGGUNA:\n${memText}`);
    }
    if (enabledSkills.tasksTimers) {
      const openTasks = tasks.filter((t) => !t.done).slice(0, 10);
      if (openTasks.length) {
        lines.push(`TUGAS AKTIF (${openTasks.length}):\n${openTasks.map((t) => `- [${t.priority}] ${t.title}`).join('\n')}`);
      }
      if (activeTimers.length) {
        const now = Date.now();
        const tText = activeTimers.map((t) => `- ${t.label}: sisa ${Math.max(0, Math.ceil((t.endsAt - now) / 1000))} detik`).join('\n');
        lines.push(`TIMER AKTIF:\n${tText}`);
      }
    }
    return lines.join('\n\n');
  }

  /* -------------------- Public API on window.JarvisSkills -------------------- */
  window.JarvisSkills = {
    catalog: SKILL_CATALOG,
    getEnabled: () => ({ ...enabledSkills }),
    setSkillEnabled: (id, val) => {
      enabledSkills[id] = Boolean(val);
      saveSkills();
    },
    getMemories: () => [...memories],
    addMemoryManual: (fact, category = 'personal') => {
      memories.push({ id: `mem_${Date.now()}`, fact, category, ts: Date.now() });
      saveMemories();
    },
    deleteMemory: (id) => {
      memories = memories.filter((m) => m.id !== id);
      saveMemories();
    },
    getTasks: () => [...tasks],
    addTaskManual: (title, priority = 'normal') => {
      tasks.unshift({ id: `tsk_${Date.now()}`, title, priority, done: false, ts: Date.now() });
      saveTasks();
    },
    toggleTask: (id) => {
      const t = tasks.find((x) => x.id === id);
      if (t) { t.done = !t.done; saveTasks(); }
    },
    deleteTask: (id) => {
      tasks = tasks.filter((x) => x.id !== id);
      saveTasks();
    },
    getTimers: () => [...activeTimers],
    cancelTimer,
    onTimerEvents: (onTick, onComplete) => {
      timerCallbacks = { onTick, onComplete };
    },
    getGeminiTools,
    executeTool,
    tryDemoSkill,
    getVaultContextSummary,
  };
})();
