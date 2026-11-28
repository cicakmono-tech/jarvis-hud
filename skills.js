/* J.A.R.V.I.S. Mark III — Modular Skill Engine (9-Skill Suite)
 * Aligned with custom skills: jarvis-core, jarvis-youtube, jarvis-automation,
 * jarvis-calculator, jarvis-daily-assistant, jarvis-translator,
 * jarvis-research-summary, jarvis-smart-control, jarvis-voice-apk.
 * Zero eval(), zero backend required, CORS-verified free APIs + Android Native bridge support.
 */
(() => {
  'use strict';

  const MEMORY_KEY = 'jarvis_hud_memory_v1';
  const TASKS_KEY = 'jarvis_hud_tasks_v1';
  const SKILLS_KEY = 'jarvis_hud_skills_v1';
  const NOTES_KEY = 'jarvis_hud_notes_v1';
  const REMINDERS_KEY = 'jarvis_hud_reminders_v1';
  const CALC_KEY = 'jarvis_hud_calc_v1';
  const INTEGRATIONS_KEY = 'jarvis_hud_integrations_v1';

  const DEFAULT_SKILLS = {
    memory: true,
    tasksTimers: true,
    weather: true,
    financeMath: true,
    translator: true,
    androidActions: true,
    automation: true,
    wikiIntel: true,
    vision: true,
    googleSearch: false, // Paid Tier only on Gemini 3 text models (Free Tier limit = 0 -> HTTP 429)
  };

  const DEFAULT_INTEGRATIONS = {
    haUrl: '',
    haToken: '',
    n8nWebhookUrl: '',
    n8nToken: '',
    macrodroidDeviceId: '',
    homeAddress: '',
  };

  const SKILL_CATALOG = [
    {
      id: 'memory',
      name: 'LONG-TERM MEMORY',
      desc: 'Menyimpan fakta, preferensi, dan proyek Anda secara permanen di perangkat.',
    },
    {
      id: 'tasksTimers',
      name: 'DAILY ASSISTANT (ALARM/TIMER/TUGAS)',
      desc: 'Alarm Android native, timer live, pengingat, catatan suara, to-do, dan briefing harian.',
    },
    {
      id: 'weather',
      name: 'WEATHER & GPS TELEMETRY',
      desc: 'Cuaca real-time kota mana saja atau lokasi GPS Android (Open-Meteo gratis).',
    },
    {
      id: 'financeMath',
      name: 'CONVERSATIONAL CALCULATOR & FX',
      desc: 'Kalkulator bersambung (ingat ANS), diskon bertingkat, split bill, cicilan, satuan, zona waktu, tanggal & kurs live.',
    },
    {
      id: 'translator',
      name: 'TRANSLATOR, PELAFALAN & DIKTE',
      desc: 'Penerjemah multi-bahasa + tombol aksen TTS target + dikte draf pesan/email.',
    },
    {
      id: 'androidActions',
      name: 'YOUTUBE & ANDROID CONTROL',
      desc: 'Intent YouTube native, buka aplikasi Android, Google Maps navigasi, serta draf WA/SMS/Telepon berkonfirmasi.',
    },
    {
      id: 'automation',
      name: 'ROUTINES, WEBHOOKS & SMART HOME',
      desc: 'Mode Pagi/Kerja/Pulang/Tidur, webhook n8n/MacroDroid, dan kendali Home Assistant.',
    },
    {
      id: 'wikiIntel',
      name: 'RESEARCH & WIKIPEDIA INTEL',
      desc: 'Ringkasan ensiklopedia & riset faktual siap-suara dari Wikipedia ID/EN gratis.',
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

  const BUILTIN_ROUTINES = [
    {
      id: 'mode_pagi',
      name: 'MORNING PROTOCOL',
      desc: 'Briefing harian (waktu, tugas prioritas, pengingat) + pemicu webhook pagi jika tersedia.',
    },
    {
      id: 'mode_kerja',
      name: 'DEEP WORK PROTOCOL',
      desc: 'Timer fokus 50 menit + peluncur musik fokus YouTube + webhook kerja jika tersedia.',
    },
    {
      id: 'mode_pulang',
      name: 'COMMUTE PROTOCOL',
      desc: 'Navigasi Google Maps tujuan pulang + pemicu webhook pulang jika tersedia.',
    },
    {
      id: 'mode_tidur',
      name: 'NIGHT PROTOCOL',
      desc: 'Siapkan alarm 06:00 pagi + pemicu webhook malam / lampu tidur jika tersedia.',
    },
  ];

  const ANDROID_APP_MAP = {
    whatsapp: { pkg: 'com.whatsapp', url: 'https://wa.me/', label: 'WHATSAPP' },
    wa: { pkg: 'com.whatsapp', url: 'https://wa.me/', label: 'WHATSAPP' },
    youtube: { pkg: 'com.google.android.youtube', url: 'https://www.youtube.com', label: 'YOUTUBE' },
    spotify: { pkg: 'com.spotify.music', url: 'https://open.spotify.com', label: 'SPOTIFY' },
    maps: { pkg: 'com.google.android.apps.maps', url: 'https://maps.google.com', label: 'GOOGLE MAPS' },
    'google maps': { pkg: 'com.google.android.apps.maps', url: 'https://maps.google.com', label: 'GOOGLE MAPS' },
    instagram: { pkg: 'com.instagram.android', url: 'https://www.instagram.com', label: 'INSTAGRAM' },
    ig: { pkg: 'com.instagram.android', url: 'https://www.instagram.com', label: 'INSTAGRAM' },
    telegram: { pkg: 'org.telegram.messenger', url: 'https://t.me', label: 'TELEGRAM' },
    gmail: { pkg: 'com.google.android.gm', url: 'mailto:', label: 'GMAIL' },
    chrome: { pkg: 'com.android.chrome', url: 'https://www.google.com', label: 'CHROME' },
    calendar: { pkg: 'com.google.android.calendar', url: 'https://calendar.google.com', label: 'KALENDER' },
    kalender: { pkg: 'com.google.android.calendar', url: 'https://calendar.google.com', label: 'KALENDER' },
    clock: { pkg: 'com.google.android.deskclock', url: '', label: 'JAM / ALARM' },
    jam: { pkg: 'com.google.android.deskclock', url: '', label: 'JAM / ALARM' },
    settings: { pkg: 'com.android.settings', url: '', label: 'PENGATURAN ANDROID' },
    pengaturan: { pkg: 'com.android.settings', url: '', label: 'PENGATURAN ANDROID' },
  };

  const TIMEZONE_MAP = {
    WIB: { iana: 'Asia/Jakarta', label: 'WIB (UTC+7)' },
    WITA: { iana: 'Asia/Makassar', label: 'WITA (UTC+8)' },
    WIT: { iana: 'Asia/Jayapura', label: 'WIT (UTC+9)' },
    JAKARTA: { iana: 'Asia/Jakarta', label: 'WIB (UTC+7)' },
    SGT: { iana: 'Asia/Singapore', label: 'SGT (UTC+8)' },
    SINGAPORE: { iana: 'Asia/Singapore', label: 'SGT (UTC+8)' },
    MYT: { iana: 'Asia/Kuala_Lumpur', label: 'MYT (UTC+8)' },
    JST: { iana: 'Asia/Tokyo', label: 'JST (UTC+9)' },
    TOKYO: { iana: 'Asia/Tokyo', label: 'JST (UTC+9)' },
    KST: { iana: 'Asia/Seoul', label: 'KST (UTC+9)' },
    SEOUL: { iana: 'Asia/Seoul', label: 'KST (UTC+9)' },
    CST: { iana: 'Asia/Shanghai', label: 'CST (UTC+8)' },
    IST: { iana: 'Asia/Kolkata', label: 'IST (UTC+5:30)' },
    UTC: { iana: 'UTC', label: 'UTC' },
    GMT: { iana: 'Europe/London', label: 'London (GMT/BST)' },
    LONDON: { iana: 'Europe/London', label: 'London (GMT/BST)' },
    BST: { iana: 'Europe/London', label: 'London (GMT/BST)' },
    CET: { iana: 'Europe/Berlin', label: 'CET/CEST' },
    EST: { iana: 'America/New_York', label: 'New York (ET)' },
    EDT: { iana: 'America/New_York', label: 'New York (ET)' },
    NEWYORK: { iana: 'America/New_York', label: 'New York (ET)' },
    PST: { iana: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
    PDT: { iana: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
    AEST: { iana: 'Australia/Sydney', label: 'Sydney (AET)' },
  };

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
  let notes = Array.isArray(loadJSON(NOTES_KEY, [])) ? loadJSON(NOTES_KEY, []) : [];
  let reminders = Array.isArray(loadJSON(REMINDERS_KEY, [])) ? loadJSON(REMINDERS_KEY, []) : [];
  let calcState = {
    lastResult: null,
    lastUnit: '',
    lastExpr: '',
    history: [],
    ...loadJSON(CALC_KEY, {}),
  };
  let integrations = { ...DEFAULT_INTEGRATIONS, ...loadJSON(INTEGRATIONS_KEY, {}) };

  let activeTimers = [];
  let timerCallbacks = { onTick: null, onComplete: null };
  let reminderCallbacks = { onTrigger: null };

  function saveSkills() { saveJSON(SKILLS_KEY, enabledSkills); }
  function saveMemories() { saveJSON(MEMORY_KEY, memories.slice(-60)); }
  function saveTasks() { saveJSON(TASKS_KEY, tasks.slice(-80)); }
  function saveNotes() { saveJSON(NOTES_KEY, notes.slice(-80)); }
  function saveReminders() { saveJSON(REMINDERS_KEY, reminders.slice(-40)); }
  function saveCalcState() { saveJSON(CALC_KEY, { ...calcState, history: (calcState.history || []).slice(-12) }); }
  function saveIntegrations() { saveJSON(INTEGRATIONS_KEY, integrations); }

  function recordCalcResult(value, expr, unit = '') {
    if (!Number.isFinite(value)) return;
    calcState.lastResult = value;
    calcState.lastUnit = unit;
    calcState.lastExpr = String(expr || '').slice(0, 100);
    calcState.history = [...(calcState.history || []), { value, expr: calcState.lastExpr, unit, ts: Date.now() }].slice(-12);
    saveCalcState();
  }

  /* -------------------- Safe Recursive-Descent Math Evaluator (Zero eval) -------------------- */
  function safeEvaluateMath(expr, ansValue = calcState.lastResult) {
    let raw = String(expr || '').trim();
    if (!raw) throw new Error('Ekspresi matematika kosong.');

    // Support conversational prefix follow-up: "+ 50000", "* 3", "/ 4"
    if (/^[+\-*/^%×÷]/.test(raw) && ansValue !== null && Number.isFinite(ansValue)) {
      raw = `(${ansValue})${raw}`;
    }

    // Substitute ANS / hasil sebelumnya
    if (/\b(ans|hasil)\b/i.test(raw)) {
      if (ansValue === null || !Number.isFinite(ansValue)) {
        throw new Error('Belum ada hasil perhitungan sebelumnya (ANS kosong).');
      }
      raw = raw.replace(/\b(ans|hasil)\b/gi, `(${ansValue})`);
    }

    const cleaned = raw
      .replace(/,/g, '.')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/\s+/g, '');

    if (!cleaned || cleaned.length > 200) {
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

  /* -------------------- Financial, Unit, Timezone & Date Calculators -------------------- */
  function calculateDiscount(originalPrice, discounts = []) {
    const price = Number(originalPrice);
    if (!Number.isFinite(price) || price <= 0) throw new Error('Harga awal harus lebih dari 0.');
    const list = (Array.isArray(discounts) ? discounts : [discounts])
      .map((d) => Number(d))
      .filter((d) => Number.isFinite(d) && d >= 0 && d <= 100);
    if (!list.length) throw new Error('Persentase diskon tidak valid.');

    let current = price;
    const steps = [];
    for (const pct of list) {
      const cut = current * (pct / 100);
      current -= cut;
      steps.push({ discount_pct: pct, cut: Math.round(cut * 100) / 100, remaining: Math.round(current * 100) / 100 });
    }
    const finalPrice = Math.round(current * 100) / 100;
    const totalSavings = Math.round((price - finalPrice) * 100) / 100;
    const effectiveDiscountPct = Math.round(((totalSavings / price) * 100) * 100) / 100;
    recordCalcResult(finalPrice, `${price} - ${list.join('% - ')}%`, 'IDR');
    return {
      original_price: price,
      discounts: list,
      final_price: finalPrice,
      total_savings: totalSavings,
      effective_discount_pct: effectiveDiscountPct,
      steps,
    };
  }

  function calculateSplitBill(subtotal, servicePct = 0, taxPct = 10, people = 1, roundTo = 0) {
    const sub = Number(subtotal);
    const svc = Math.max(0, Number(servicePct) || 0);
    const tax = Math.max(0, Number(taxPct) || 0);
    const n = Math.max(1, Math.round(Number(people) || 1));
    const roundStep = Math.max(0, Number(roundTo) || 0);
    if (!Number.isFinite(sub) || sub <= 0) throw new Error('Subtotal tagihan harus lebih dari 0.');

    const serviceAmount = Math.round(sub * (svc / 100) * 100) / 100;
    const taxableBase = sub + serviceAmount;
    const taxAmount = Math.round(taxableBase * (tax / 100) * 100) / 100;
    const grandTotal = Math.round((taxableBase + taxAmount) * 100) / 100;
    const perPersonExact = Math.round((grandTotal / n) * 100) / 100;
    const perPersonRounded = roundStep > 0 ? Math.ceil(perPersonExact / roundStep) * roundStep : perPersonExact;

    recordCalcResult(perPersonRounded, `split_bill(${sub}, svc:${svc}%, tax:${tax}%, n:${n})`, 'IDR');
    return {
      subtotal: sub,
      service_pct: svc,
      service_amount: serviceAmount,
      tax_pct: tax,
      tax_amount: taxAmount,
      grand_total: grandTotal,
      people: n,
      per_person_exact: perPersonExact,
      per_person_rounded: perPersonRounded,
    };
  }

  function calculateInstallment(principal, annualRatePct, months, method = 'annuity') {
    const P = Number(principal);
    const rateYr = Math.max(0, Number(annualRatePct) || 0);
    const n = Math.max(1, Math.round(Number(months) || 1));
    const mode = String(method || 'annuity').toLowerCase() === 'flat' ? 'flat' : 'annuity';
    if (!Number.isFinite(P) || P <= 0) throw new Error('Pokok pinjaman harus lebih dari 0.');

    let monthly;
    if (rateYr === 0) {
      monthly = P / n;
    } else if (mode === 'flat') {
      const rMonth = (rateYr / 100) / 12;
      monthly = (P / n) + (P * rMonth);
    } else {
      const r = (rateYr / 100) / 12;
      const factor = Math.pow(1 + r, n);
      monthly = P * ((r * factor) / (factor - 1));
    }
    const monthlyPayment = Math.round(monthly * 100) / 100;
    const totalPayment = Math.round(monthlyPayment * n * 100) / 100;
    const totalInterest = Math.round((totalPayment - P) * 100) / 100;

    recordCalcResult(monthlyPayment, `cicilan(${P}, ${rateYr}%, ${n}bln, ${mode})`, 'IDR');
    return {
      principal: P,
      annual_rate_pct: rateYr,
      months: n,
      method: mode,
      monthly_payment: monthlyPayment,
      total_payment: totalPayment,
      total_interest: totalInterest,
    };
  }

  function convertUnits(value, fromUnit, toUnit) {
    const val = Number(value);
    if (!Number.isFinite(val)) throw new Error('Nilai satuan tidak valid.');
    const norm = (u) => String(u || '').trim().toLowerCase()
      .replace(/°/g, '')
      .replace(/\/s$/i, 's')
      .replace(/\/jam|\/h/i, 'h')
      .replace(/\s+/g, '');
    const from = norm(fromUnit);
    const to = norm(toUnit);

    // Temperature
    const tempAliases = { c: 'c', celcius: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };
    if (tempAliases[from] && tempAliases[to]) {
      const fT = tempAliases[from];
      const tT = tempAliases[to];
      let cVal = fT === 'c' ? val : fT === 'f' ? (val - 32) * (5 / 9) : val - 273.15;
      let out = tT === 'c' ? cVal : tT === 'f' ? (cVal * 9) / 5 + 32 : cVal + 273.15;
      out = Math.round(out * 1000) / 1000;
      recordCalcResult(out, `${val} ${from} -> ${to}`, tT.toUpperCase());
      return { value: val, from: fT.toUpperCase(), to: tT.toUpperCase(), converted: out };
    }

    const categories = [
      { // Length (base: meter)
        mm: 0.001, cm: 0.01, m: 1, meter: 1, km: 1000, kilometer: 1000,
        in: 0.0254, inch: 0.0254, inci: 0.0254, ft: 0.3048, feet: 0.3048, kaki: 0.3048,
        yd: 0.9144, mi: 1609.344, mile: 1609.344, mil: 1609.344,
      },
      { // Mass (base: kg)
        mg: 1e-6, g: 0.001, gram: 0.001, kg: 1, kilogram: 1, ton: 1000,
        oz: 0.028349523125, ons: 0.1, lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237,
      },
      { // Volume (base: liter)
        ml: 0.001, cc: 0.001, l: 1, liter: 1, gal: 3.785411784, gallon: 3.785411784,
        cup: 0.2365882365, floz: 0.0295735296,
      },
      { // Speed (base: m/s)
        ms: 1, kmh: 1 / 3.6, kph: 1 / 3.6, mph: 0.44704, knot: 0.514444444, kt: 0.514444444,
      },
      { // Data size (base: MB decimal)
        b: 1e-6, byte: 1e-6, kb: 0.001, mb: 1, gb: 1000, tb: 1e6,
      },
      { // Data transfer rate (base: Mbps)
        kbps: 0.001, mbps: 1, gbps: 1000, kbs: 0.008, mbs: 8, gbs: 8000,
      },
    ];

    for (const cat of categories) {
      if (cat[from] !== undefined && cat[to] !== undefined) {
        const converted = Math.round(((val * cat[from]) / cat[to]) * 10000) / 10000;
        recordCalcResult(converted, `${val} ${from} -> ${to}`, to);
        return { value: val, from, to, converted };
      }
    }
    throw new Error(`Konversi satuan dari "${fromUnit}" ke "${toUnit}" tidak kompatibel atau belum didukung.`);
  }

  function resolveTimezone(tzName) {
    const clean = String(tzName || 'WIB').trim().toUpperCase().replace(/[^A-Z0-9/_+-]/g, '');
    if (TIMEZONE_MAP[clean]) return TIMEZONE_MAP[clean];
    // Allow direct IANA strings like Asia/Jakarta
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tzName }).format(new Date());
      return { iana: tzName, label: tzName };
    } catch {
      throw new Error(`Zona waktu "${tzName}" tidak dikenali. Gunakan mis. WIB, WITA, WIT, SGT, JST, UTC, GMT, EST, PST.`);
    }
  }

  function getOffsetMinutes(date, timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const map = {};
    parts.forEach((p) => { map[p.type] = p.value; });
    const asUtc = Date.UTC(
      Number(map.year), Number(map.month) - 1, Number(map.day),
      Number(map.hour), Number(map.minute), Number(map.second)
    );
    return Math.round((asUtc - date.getTime()) / 60000);
  }

  function convertTimezone(timeStr, fromTz = 'WIB', toTz = 'UTC') {
    const src = resolveTimezone(fromTz);
    const dst = resolveTimezone(toTz);
    const now = new Date();

    let targetInstant = now;
    const tm = String(timeStr || 'now').trim().match(/^(\d{1,2})[:.](\d{2})$/);
    if (tm) {
      const hh = Math.min(23, Math.max(0, parseInt(tm[1], 10)));
      const mm = Math.min(59, Math.max(0, parseInt(tm[2], 10)));
      // Build today's date in source timezone at hh:mm
      const srcDateParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: src.iana, year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(now).split('-').map(Number);
      const roughUtc = new Date(Date.UTC(srcDateParts[0], srcDateParts[1] - 1, srcDateParts[2], hh, mm, 0));
      const srcOff = getOffsetMinutes(roughUtc, src.iana);
      targetInstant = new Date(roughUtc.getTime() - srcOff * 60000);
    }

    const fmt = (tz) => new Intl.DateTimeFormat('id-ID', {
      timeZone: tz,
      weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(targetInstant);

    const srcDay = new Intl.DateTimeFormat('en-CA', { timeZone: src.iana, year: 'numeric', month: '2-digit', day: '2-digit' }).format(targetInstant);
    const dstDay = new Intl.DateTimeFormat('en-CA', { timeZone: dst.iana, year: 'numeric', month: '2-digit', day: '2-digit' }).format(targetInstant);
    const dayShift = dstDay === srcDay ? 'hari yang sama' : dstDay > srcDay ? 'besok (+1 hari)' : 'kemarin (-1 hari)';

    return {
      source_zone: src.label,
      source_time: fmt(src.iana),
      target_zone: dst.label,
      target_time: fmt(dst.iana),
      day_shift: dayShift,
    };
  }

  function calculateDateDuration(args = {}) {
    const parseDate = (s) => {
      if (!s || /^today|hari ini|sekarang$/i.test(String(s).trim())) {
        const n = new Date();
        return new Date(n.getFullYear(), n.getMonth(), n.getDate());
      }
      const m = String(s).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) throw new Error(`Format tanggal "${s}" tidak valid. Gunakan YYYY-MM-DD.`);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    };

    const start = parseDate(args.start_date);

    if (args.end_date) {
      const end = parseDate(args.end_date);
      const diffMs = end.getTime() - start.getTime();
      const totalDays = Math.round(diffMs / 86400000);
      const absDays = Math.abs(totalDays);
      const weeks = Math.floor(absDays / 7);
      const remDays = absDays % 7;
      recordCalcResult(absDays, `date_diff(${args.start_date || 'today'} -> ${args.end_date})`, 'hari');
      return {
        mode: 'difference',
        start_date: start.toISOString().slice(0, 10),
        end_date: end.toISOString().slice(0, 10),
        total_days: totalDays,
        abs_days: absDays,
        weeks_and_days: `${weeks} minggu ${remDays} hari`,
      };
    }

    const addDays = Number(args.add_days) || 0;
    const addWeeks = Number(args.add_weeks) || 0;
    const addMonths = Number(args.add_months) || 0;
    const result = new Date(start.getTime());
    if (addMonths) result.setMonth(result.getMonth() + addMonths);
    if (addWeeks || addDays) result.setDate(result.getDate() + addWeeks * 7 + addDays);

    return {
      mode: 'offset',
      start_date: start.toISOString().slice(0, 10),
      target_date: result.toISOString().slice(0, 10),
      formatted_id: result.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    };
  }

  /* -------------------- Live Countdown Timers & Reminders -------------------- */
  let timerInterval = null;
  let reminderInterval = null;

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
        if (window.JarvisNative) window.JarvisNative.haptic('alarm');
        else if (navigator.vibrate) {
          try { navigator.vibrate([260, 120, 260, 120, 420]); } catch {}
        }
        if (timerCallbacks.onComplete) timerCallbacks.onComplete(t);
      });
    }, 500);
  }

  function addTimer(seconds, label) {
    const secs = Math.max(5, Math.min(86400, Math.round(Number(seconds) || 60)));
    const notifId = Math.floor((Date.now() % 2000000000) / 10);
    const timer = {
      id: `tmr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      notifId,
      label: (label || 'Timer').trim().slice(0, 40),
      durationSec: secs,
      endsAt: Date.now() + secs * 1000,
    };
    activeTimers.push(timer);
    ensureTimerLoop();
    if (timerCallbacks.onTick) timerCallbacks.onTick(activeTimers);
    if (window.JarvisNative) {
      window.JarvisNative.scheduleLocalNotification({
        id: notifId,
        title: `J.A.R.V.I.S. // TIMER SELESAI`,
        body: `Timer "${timer.label}" telah berakhir, Sir.`,
        at: timer.endsAt,
      }).catch(() => {});
    }
    return timer;
  }

  function cancelTimer(id) {
    const target = activeTimers.find((t) => t.id === id);
    if (target && target.notifId && window.JarvisNative) {
      window.JarvisNative.cancelLocalNotification(target.notifId).catch(() => {});
    }
    activeTimers = activeTimers.filter((t) => t.id !== id);
    if (timerCallbacks.onTick) timerCallbacks.onTick(activeTimers);
  }

  function ensureReminderLoop() {
    if (reminderInterval) return;
    reminderInterval = setInterval(() => {
      const now = Date.now();
      let changed = false;
      reminders.forEach((r) => {
        if (!r.fired && r.triggerAt <= now) {
          r.fired = true;
          changed = true;
          if (reminderCallbacks.onTrigger) reminderCallbacks.onTrigger(r);
        }
      });
      if (changed) saveReminders();
    }, 5000);
  }

  function addReminder(title, triggerAtMs, priority = 'normal') {
    const notifId = Math.floor((Date.now() % 2000000000) / 10) + 17;
    const rem = {
      id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      notifId,
      title: String(title || 'Pengingat').trim().slice(0, 120),
      triggerAt: triggerAtMs,
      priority: ['high', 'normal', 'low'].includes(priority) ? priority : 'normal',
      fired: false,
      ts: Date.now(),
    };
    reminders.unshift(rem);
    saveReminders();
    ensureReminderLoop();
    if (window.JarvisNative) {
      window.JarvisNative.scheduleLocalNotification({
        id: notifId,
        title: 'J.A.R.V.I.S. // PENGINGAT',
        body: rem.title,
        at: rem.triggerAt,
      }).catch(() => {});
    }
    return rem;
  }

  /* -------------------- External Free CORS APIs -------------------- */
  function getDevicePosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('GPS/Geolocation tidak tersedia di perangkat ini.'));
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
      recordCalcResult(amt, `${amt} ${base}`, target);
      return { amount: amt, from: base, to: target, converted: amt, rate: 1, date: new Date().toISOString().slice(0, 10) };
    }

    const url = `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(target)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Mata uang ${base}/${target} tidak didukung atau layanan sibuk (HTTP ${res.status}).`);
    const data = await res.json();
    const rate = data?.rates?.[target];
    if (!rate) throw new Error(`Kurs ${base} -> ${target} tidak tersedia.`);
    const converted = Math.round(amt * rate * 100) / 100;
    recordCalcResult(converted, `${amt} ${base} -> ${target}`, target);
    return {
      amount: amt,
      from: base,
      to: target,
      rate,
      converted,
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
      // Fallback to direct title lookup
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

  /* -------------------- Helper Builders -------------------- */
  function extractYouTubeId(input) {
    const s = String(input || '').trim();
    const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([a-zA-Z0-9_-]{11})/);
    if (m) return m[1];
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
    return '';
  }

  function normalizeIndoPhone(phone) {
    let digits = String(phone || '').replace(/[^\d]/g, '');
    if (digits.startsWith('08')) digits = '62' + digits.slice(1);
    return digits;
  }

  async function executeWebhookRequest(url, method = 'POST', headers = {}, body = null) {
    const opts = { method, headers: { ...headers } };
    if (body !== null && method !== 'GET') {
      opts.headers['Content-Type'] = opts.headers['Content-Type'] || 'application/json';
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    const text = await res.text().catch(() => '');
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 100)}`);
    return { status: res.status, response: text.slice(0, 180) || 'OK' };
  }

  /* -------------------- Gemini Function Declarations Builder -------------------- */
  function getGeminiTools() {
    const declarations = [];

    if (enabledSkills.memory) {
      declarations.push(
        {
          name: 'remember_fact',
          description: 'Simpan fakta penting, preferensi, nama, alias perangkat smart home, atau proyek pengguna ke memori permanen J.A.R.V.I.S.',
          parameters: {
            type: 'OBJECT',
            properties: {
              fact: { type: 'STRING', description: 'Fakta singkat dan jelas untuk diingat.' },
              category: { type: 'STRING', description: 'Kategori: personal, work, preference, smarthome, atau project.' },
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
          description: 'Tambahkan tugas atau to-do baru ke daftar tugas pengguna.',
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
          description: 'Pasang timer hitung mundur live di HUD Android dengan notifikasi & alarm audio.',
          parameters: {
            type: 'OBJECT',
            properties: {
              seconds: { type: 'NUMBER', description: 'Durasi timer dalam detik (mis. 5 menit = 300).' },
              label: { type: 'STRING', description: 'Nama/label timer singkat.' },
            },
            required: ['seconds'],
          },
        },
        {
          name: 'set_alarm',
          description: 'Pasang alarm di jam sistem Android native (jam & menit 24-jam).',
          parameters: {
            type: 'OBJECT',
            properties: {
              hour: { type: 'NUMBER', description: 'Jam format 24-jam (0-23).' },
              minutes: { type: 'NUMBER', description: 'Menit (0-59).' },
              message: { type: 'STRING', description: 'Label/pesan alarm singkat.' },
            },
            required: ['hour', 'minutes'],
          },
        },
        {
          name: 'set_reminder',
          description: 'Buat pengingat terjadwal relatif (sekian menit dari sekarang) atau pada waktu tertentu.',
          parameters: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING', description: 'Isi pengingat.' },
              in_minutes: { type: 'NUMBER', description: 'Jumlah menit dari sekarang (mis. 30 untuk 30 menit lagi).' },
              trigger_iso: { type: 'STRING', description: 'Opsional: waktu absolut format ISO YYYY-MM-DDTHH:MM.' },
              priority: { type: 'STRING', description: 'high, normal, atau low.' },
            },
            required: ['title'],
          },
        },
        {
          name: 'save_note',
          description: 'Simpan catatan suara cepat ke Vault catatan pengguna.',
          parameters: {
            type: 'OBJECT',
            properties: {
              content: { type: 'STRING', description: 'Isi catatan bersih.' },
              tag: { type: 'STRING', description: 'Kategori catatan: ide, kerja, belanja, pribadi, umum.' },
            },
            required: ['content'],
          },
        },
        {
          name: 'list_notes',
          description: 'Lihat daftar catatan suara terakhir milik pengguna.',
          parameters: { type: 'OBJECT', properties: {} },
        },
        {
          name: 'get_daily_briefing',
          description: 'Ambil ringkasan briefing harian lengkap: waktu, tugas prioritas, pengingat, timer aktif, dan cuaca opsional.',
          parameters: {
            type: 'OBJECT',
            properties: {
              location: { type: 'STRING', description: 'Nama kota opsional untuk menyertakan cuaca di briefing.' },
            },
          },
        }
      );
    }

    if (enabledSkills.weather) {
      declarations.push({
        name: 'get_weather',
        description: 'Cek cuaca real-time hari ini (suhu, kondisi, kelembapan, peluang hujan) untuk suatu kota atau lokasi GPS Android.',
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
          name: 'calculate_math',
          description: 'Kalkulator percakapan bersambung deterministik. Gunakan "ANS" untuk merujuk hasil hitungan sebelumnya.',
          parameters: {
            type: 'OBJECT',
            properties: {
              expression: { type: 'STRING', description: 'Ekspresi matematika, mis. "(250000 * 1.11) / 3" atau "ANS * 1.11".' },
            },
            required: ['expression'],
          },
        },
        {
          name: 'calculate_discount',
          description: 'Hitung diskon tunggal atau diskon bertingkat (mis. 50% + 20% = diskon efektif 60%, bukan 70%).',
          parameters: {
            type: 'OBJECT',
            properties: {
              original_price: { type: 'NUMBER', description: 'Harga awal sebelum diskon.' },
              discounts: {
                type: 'ARRAY',
                items: { type: 'NUMBER' },
                description: 'Daftar persen diskon berurutan, mis. [50, 20].',
              },
            },
            required: ['original_price', 'discounts'],
          },
        },
        {
          name: 'calculate_split_bill',
          description: 'Hitung total tagihan restoran (subtotal + service charge + pajak PB1/PPN) dan pembagian per orang.',
          parameters: {
            type: 'OBJECT',
            properties: {
              subtotal: { type: 'NUMBER', description: 'Subtotal tagihan.' },
              service_pct: { type: 'NUMBER', description: 'Persen service charge (mis. 5 atau 0).' },
              tax_pct: { type: 'NUMBER', description: 'Persen pajak PB1/PPN (mis. 10 atau 11).' },
              people: { type: 'NUMBER', description: 'Jumlah orang pembagi tagihan.' },
              round_to: { type: 'NUMBER', description: 'Opsional pembulatan ke atas per orang, mis. 500 atau 1000.' },
            },
            required: ['subtotal'],
          },
        },
        {
          name: 'calculate_installment',
          description: 'Simulasi cicilan pinjaman/kredit per bulan (metode anuitas/efektif atau flat).',
          parameters: {
            type: 'OBJECT',
            properties: {
              principal: { type: 'NUMBER', description: 'Pokok pinjaman/harga kredit.' },
              annual_rate_pct: { type: 'NUMBER', description: 'Suku bunga per tahun dalam persen (mis. 12).' },
              months: { type: 'NUMBER', description: 'Tenor dalam bulan (mis. 12, 24, 36).' },
              method: { type: 'STRING', description: 'annuity (bunga efektif, default) atau flat.' },
            },
            required: ['principal', 'annual_rate_pct', 'months'],
          },
        },
        {
          name: 'convert_units',
          description: 'Konversi satuan panjang, berat, volume, suhu, kecepatan, ukuran data, atau Mbps ke MB/s.',
          parameters: {
            type: 'OBJECT',
            properties: {
              value: { type: 'NUMBER', description: 'Nilai angka.' },
              from_unit: { type: 'STRING', description: 'Satuan asal (mis. km, kg, c, mbps, lb, mi).' },
              to_unit: { type: 'STRING', description: 'Satuan tujuan (mis. mi, lb, f, mbs, kg).' },
            },
            required: ['value', 'from_unit', 'to_unit'],
          },
        },
        {
          name: 'convert_currency',
          description: 'Konversi kurs mata uang secara real-time (mis. USD ke IDR, EUR ke IDR, JPY ke IDR).',
          parameters: {
            type: 'OBJECT',
            properties: {
              amount: { type: 'NUMBER', description: 'Nominal uang.' },
              from_currency: { type: 'STRING', description: 'Kode ISO 3 huruf asal (mis. USD, EUR, SGD).' },
              to_currency: { type: 'STRING', description: 'Kode ISO 3 huruf tujuan (mis. IDR, USD).' },
            },
            required: ['amount', 'from_currency', 'to_currency'],
          },
        },
        {
          name: 'convert_timezone',
          description: 'Konversi jam antar zona waktu (WIB, WITA, WIT, SGT, JST, UTC, GMT, EST, PST).',
          parameters: {
            type: 'OBJECT',
            properties: {
              time: { type: 'STRING', description: 'Jam format HH:MM (mis. 20:00) atau "now".' },
              from_tz: { type: 'STRING', description: 'Zona asal (mis. WIB).' },
              to_tz: { type: 'STRING', description: 'Zona tujuan (mis. JST, PST, UTC).' },
            },
            required: ['from_tz', 'to_tz'],
          },
        },
        {
          name: 'calculate_date_duration',
          description: 'Hitung selisih hari antar dua tanggal atau hitung tanggal target setelah ditambah hari/minggu/bulan.',
          parameters: {
            type: 'OBJECT',
            properties: {
              start_date: { type: 'STRING', description: 'Tanggal awal YYYY-MM-DD atau "today".' },
              end_date: { type: 'STRING', description: 'Opsional: tanggal akhir YYYY-MM-DD untuk hitung selisih.' },
              add_days: { type: 'NUMBER', description: 'Opsional: tambah/kurang jumlah hari.' },
              add_weeks: { type: 'NUMBER', description: 'Opsional: tambah/kurang jumlah minggu.' },
              add_months: { type: 'NUMBER', description: 'Opsional: tambah/kurang jumlah bulan.' },
            },
          },
        }
      );
    }

    if (enabledSkills.translator) {
      declarations.push(
        {
          name: 'speak_in_language',
          description: 'Siapkan tombol suara TTS aksen bahasa target (mis. ja-JP, en-GB, ko-KR, ar-SA, zh-CN) + salin hasil terjemahan.',
          parameters: {
            type: 'OBJECT',
            properties: {
              text: { type: 'STRING', description: 'Teks hasil terjemahan dalam bahasa target.' },
              lang: { type: 'STRING', description: 'Kode bahasa BCP-47 (mis. ja-JP, en-GB, ko-KR, zh-CN, fr-FR, ar-SA, id-ID).' },
            },
            required: ['text', 'lang'],
          },
        },
        {
          name: 'compose_email',
          description: 'Siapkan kartu draf email (wajib konfirmasi pengguna sebelum membuka app email) + tombol salin.',
          parameters: {
            type: 'OBJECT',
            properties: {
              to: { type: 'STRING', description: 'Alamat email tujuan (opsional).' },
              subject: { type: 'STRING', description: 'Subjek email.' },
              body: { type: 'STRING', description: 'Isi draf email profesional.' },
            },
            required: ['subject', 'body'],
          },
        }
      );
    }

    if (enabledSkills.androidActions) {
      declarations.push(
        {
          name: 'open_youtube',
          description: 'Cari atau putar video YouTube melalui Android Intent / deep-link native (vnd.youtube:// atau pencarian YouTube).',
          parameters: {
            type: 'OBJECT',
            properties: {
              query: { type: 'STRING', description: 'Kata kunci pencarian YouTube (opsional jika video_url diberikan).' },
              video_url: { type: 'STRING', description: 'URL atau ID video YouTube spesifik (opsional).' },
            },
          },
        },
        {
          name: 'open_android_app',
          description: 'Buka aplikasi Android native (WhatsApp, YouTube, Spotify, Maps, Instagram, Telegram, Gmail, Settings, Kalender, Jam).',
          parameters: {
            type: 'OBJECT',
            properties: {
              app_name: { type: 'STRING', description: 'Nama aplikasi (mis. spotify, youtube, whatsapp, maps, settings).' },
            },
            required: ['app_name'],
          },
        },
        {
          name: 'open_maps',
          description: 'Siapkan peluncur Google Maps Android native untuk navigasi langsung atau mencari lokasi.',
          parameters: {
            type: 'OBJECT',
            properties: {
              destination: { type: 'STRING', description: 'Tujuan atau alamat.' },
              navigate: { type: 'BOOLEAN', description: 'True untuk navigasi turn-by-turn, false untuk pencarian lokasi.' },
            },
            required: ['destination'],
          },
        },
        {
          name: 'compose_whatsapp',
          description: 'Siapkan draf pesan WhatsApp dengan kartu konfirmasi keamanan sebelum dibuka.',
          parameters: {
            type: 'OBJECT',
            properties: {
              phone: { type: 'STRING', description: 'Nomor WA (mis. 6281234567890 atau 081234567890, opsional).' },
              message: { type: 'STRING', description: 'Isi draf pesan WhatsApp.' },
            },
            required: ['message'],
          },
        },
        {
          name: 'compose_sms',
          description: 'Siapkan draf SMS dengan kartu konfirmasi keamanan sebelum dibuka.',
          parameters: {
            type: 'OBJECT',
            properties: {
              phone: { type: 'STRING', description: 'Nomor telepon tujuan.' },
              message: { type: 'STRING', description: 'Isi pesan SMS.' },
            },
            required: ['message'],
          },
        },
        {
          name: 'dial_phone',
          description: 'Siapkan kartu konfirmasi untuk membuka dialer panggilan telepon Android.',
          parameters: {
            type: 'OBJECT',
            properties: {
              phone: { type: 'STRING', description: 'Nomor telepon tujuan.' },
              contact_name: { type: 'STRING', description: 'Nama kontak opsional.' },
            },
            required: ['phone'],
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

    if (enabledSkills.automation) {
      declarations.push(
        {
          name: 'run_routine',
          description: 'Jalankan rutinitas multi-aksi J.A.R.V.I.S.: mode_pagi, mode_kerja, mode_pulang, atau mode_tidur.',
          parameters: {
            type: 'OBJECT',
            properties: {
              routine_id: { type: 'STRING', description: 'ID rutinitas: mode_pagi, mode_kerja, mode_pulang, atau mode_tidur.' },
              duration_minutes: { type: 'NUMBER', description: 'Durasi opsional (menit) untuk mode_kerja, default 50.' },
              destination: { type: 'STRING', description: 'Tujuan opsional untuk mode_pulang.' },
            },
            required: ['routine_id'],
          },
        },
        {
          name: 'trigger_webhook',
          description: 'Kirim pemicu webhook ke n8n atau MacroDroid yang telah dikonfigurasi di Pengaturan.',
          parameters: {
            type: 'OBJECT',
            properties: {
              target: { type: 'STRING', description: 'n8n atau macrodroid.' },
              event_name: { type: 'STRING', description: 'Nama event/identifier macro atau workflow.' },
              payload_note: { type: 'STRING', description: 'Catatan/parameter singkat.' },
              confirm_sensitive: { type: 'BOOLEAN', description: 'True jika aksi berisiko dan wajib konfirmasi user.' },
            },
            required: ['target', 'event_name'],
          },
        },
        {
          name: 'control_smart_home',
          description: 'Kendalikan perangkat Smart Home melalui Home Assistant REST API (lampu, AC, saklar, scene). Domain keamanan (lock/cover/alarm) selalu memakai konfirmasi.',
          parameters: {
            type: 'OBJECT',
            properties: {
              domain: { type: 'STRING', description: 'Domain HA: light, switch, climate, scene, fan, lock, cover.' },
              service: { type: 'STRING', description: 'Layanan HA: turn_on, turn_off, toggle, set_temperature, unlock, lock.' },
              entity_id: { type: 'STRING', description: 'Entity ID Home Assistant, mis. light.kamar_tidur.' },
              temperature: { type: 'NUMBER', description: 'Opsional suhu Celsius untuk domain climate.' },
            },
            required: ['domain', 'service', 'entity_id'],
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
      /* --- Memory --- */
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

      /* --- Daily Assistant --- */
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

      case 'set_alarm': {
        const hour = Math.min(23, Math.max(0, Math.round(Number(args.hour) || 0)));
        const minutes = Math.min(59, Math.max(0, Math.round(Number(args.minutes) || 0)));
        const message = String(args.message || 'Alarm J.A.R.V.I.S.').trim().slice(0, 60);
        const hhmm = `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
        let launchedNative = false;
        if (window.JarvisNative && window.JarvisNative.isNative()) {
          try {
            await window.JarvisNative.setAlarm({ hour, minutes, message });
            launchedNative = true;
          } catch {
            launchedNative = false;
          }
        }
        actions.push({
          kind: 'alarm',
          label: `PASANG ALARM ${hhmm} (${message.toUpperCase().slice(0, 18)})`,
          hour,
          minutes,
          message,
        });
        return {
          result: { ok: true, time: hhmm, message, launched_native: launchedNative },
          actions,
        };
      }

      case 'set_reminder': {
        const title = String(args.title || '').trim();
        if (!title) return { result: { ok: false, error: 'Judul pengingat kosong.' }, actions };
        let triggerAt = Date.now() + 15 * 60000;
        if (args.in_minutes && Number(args.in_minutes) > 0) {
          triggerAt = Date.now() + Number(args.in_minutes) * 60000;
        } else if (args.trigger_iso) {
          const parsed = new Date(args.trigger_iso);
          if (!Number.isNaN(parsed.getTime())) triggerAt = parsed.getTime();
        }
        const rem = addReminder(title, triggerAt, args.priority);
        return {
          result: {
            ok: true,
            title: rem.title,
            trigger_at_local: new Date(rem.triggerAt).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }),
          },
          actions,
        };
      }

      case 'save_note': {
        const content = String(args.content || '').trim();
        if (!content) return { result: { ok: false, error: 'Isi catatan kosong.' }, actions };
        const note = {
          id: `nte_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          content,
          tag: String(args.tag || 'umum').toLowerCase().slice(0, 20),
          ts: Date.now(),
        };
        notes.unshift(note);
        saveNotes();
        return { result: { ok: true, note, total_notes: notes.length }, actions };
      }

      case 'list_notes': {
        return {
          result: { ok: true, count: notes.length, notes: notes.slice(0, 10).map((n) => ({ tag: n.tag, content: n.content })) },
          actions,
        };
      }

      case 'get_daily_briefing': {
        const now = new Date();
        const openTasks = tasks
          .filter((t) => !t.done)
          .sort((a, b) => ({ high: 0, normal: 1, low: 2 }[a.priority] ?? 1) - ({ high: 0, normal: 1, low: 2 }[b.priority] ?? 1))
          .slice(0, 5)
          .map((t) => ({ title: t.title, priority: t.priority }));
        const pendingReminders = reminders
          .filter((r) => !r.fired)
          .slice(0, 5)
          .map((r) => ({ title: r.title, at: new Date(r.triggerAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) }));
        let weatherData = null;
        if (args.location && enabledSkills.weather) {
          try { weatherData = await fetchWeather(args.location, lang); } catch {}
        }
        return {
          result: {
            ok: true,
            datetime_local: now.toLocaleString(lang.startsWith('id') ? 'id-ID' : 'en-GB', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
            }),
            open_tasks_count: tasks.filter((t) => !t.done).length,
            top_tasks: openTasks,
            upcoming_reminders: pendingReminders,
            active_timers_count: activeTimers.length,
            saved_notes_count: notes.length,
            weather: weatherData,
          },
          actions,
        };
      }

      /* --- Weather --- */
      case 'get_weather': {
        try {
          const wx = await fetchWeather(args.location, lang);
          return { result: { ok: true, ...wx }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      /* --- Conversational Calculator & Finance --- */
      case 'calculate_math': {
        try {
          const value = safeEvaluateMath(args.expression);
          recordCalcResult(value, args.expression);
          actions.push({ kind: 'copy', label: `SALIN HASIL (${value.toLocaleString('id-ID')})`, copyText: String(value) });
          return { result: { ok: true, expression: args.expression, value, saved_as_ans: value }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'calculate_discount': {
        try {
          const out = calculateDiscount(args.original_price, args.discounts);
          actions.push({ kind: 'copy', label: `SALIN HARGA AKHIR (${out.final_price.toLocaleString('id-ID')})`, copyText: String(out.final_price) });
          return { result: { ok: true, ...out }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'calculate_split_bill': {
        try {
          const out = calculateSplitBill(args.subtotal, args.service_pct, args.tax_pct, args.people, args.round_to);
          const summary = `Total: Rp ${out.grand_total.toLocaleString('id-ID')} | Split ${out.people} orang: Rp ${out.per_person_rounded.toLocaleString('id-ID')}/orang`;
          actions.push({ kind: 'copy', label: `SALIN SPLIT BILL`, copyText: summary });
          return { result: { ok: true, ...out }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'calculate_installment': {
        try {
          const out = calculateInstallment(args.principal, args.annual_rate_pct, args.months, args.method);
          const summary = `Cicilan (${out.method}) ${out.months} bln @${out.annual_rate_pct}%/thn: Rp ${out.monthly_payment.toLocaleString('id-ID')}/bln (Total: Rp ${out.total_payment.toLocaleString('id-ID')})`;
          actions.push({ kind: 'copy', label: 'SALIN SIMULASI CICILAN', copyText: summary });
          return { result: { ok: true, ...out }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'convert_units': {
        try {
          const out = convertUnits(args.value, args.from_unit, args.to_unit);
          return { result: { ok: true, ...out }, actions };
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

      case 'convert_timezone': {
        try {
          const tz = convertTimezone(args.time, args.from_tz, args.to_tz);
          return { result: { ok: true, ...tz }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      case 'calculate_date_duration': {
        try {
          const d = calculateDateDuration(args);
          return { result: { ok: true, ...d }, actions };
        } catch (err) {
          return { result: { ok: false, error: err.message }, actions };
        }
      }

      /* --- Translator & Dictation --- */
      case 'speak_in_language': {
        const txt = String(args.text || '').trim();
        const targetLang = String(args.lang || 'en-GB').trim();
        if (!txt) return { result: { ok: false, error: 'Teks kosong.' }, actions };
        actions.push(
          { kind: 'speak', label: `BACAKAN (${targetLang.toUpperCase()})`, text: txt, lang: targetLang },
          { kind: 'copy', label: 'SALIN TERJEMAHAN', copyText: txt }
        );
        return { result: { ok: true, text: txt, tts_lang: targetLang }, actions };
      }

      case 'compose_email': {
        const to = String(args.to || '').trim();
        const subject = String(args.subject || '').trim();
        const body = String(args.body || '').trim();
        const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        actions.push(
          {
            kind: 'intent',
            confirmRequired: true,
            label: 'KONFIRMASI: BUKA DRAF EMAIL',
            intentUri: mailto,
            url: mailto,
            preview: `Kepada: ${to || '(pilih di app email)'} | Subjek: ${subject}`,
          },
          { kind: 'copy', label: 'SALIN ISI EMAIL', copyText: `Subject: ${subject}\n\n${body}` }
        );
        return { result: { ok: true, confirmation_card_ready: true, subject }, actions };
      }

      /* --- YouTube & Smart Android Control --- */
      case 'open_youtube': {
        const videoId = extractYouTubeId(args.video_url || '');
        const query = String(args.query || '').trim();
        if (videoId) {
          actions.push({
            kind: 'intent',
            label: `PUTAR YOUTUBE (${videoId})`,
            packageName: 'com.google.android.youtube',
            intentUri: `vnd.youtube://${videoId}`,
            url: `https://www.youtube.com/watch?v=${videoId}`,
          });
          return { result: { ok: true, mode: 'watch', video_id: videoId }, actions };
        }
        const q = query || 'music';
        const enc = encodeURIComponent(q);
        actions.push({
          kind: 'intent',
          label: `YOUTUBE: ${q.toUpperCase().slice(0, 24)}`,
          packageName: 'com.google.android.youtube',
          intentUri: `intent://www.youtube.com/results?search_query=${enc}#Intent;scheme=https;package=com.google.android.youtube;end`,
          url: `https://www.youtube.com/results?search_query=${enc}`,
        });
        return { result: { ok: true, mode: 'search', query: q }, actions };
      }

      case 'open_android_app': {
        const key = String(args.app_name || '').trim().toLowerCase();
        const entry = ANDROID_APP_MAP[key] || Object.entries(ANDROID_APP_MAP).find(([k]) => key.includes(k))?.[1];
        if (!entry) {
          return { result: { ok: false, error: `Aplikasi "${args.app_name}" belum terdaftar di peta paket Android.` }, actions };
        }
        actions.push({
          kind: 'app',
          label: `BUKA ${entry.label}`,
          packageName: entry.pkg,
          url: entry.url,
        });
        return { result: { ok: true, app: entry.label, package: entry.pkg }, actions };
      }

      case 'open_maps': {
        const dest = String(args.destination || '').trim();
        const enc = encodeURIComponent(dest);
        const nav = Boolean(args.navigate);
        const intentUri = nav ? `google.navigation:q=${enc}` : `geo:0,0?q=${enc}`;
        const url = nav
          ? `https://www.google.com/maps/dir/?api=1&destination=${enc}`
          : `https://www.google.com/maps/search/?api=1&query=${enc}`;
        actions.push({
          kind: 'intent',
          label: `${nav ? 'NAVIGASI' : 'MAPS'}: ${dest.toUpperCase().slice(0, 26)}`,
          packageName: 'com.google.android.apps.maps',
          intentUri,
          url,
        });
        return { result: { ok: true, action_card_ready: true, destination: dest, navigate: nav }, actions };
      }

      case 'compose_whatsapp': {
        const phone = normalizeIndoPhone(args.phone);
        const msg = String(args.message || '').trim();
        const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
        const url = `${base}?text=${encodeURIComponent(msg)}`;
        actions.push({
          kind: 'intent',
          confirmRequired: true,
          label: phone ? `KONFIRMASI WA (${phone})` : 'KONFIRMASI: BUKA WHATSAPP',
          packageName: 'com.whatsapp',
          intentUri: url,
          url,
          preview: msg.slice(0, 110),
        });
        return { result: { ok: true, requires_confirmation: true, phone: phone || 'pilih kontak di WA', message: msg }, actions };
      }

      case 'compose_sms': {
        const phone = String(args.phone || '').replace(/[^\d+]/g, '');
        const msg = String(args.message || '').trim();
        const uri = `smsto:${phone}?body=${encodeURIComponent(msg)}`;
        actions.push({
          kind: 'intent',
          confirmRequired: true,
          label: phone ? `KONFIRMASI SMS (${phone})` : 'KONFIRMASI: BUKA SMS',
          intentUri: uri,
          url: uri,
          preview: msg.slice(0, 110),
        });
        return { result: { ok: true, requires_confirmation: true, phone, message: msg }, actions };
      }

      case 'dial_phone': {
        const phone = String(args.phone || '').replace(/[^\d+*#]/g, '');
        if (!phone) return { result: { ok: false, error: 'Nomor telepon kosong.' }, actions };
        const uri = `tel:${phone}`;
        actions.push({
          kind: 'intent',
          confirmRequired: true,
          label: `KONFIRMASI PANGGIL: ${args.contact_name || phone}`,
          intentUri: uri,
          url: uri,
          preview: `Buka dialer untuk menghubungi ${args.contact_name ? `${args.contact_name} (${phone})` : phone}`,
        });
        return { result: { ok: true, requires_confirmation: true, phone }, actions };
      }

      case 'open_app_search': {
        const plat = String(args.platform || 'google').toLowerCase();
        const q = String(args.query || '').trim();
        if (plat === 'youtube') return executeTool('open_youtube', { query: q }, context);
        let url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
        let label = `CARI DI GOOGLE: ${q.slice(0, 26)}`;
        let intentUri = url;
        if (plat === 'spotify') {
          url = `https://open.spotify.com/search/${encodeURIComponent(q)}`;
          intentUri = `spotify:search:${encodeURIComponent(q)}`;
          label = `SPOTIFY: ${q.slice(0, 26)}`;
        }
        actions.push({ kind: 'intent', label: label.toUpperCase(), intentUri, url });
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

      /* --- Automation, Routines & Smart Home --- */
      case 'run_routine': {
        const id = String(args.routine_id || '').trim().toLowerCase();
        const executedSteps = [];

        if (id === 'mode_pagi' || id === 'morning') {
          const brief = await executeTool('get_daily_briefing', {}, context);
          executedSteps.push('daily_briefing');
          if (integrations.n8nWebhookUrl) {
            actions.push({
              kind: 'webhook',
              label: 'PICU WEBHOOK PAGI (N8N)',
              url: integrations.n8nWebhookUrl,
              method: 'POST',
              headers: integrations.n8nToken ? { Authorization: `Bearer ${integrations.n8nToken}` } : {},
              body: { source: 'jarvis', routine: 'mode_pagi', ts: Date.now() },
            });
            executedSteps.push('n8n_webhook_card');
          }
          return { result: { ok: true, routine: 'mode_pagi', steps: executedSteps, briefing: brief.result }, actions };
        }

        if (id === 'mode_kerja' || id === 'deep_work' || id === 'focus') {
          const mins = Math.max(5, Math.min(180, Math.round(Number(args.duration_minutes) || 50)));
          addTimer(mins * 60, 'Deep Work');
          executedSteps.push(`timer_${mins}m`);
          const yt = await executeTool('open_youtube', { query: 'lofi hip hop deep focus music' }, context);
          actions.push(...yt.actions);
          executedSteps.push('youtube_focus_card');
          if (integrations.macrodroidDeviceId) {
            actions.push({
              kind: 'webhook',
              label: 'MACRODROID: DND ON',
              url: `https://trigger.macrodroid.com/${encodeURIComponent(integrations.macrodroidDeviceId)}/jarvis_dnd_on`,
              method: 'GET',
            });
            executedSteps.push('macrodroid_dnd_card');
          }
          return { result: { ok: true, routine: 'mode_kerja', focus_minutes: mins, steps: executedSteps }, actions };
        }

        if (id === 'mode_pulang' || id === 'commute') {
          const dest = String(args.destination || integrations.homeAddress || 'Rumah').trim();
          const maps = await executeTool('open_maps', { destination: dest, navigate: true }, context);
          actions.push(...maps.actions);
          executedSteps.push(`maps_nav:${dest}`);
          return { result: { ok: true, routine: 'mode_pulang', destination: dest, steps: executedSteps }, actions };
        }

        if (id === 'mode_tidur' || id === 'night') {
          const alarm = await executeTool('set_alarm', { hour: 6, minutes: 0, message: 'Bangun Pagi' }, context);
          actions.push(...alarm.actions);
          executedSteps.push('alarm_06:00');
          if (integrations.haUrl && integrations.haToken) {
            actions.push({
              kind: 'webhook',
              label: 'HOME ASSISTANT: MATIKAN LAMPU',
              url: `${integrations.haUrl.replace(/\/+$/, '')}/api/services/light/turn_off`,
              method: 'POST',
              headers: { Authorization: `Bearer ${integrations.haToken}` },
              body: { entity_id: 'all' },
              confirmRequired: true,
              preview: 'Matikan seluruh lampu di Home Assistant',
            });
            executedSteps.push('ha_lights_off_card');
          }
          return { result: { ok: true, routine: 'mode_tidur', steps: executedSteps }, actions };
        }

        return { result: { ok: false, error: `Rutinitas "${id}" tidak dikenal. Tersedia: mode_pagi, mode_kerja, mode_pulang, mode_tidur.` }, actions };
      }

      case 'trigger_webhook': {
        const target = String(args.target || 'n8n').toLowerCase();
        const eventName = String(args.event_name || 'jarvis_event').trim();
        let url = '';
        let method = 'POST';
        const headers = {};
        let body = { source: 'jarvis-hud', event: eventName, note: args.payload_note || '', ts: Date.now() };

        if (target === 'macrodroid') {
          if (!integrations.macrodroidDeviceId) {
            return { result: { ok: false, error: 'MacroDroid Device ID belum diatur di Pengaturan -> Integrasi.' }, actions };
          }
          url = `https://trigger.macrodroid.com/${encodeURIComponent(integrations.macrodroidDeviceId)}/${encodeURIComponent(eventName)}`;
          method = 'GET';
          body = null;
        } else {
          if (!integrations.n8nWebhookUrl) {
            return { result: { ok: false, error: 'URL Webhook n8n belum diatur di Pengaturan -> Integrasi.' }, actions };
          }
          url = integrations.n8nWebhookUrl.trim();
          if (integrations.n8nToken) headers.Authorization = `Bearer ${integrations.n8nToken.trim()}`;
        }

        if (args.confirm_sensitive) {
          actions.push({
            kind: 'webhook',
            confirmRequired: true,
            label: `KONFIRMASI WEBHOOK: ${eventName.toUpperCase()}`,
            url,
            method,
            headers,
            body,
            preview: `Target: ${target.toUpperCase()} (${eventName})`,
          });
          return { result: { ok: true, requires_confirmation: true, target, event: eventName }, actions };
        }

        try {
          const resp = await executeWebhookRequest(url, method, headers, body);
          return { result: { ok: true, target, event: eventName, ...resp }, actions };
        } catch (err) {
          return { result: { ok: false, error: `Webhook gagal: ${err.message}` }, actions };
        }
      }

      case 'control_smart_home': {
        if (!integrations.haUrl || !integrations.haToken) {
          return { result: { ok: false, error: 'Home Assistant URL & Long-Lived Token belum diisi di Pengaturan -> Integrasi.' }, actions };
        }
        const domain = String(args.domain || 'light').trim().toLowerCase();
        const service = String(args.service || 'toggle').trim().toLowerCase();
        const entityId = String(args.entity_id || '').trim();
        const url = `${integrations.haUrl.replace(/\/+$/, '')}/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`;
        const headers = { Authorization: `Bearer ${integrations.haToken.trim()}` };
        const body = { entity_id: entityId };
        if (args.temperature !== undefined && Number.isFinite(Number(args.temperature))) {
          body.temperature = Number(args.temperature);
        }

        const isSecuritySensitive = ['lock', 'alarm_control_panel', 'cover'].includes(domain) || /unlock|disarm|open/i.test(service);
        if (isSecuritySensitive) {
          actions.push({
            kind: 'webhook',
            confirmRequired: true,
            label: `KONFIRMASI SMART HOME: ${domain.toUpperCase()}.${service.toUpperCase()}`,
            url,
            method: 'POST',
            headers,
            body,
            preview: `Entity: ${entityId}`,
          });
          return { result: { ok: true, requires_confirmation: true, domain, service, entity_id: entityId }, actions };
        }

        try {
          const resp = await executeWebhookRequest(url, 'POST', headers, body);
          return { result: { ok: true, domain, service, entity_id: entityId, ...resp }, actions };
        } catch (err) {
          return { result: { ok: false, error: `Home Assistant gagal: ${err.message}` }, actions };
        }
      }

      /* --- Research --- */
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
  function parseSpokenAmount(str) {
    const clean = String(str || '').trim().toLowerCase().replace(/rp\.?\s*/g, '');
    const m = clean.match(/^(\d+(?:[.,]\d+)?)\s*(ribu|rb|k|juta|jt|miliar|m)?$/i);
    if (!m) return Number(clean.replace(/\./g, '').replace(',', '.'));
    let num = parseFloat(m[1].replace(',', '.'));
    const multMap = { ribu: 1e3, rb: 1e3, k: 1e3, juta: 1e6, jt: 1e6, miliar: 1e9, m: 1e9 };
    const mult = m[2] ? multMap[m[2].toLowerCase()] || 1 : 1;
    return num * mult;
  }

  async function tryDemoSkill(rawText, config) {
    const text = String(rawText || '').replace(/^(?:hey\s+|hai\s+)?(?:jarvis|servis|jarpis|jafis)[,\s]+/i, '').trim();
    const low = text.toLowerCase();
    const addr = config.address || 'Sir';
    const isId = (config.lang || 'id-ID').startsWith('id');

    // 1. Routines
    const routineMatch = low.match(/(?:aktifkan|jalankan|mulai|start)?\s*(mode\s+pagi|morning\s+protocol|mode\s+kerja|deep\s+work|mode\s+fokus|mode\s+pulang|mode\s+tidur|night\s+protocol)/i);
    if (routineMatch && enabledSkills.automation) {
      const phrase = routineMatch[1].toLowerCase();
      const map = /pagi|morning/.test(phrase)
        ? 'mode_pagi'
        : /kerja|work|fokus/.test(phrase)
          ? 'mode_kerja'
          : /pulang/.test(phrase)
            ? 'mode_pulang'
            : 'mode_tidur';
      const out = await executeTool('run_routine', { routine_id: map }, config);
      const replyMap = {
        mode_pagi: `Protokol Pagi aktif, ${addr}. Tugas aktif: ${out.result.briefing?.open_tasks_count ?? 0}, pengingat mendatang: ${out.result.briefing?.upcoming_reminders?.length ?? 0}.`,
        mode_kerja: `Protokol Deep Work aktif, ${addr}. Timer fokus ${out.result.focus_minutes} menit sudah berjalan dan musik konsentrasi siap dibuka.`,
        mode_pulang: `Protokol Pulang aktif, ${addr}. Navigasi Google Maps menuju ${out.result.destination} siap diluncurkan.`,
        mode_tidur: `Protokol Tidur aktif, ${addr}. Alarm pukul enam pagi telah disiapkan.`,
      };
      return { toolTrace: [`run_routine (${map})`], actions: out.actions, reply: replyMap[map] };
    }

    // 2. Daily Briefing
    if (/\b(briefing|ringkasan hari ini|jadwal hari ini|daily brief)\b/i.test(low) && enabledSkills.tasksTimers) {
      const out = await executeTool('get_daily_briefing', {}, config);
      const b = out.result;
      const top = b.top_tasks.slice(0, 3).map((t) => t.title).join(', ');
      return {
        toolTrace: ['get_daily_briefing'],
        actions: out.actions,
        reply: isId
          ? `Briefing hari ini, ${addr}. Waktu ${b.datetime_local}. Anda memiliki ${b.open_tasks_count} tugas aktif${top ? `, prioritas utama: ${top}` : ''}, ${b.upcoming_reminders.length} pengingat mendatang, dan ${b.active_timers_count} timer berjalan.`
          : `Daily briefing, ${addr}. ${b.datetime_local}. You have ${b.open_tasks_count} open tasks${top ? `, top items: ${top}` : ''}, and ${b.active_timers_count} active timers.`,
      };
    }

    // 3. Alarm (specific clock time HH:MM)
    const alarmMatch = low.match(/(?:pasang|set|buat)?\s*alarm\s+(?:jam|pukul)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam|am|pm)?\s*(.*)/i);
    if (alarmMatch && !/\b(detik|menit)\b/.test(alarmMatch[0]) && enabledSkills.tasksTimers) {
      let hour = parseInt(alarmMatch[1], 10);
      const mins = alarmMatch[2] ? parseInt(alarmMatch[2], 10) : 0;
      const period = (alarmMatch[3] || '').toLowerCase();
      if ((period === 'malam' || period === 'sore' || period === 'pm') && hour < 12) hour += 12;
      if (period === 'siang' && hour < 11) hour += 12;
      if (period === 'am' && hour === 12) hour = 0;
      const msg = (alarmMatch[4] || '').replace(/^(untuk|buat)\s+/i, '').trim() || 'Alarm J.A.R.V.I.S.';
      const out = await executeTool('set_alarm', { hour, minutes: mins, message: msg }, config);
      return {
        toolTrace: [`set_alarm (${out.result.time})`],
        actions: out.actions,
        reply: isId
          ? `Alarm pukul ${out.result.time} untuk "${msg}" telah disiapkan, ${addr}.`
          : `Alarm for ${out.result.time} (${msg}) is ready, ${addr}.`,
      };
    }

    // 4. Timer
    const tmrMatch = low.match(/(?:timer|hitung mundur)\s+(\d+)\s*(detik|menit|jam|seconds?|sec|minutes?|min|hours?)/i);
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

    // 5. Reminder ("ingatkan 15 menit lagi minum air")
    const remMatch = text.match(/ingatkan(?:\s+saya)?\s+(\d+)\s*(menit|jam)\s*(?:lagi)?\s*(?:untuk\s+)?(.+)/i);
    if (remMatch && enabledSkills.tasksTimers) {
      const n = parseInt(remMatch[1], 10);
      const mins = /jam/i.test(remMatch[2]) ? n * 60 : n;
      const title = remMatch[3].trim();
      const out = await executeTool('set_reminder', { title, in_minutes: mins }, config);
      return {
        toolTrace: ['set_reminder'],
        actions: out.actions,
        reply: `Pengingat "${title}" diatur untuk pukul ${out.result.trigger_at_local}, ${addr}.`,
      };
    }

    // 6. Voice Note ("catat ide ...")
    const noteMatch = text.match(/^(?:catat|simpan\s+catatan|note)\s+(?:(ide|kerja|belanja|pribadi)\s+)?(.+)/i);
    if (noteMatch && !/^catat\s+tugas/i.test(text) && enabledSkills.tasksTimers) {
      const tag = noteMatch[1] || 'umum';
      const content = noteMatch[2].trim();
      const out = await executeTool('save_note', { content, tag }, config);
      return {
        toolTrace: [`save_note (${tag})`],
        actions: out.actions,
        reply: `Catatan tersimpan di kategori ${tag}, ${addr}: "${content}".`,
      };
    }

    // 7. Add Task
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

    // 8. Remember Fact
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

    // 9. Stacked Discount ("diskon 50% + 20% dari 500000" or "500 ribu diskon 30% tambah 10%")
    const discMatch = low.match(/diskon\s+(\d+(?:[.,]\d+)?)\s*%?(?:\s*(?:\+|tambah|dan)\s*(\d+(?:[.,]\d+)?)\s*%?)?\s*(?:dari|harga)?\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?\s*(?:ribu|rb|k|juta|jt)?)/i);
    if (discMatch && enabledSkills.financeMath) {
      const d1 = parseFloat(discMatch[1].replace(',', '.'));
      const d2 = discMatch[2] ? parseFloat(discMatch[2].replace(',', '.')) : null;
      const price = parseSpokenAmount(discMatch[3]);
      if (Number.isFinite(price) && price > 0) {
        const list = d2 !== null ? [d1, d2] : [d1];
        const out = await executeTool('calculate_discount', { original_price: price, discounts: list }, config);
        if (out.result.ok) {
          const r = out.result;
          return {
            toolTrace: ['calculate_discount'],
            actions: out.actions,
            reply: `Harga setelah diskon ${list.join('% + ')}% dari Rp ${r.original_price.toLocaleString('id-ID')} adalah Rp ${r.final_price.toLocaleString('id-ID')} (hemat Rp ${r.total_savings.toLocaleString('id-ID')}, diskon efektif ${r.effective_discount_pct}%), ${addr}.`,
          };
        }
      }
    }

    // 10. Split Bill ("split bill 400000 untuk 4 orang" / "patungan 350 ribu 5 orang")
    const splitMatch = low.match(/(?:split\s*bill|patungan|bagi\s+tagihan)\s+(?:rp\.?\s*)?(\d+(?:[.,]\d+)?\s*(?:ribu|rb|k|juta|jt)?)\s*(?:untuk|dibagi|bagi)?\s*(\d+)\s*orang/i);
    if (splitMatch && enabledSkills.financeMath) {
      const sub = parseSpokenAmount(splitMatch[1]);
      const ppl = parseInt(splitMatch[2], 10);
      const out = await executeTool('calculate_split_bill', { subtotal: sub, service_pct: 5, tax_pct: 10, people: ppl }, config);
      if (out.result.ok) {
        const r = out.result;
        return {
          toolTrace: ['calculate_split_bill'],
          actions: out.actions,
          reply: `Subtotal Rp ${r.subtotal.toLocaleString('id-ID')} ditambah servis 5% dan pajak 10% menjadi Rp ${r.grand_total.toLocaleString('id-ID')}. Dibagi ${r.people} orang, masing-masing Rp ${r.per_person_rounded.toLocaleString('id-ID')}, ${addr}.`,
        };
      }
    }

    // 11. Installment ("cicilan 12 juta 12 bulan bunga 12%")
    const loanMatch = low.match(/(?:cicilan|kredit)\s+(?:rp\.?\s*)?(\d+(?:[.,]\d+)?\s*(?:ribu|rb|k|juta|jt)?)\s*(?:tenor|selama)?\s*(\d+)\s*bulan(?:\s*(?:bunga)?\s*(\d+(?:[.,]\d+)?)\s*%?)?/i);
    if (loanMatch && enabledSkills.financeMath) {
      const principal = parseSpokenAmount(loanMatch[1]);
      const months = parseInt(loanMatch[2], 10);
      const rate = loanMatch[3] ? parseFloat(loanMatch[3].replace(',', '.')) : 12;
      const out = await executeTool('calculate_installment', { principal, annual_rate_pct: rate, months, method: 'annuity' }, config);
      if (out.result.ok) {
        const r = out.result;
        return {
          toolTrace: ['calculate_installment'],
          actions: out.actions,
          reply: `Simulasi cicilan anuitas pokok Rp ${r.principal.toLocaleString('id-ID')} selama ${r.months} bulan bunga ${r.annual_rate_pct}% per tahun: Rp ${r.monthly_payment.toLocaleString('id-ID')} per bulan, total bayar Rp ${r.total_payment.toLocaleString('id-ID')}, ${addr}.`,
        };
      }
    }

    // 12. Timezone ("jam 20:00 WIB ke JST")
    const tzMatch = text.match(/(?:jam|pukul)?\s*(\d{1,2}[:.]\d{2}|sekarang|now)?\s*(wib|wita|wit|sgt|jst|kst|utc|gmt|est|pst|london|tokyo)\s*(?:ke|to|dalam)\s*(wib|wita|wit|sgt|jst|kst|utc|gmt|est|pst|london|tokyo)/i);
    if (tzMatch && enabledSkills.financeMath) {
      const out = await executeTool('convert_timezone', { time: tzMatch[1] || 'now', from_tz: tzMatch[2], to_tz: tzMatch[3] }, config);
      if (out.result.ok) {
        const r = out.result;
        return {
          toolTrace: ['convert_timezone'],
          actions: out.actions,
          reply: `${r.source_time} (${r.source_zone}) setara dengan ${r.target_time} (${r.target_zone}, ${r.day_shift}), ${addr}.`,
        };
      }
    }

    // 13. Weather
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

    // 14. Currency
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

    // 15. Unit Conversion ("100 km ke mile", "30 c ke f", "100 mbps ke mbs")
    const unitMatch = low.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm|km|m|mi|mile|mil|ft|in|inch|kg|g|lb|oz|l|ml|gal|c|f|k|kmh|mph|mbps|mbs|gb|mb|tb)\s*(?:ke|to|=)\s*(mm|cm|km|m|mi|mile|mil|ft|in|inch|kg|g|lb|oz|l|ml|gal|c|f|k|kmh|mph|mbps|mbs|gb|mb|tb)\b/i);
    if (unitMatch && enabledSkills.financeMath) {
      const val = parseFloat(unitMatch[1].replace(',', '.'));
      const out = await executeTool('convert_units', { value: val, from_unit: unitMatch[2], to_unit: unitMatch[3] }, config);
      if (out.result.ok) {
        const r = out.result;
        return {
          toolTrace: ['convert_units'],
          actions: out.actions,
          reply: `${r.value} ${r.from} setara dengan ${r.converted.toLocaleString('id-ID')} ${r.to}, ${addr}.`,
        };
      }
    }

    // 16. Conversational Follow-up Math ("ditambah 50000", "dikali 3", "dibagi 4", "tambah ppn 11%")
    if (calcState.lastResult !== null && enabledSkills.financeMath) {
      const ppnMatch = low.match(/(?:hasil\s+tadi\s+)?tambah\s+(?:ppn|pajak)\s+(\d+(?:[.,]\d+)?)\s*%?/i);
      if (ppnMatch) {
        const pct = parseFloat(ppnMatch[1].replace(',', '.'));
        const out = await executeTool('calculate_math', { expression: `ANS * (1 + ${pct}/100)` }, config);
        if (out.result.ok) {
          return {
            toolTrace: ['calculate_math (ANS)'],
            actions: out.actions,
            reply: `Hasil sebelumnya ditambah pajak ${pct}% menjadi ${out.result.value.toLocaleString('id-ID')}, ${addr}.`,
          };
        }
      }
      const followMatch = low.match(/^(?:hasil\s+tadi\s+)?(di?tambah|di?kurang(?:i)?|di?kali|di?bagi)\s+(\d+(?:[.,]\d+)?\s*(?:ribu|rb|k|juta|jt)?)/i);
      if (followMatch) {
        const opWord = followMatch[1].toLowerCase();
        const op = /tambah/.test(opWord) ? '+' : /kurang/.test(opWord) ? '-' : /kali/.test(opWord) ? '*' : '/';
        const operand = parseSpokenAmount(followMatch[2]);
        const out = await executeTool('calculate_math', { expression: `ANS ${op} ${operand}` }, config);
        if (out.result.ok) {
          return {
            toolTrace: ['calculate_math (ANS)'],
            actions: out.actions,
            reply: `Hasil lanjutan adalah ${out.result.value.toLocaleString('id-ID')}, ${addr}.`,
          };
        }
      }
    }

    // 17. Direct Math Calculator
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

    // 18. Maps Android Quick Launch
    const mapsMatch = text.match(/(?:rute ke|arahkan ke|navigasi ke|buka maps|navigate to|directions to)\s+(.+)/i);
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

    // 19. YouTube Quick Launch
    const ytMatch = text.match(/(?:putar|cari di youtube|buka youtube|youtube)\s+(.+)/i);
    if (ytMatch && enabledSkills.androidActions) {
      const q = ytMatch[1].trim();
      const isUrl = /youtu\.be|youtube\.com/i.test(q);
      const out = await executeTool('open_youtube', isUrl ? { video_url: q } : { query: q }, config);
      return {
        toolTrace: ['open_youtube'],
        actions: out.actions,
        reply: isId
          ? `YouTube untuk "${q}" siap dibuka, ${addr}.`
          : `YouTube for "${q}" is ready to launch, ${addr}.`,
      };
    }

    // 20. Open Android App ("buka spotify", "buka whatsapp")
    const openAppMatch = low.match(/^(?:buka|open)\s+(whatsapp|wa|youtube|spotify|maps|google maps|instagram|ig|telegram|gmail|chrome|calendar|kalender|clock|jam|settings|pengaturan)$/i);
    if (openAppMatch && enabledSkills.androidActions) {
      const out = await executeTool('open_android_app', { app_name: openAppMatch[1] }, config);
      if (out.result.ok) {
        return {
          toolTrace: [`open_android_app (${out.result.app})`],
          actions: out.actions,
          reply: `Peluncur aplikasi ${out.result.app} siap dibuka, ${addr}.`,
        };
      }
    }

    return null;
  }

  /* -------------------- Memory, Calc & Tasks Context Summary for System Prompt -------------------- */
  function getVaultContextSummary() {
    const lines = [];
    if (enabledSkills.financeMath && calcState.lastResult !== null) {
      lines.push(`KALKULATOR ANS TERAKHIR: ${calcState.lastResult} ${calcState.lastUnit || ''} (ekspresi: ${calcState.lastExpr})`);
    }
    if (enabledSkills.memory && memories.length) {
      const memText = memories.slice(-15).map((m) => `- [${m.category}] ${m.fact}`).join('\n');
      lines.push(`MEMORI PERMANEN PENGGUNA:\n${memText}`);
    }
    if (enabledSkills.tasksTimers) {
      const openTasks = tasks.filter((t) => !t.done).slice(0, 10);
      if (openTasks.length) {
        lines.push(`TUGAS AKTIF (${openTasks.length}):\n${openTasks.map((t) => `- [${t.priority}] ${t.title}`).join('\n')}`);
      }
      const pendingRem = reminders.filter((r) => !r.fired).slice(0, 5);
      if (pendingRem.length) {
        lines.push(`PENGINGAT AKTIF:\n${pendingRem.map((r) => `- ${r.title} (${new Date(r.triggerAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })})`).join('\n')}`);
      }
      if (activeTimers.length) {
        const now = Date.now();
        const tText = activeTimers.map((t) => `- ${t.label}: sisa ${Math.max(0, Math.ceil((t.endsAt - now) / 1000))} detik`).join('\n');
        lines.push(`TIMER AKTIF:\n${tText}`);
      }
    }
    if (enabledSkills.automation) {
      const configured = [
        integrations.haUrl ? 'HomeAssistant' : null,
        integrations.n8nWebhookUrl ? 'n8n' : null,
        integrations.macrodroidDeviceId ? 'MacroDroid' : null,
      ].filter(Boolean);
      lines.push(`INTEGRASI OTOMASI TERKONFIGURASI: ${configured.length ? configured.join(', ') : 'belum ada (mode rutinitas lokal)'}`);
    }
    return lines.join('\n\n');
  }

  ensureReminderLoop();

  /* -------------------- Public API on window.JarvisSkills -------------------- */
  window.JarvisSkills = {
    catalog: SKILL_CATALOG,
    routines: BUILTIN_ROUTINES,
    getEnabled: () => ({ ...enabledSkills }),
    setSkillEnabled: (id, val) => {
      enabledSkills[id] = Boolean(val);
      saveSkills();
    },
    getIntegrations: () => ({ ...integrations }),
    saveIntegrations: (patch = {}) => {
      integrations = { ...DEFAULT_INTEGRATIONS, ...integrations, ...patch };
      saveIntegrations();
    },
    getCalcState: () => ({ ...calcState }),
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
    getNotes: () => [...notes],
    addNoteManual: (content, tag = 'umum') => {
      notes.unshift({ id: `nte_${Date.now()}`, content, tag, ts: Date.now() });
      saveNotes();
    },
    deleteNote: (id) => {
      notes = notes.filter((n) => n.id !== id);
      saveNotes();
    },
    getReminders: () => [...reminders],
    getTimers: () => [...activeTimers],
    cancelTimer,
    onTimerEvents: (onTick, onComplete) => {
      timerCallbacks = { onTick, onComplete };
    },
    onReminderEvents: (onTrigger) => {
      reminderCallbacks = { onTrigger };
    },
    executeWebhookRequest,
    getGeminiTools,
    executeTool,
    tryDemoSkill,
    getVaultContextSummary,
  };
})();
