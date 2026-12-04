/* Tempo for VOCO Õpilane — replaces the Vue front-end with a new UI.
 * Talks to the same backend (POST /api/<action>) using the user's existing login cookie.
 * Everything renders inside a Shadow DOM so the original site's CSS cannot touch it. */
(() => {
  'use strict';
  if (window.__tempo) return;
  window.__tempo = true;

  const ORIGIN = location.origin;
  const API = ORIGIN + '/api/';
  const html = document.documentElement;

  /* ---------------- classic-mode escape hatch ---------------- */
  // Pages Tempo does not rebuild open the original site with ?classic=1; the flag lives for this tab only.
  try {
    if (new URLSearchParams(location.search).get('classic') === '1') sessionStorage.setItem('tempo.classic', '1');
  } catch {}
  let classic = false;
  try {
    classic = sessionStorage.getItem('tempo.classic') === '1';
  } catch {}
  if (classic) {
    onReady(() => {
      const a = document.createElement('a');
      a.href = ORIGIN + '/';
      a.textContent = '← Tempo';
      a.style.cssText =
        'position:fixed;z-index:2147483647;right:16px;bottom:16px;background:#16130f;color:#fff;font:600 13px system-ui;padding:10px 14px;border-radius:2px;text-decoration:none';
      a.onclick = () => {
        try {
          sessionStorage.removeItem('tempo.classic');
        } catch {}
      };
      document.body.appendChild(a);
    });
    return;
  }
  html.classList.add('tempo-on');

  /* ---------------- tiny helpers ---------------- */
  function onReady(fn) {
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn();
  }
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('tempo.' + k);
        return v === null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('tempo.' + k, JSON.stringify(v));
      } catch {}
    },
  };
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  // Server fields may contain HTML; we only ever show plain text (parsed inertly, never injected).
  const txt = v => {
    if (v == null) return '';
    if (Array.isArray(v)) return v.map(txt).filter(Boolean).join(', ');
    if (typeof v === 'object') return txt(v.name ?? v.title ?? v.text ?? Object.values(v));
    const s = String(v).replace(/<br\s*\/?>/gi, '\n');
    return new DOMParser().parseFromString(s, 'text/html').body.textContent.trim();
  };
  // room/teacher/group come as [[id, name], ...]; a lone [id, name] pair is also tolerated. The id makes a chip clickable (as in the original).
  const pairs = v => {
    if (v == null || v === '') return [];
    const a = Array.isArray(v) ? v : typeof v === 'object' ? Object.values(v) : [v];
    return (a.length === 2 && typeof a[0] === 'number' && typeof a[1] === 'string' ? [a] : a)
      .map(x => (Array.isArray(x) ? { id: x[0], name: txt(x[1]) } : { id: null, name: txt(x) }))
      .filter(p => p.name);
  };
  /* ---------------- icons + subject colours ---------------- */
  const ICONS = {
    logo: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
    today: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
    home: '<path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9.5V20.5h13V9.5"/><path d="M10 20.5v-5h4v5"/>',
    work: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H19v14.5H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M8.5 9.5h7M8.5 13h5"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H19"/>',
    daybooks:
      '<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H11v16H5.5A2.5 2.5 0 0 0 3 21.5z"/><path d="M11 19h5.5A2.5 2.5 0 0 1 19 21.5V5.5A2.5 2.5 0 0 0 16.5 3H11"/>',
    week: '<rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M3 10h18M9 10v11M15 10v11"/>',
    grades: '<path d="M5 20v-8M12 20V4M19 20v-5"/>',
    homework: '<rect x="5" y="3" width="14" height="18" rx="3.5"/><path d="M9 8.5h6M9 12.5h6M9 16.5h3"/>',
    absences:
      '<circle cx="9" cy="8" r="4"/><path d="M2.5 21v-1.5A5.5 5.5 0 0 1 8 14h2a5.5 5.5 0 0 1 5.5 5.5V21M17.5 8H22"/>',
    menu: '<path d="M6.5 3v6a2.5 2.5 0 0 0 5 0V3M9 3v18M17.5 21V3c-2.6 1.6-3.8 4.6-3.8 8.2h3.8"/>',
    more: '<circle cx="5.5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5l-4.3-4.3"/>',
    moon: '<path d="M20.5 13.8A8.5 8.5 0 1 1 10.2 3.5a6.7 6.7 0 0 0 10.3 10.3z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.1 3.2 14.9 0 18M12 3c-3.2 3.1-3.2 14.9 0 18"/>',
    exit: '<path d="M9 21H5.5A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3H9M16 16.5l4.5-4.5L16 7.5M20.5 12H9"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 18l6-6-6-6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    out: '<path d="M7 17L17 7M8.5 7H17v8.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    warn: '<path d="M12 3.8l9.2 16H2.8z"/><path d="M12 10v4.2M12 17.2h.01"/>',
    door: '<rect x="6" y="3" width="12" height="18" rx="2.5"/><circle cx="14.5" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    users:
      '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20.5a6.5 6.5 0 0 1 13 0M16 5a3.5 3.5 0 0 1 0 7M18.5 14.5a6.5 6.5 0 0 1 3 6"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="3"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    download: '<path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5M4.5 20.5h15"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H19v17.5H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H19"/>',
    books:
      '<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H11v16H5.5A2.5 2.5 0 0 0 3 21.5z"/><path d="M11 19h5.5A2.5 2.5 0 0 1 19 21.5V5.5A2.5 2.5 0 0 0 16.5 3H11"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
    list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12M4 6.5h.01M4 12h.01M4 17.5h.01"/>',
    feedback:
      '<path d="M20.5 12a8.5 8.5 0 1 0-3.4 6.8L20.5 21l-.6-3.6A8.4 8.4 0 0 0 20.5 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8z"/>',
  };
  const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(ICONS)
    .map(
      ([k, v]) =>
        `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`,
    )
    .join('')}</svg>`;
  const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  // Colours: each subject and each teacher gets the least-used slot of a palette ordered so neighbours differ a lot (skips red = problems,
  // yellow = "now"); the choice is remembered, so colours stay stable. Anyone can pick any hue (wheel) for a subject; teacher colouring is Pro.
  const GRID = Array.from({ length: 24 }, (_, i) => 5 + i * 15); // every hue the picker offers, each in a vivid (k = 1) and a muted tone
  const TONES = [1, 0.55];
  const AUTO = GRID.filter(h => h > 30 && h < 340).flatMap(h => TONES.map(k => [h, k])); // automatic picks skip red (= problems)
  let hcol = store.get('hcol3', {});
  // New subject/teacher: the colour farthest from those already used for that kind (hue distance, +40 when the tone differs).
  const slot = key => {
    if (!Object.hasOwn(hcol, key)) {
      const used = Object.entries(hcol)
        .filter(([k]) => k[0] === key[0])
        .map(([, v]) => v);
      const gap = ([h, k]) =>
        Math.min(
          360,
          ...used.map(([u, uk]) => {
            const d = Math.abs(h - u) % 360;
            return Math.min(d, 360 - d) + (k !== uk ? 40 : 0);
          }),
        );
      hcol[key] = AUTO.reduce((b, c) => (gap(c) > gap(b) ? c : b));
      store.set('hcol3', hcol);
    }
    return hcol[key];
  };
  const css = key => {
    const [h, k] = slot(key);
    return `--h:${h};--k:${k}`;
  };
  const hue = s => css('s:' + s);
  const teacherHue = n => css('t:' + n);
  const colorBy = () => (isPro() && store.get('colorby', 'subject') === 'teacher' ? 'teacher' : 'subject');
  const evCss = e => {
    // CSS variables for a lesson: by subject (default) or by its first teacher; no teacher = grey
    if (colorBy() !== 'teacher') return `${hue(e.title)}`;
    const n = e.teachers[0]?.name;
    return n ? teacherHue(n) : '--h:0;--k:0';
  };
  const favs = () => store.get('favs', []);
  const isFav = x => favs().some(f => f.type === x.type && f.id === x.id);
  const list = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
  const iso = d =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // A date the portal writes (2026-12-09, 9.12.2026, 2026-12-09 08:00) read as a local day, not as UTC — an ISO day parsed
  // as UTC would land on the day before in Estonia and put a test on the wrong day.
  const parseDate = s => {
    const t = String(s ?? '').trim();
    let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
    m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    return new Date(t);
  };
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const monday = d => {
    const x = startOfDay(d);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  };
  const addDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  };
  const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  /* ---------------- i18n ---------------- */
  const I18N = {
    et: {
      today: 'Täna',
      week: 'Nädal',
      grades: 'Hinded',
      homework: 'Kodutööd',
      absences: 'Puudumised',
      menu: 'Menüü',
      more: 'Veel',
      hello: 'Tere',
      loading: 'Laen…',
      retry: 'Proovi uuesti',
      err: 'Andmete laadimine ebaõnnestus',
      lessons_today: 'Tänased tunnid',
      no_lessons: 'Tunde pole.',
      now: 'Praegu',
      change: 'Muudatus',
      due_soon: 'Tähtajad',
      nothing_due: 'Kõik tehtud.',
      latest_grades: 'Viimased hinded',
      no_grades: 'Hindeid pole veel.',
      absences_card: 'Puudumised',
      lesson_n: 'tund',
      lede: (l, h) =>
        `Täna on <b>${l}</b> ${l === 1 ? 'tund' : 'tundi'} ja <b>${h}</b> ${h === 1 ? 'tähtaeg' : 'tähtaega'} lähipäevil.`,
      par: 'samal ajal',
      prev: 'Eelmine nädal',
      next: 'Järgmine nädal',
      search: 'Otsi',
      menu_nav: 'Peamenüü',
      wrong: 'Midagi puudu või valesti?',
      raw_link: 'Vaata toorandmeid',
      none: 'Tähtaegu pole',
      this_week: 'Käesolev nädal',
      daybooks: 'Päevikud',
      works: 'Tööd',
      elective: 'valikaine',
      db: 'päevik',
      work_test: 'Kontrolltöö',
      work_tests: 'Kontrolltööd',
      work_hw: 'Kodutöö',
      work_indep: 'Iseseisev töö',
      work_none: 'Lähipäevadel töid pole.',
      work_this_week: 'See nädal',
      work_next_week: 'Järgmine nädal',
      work_overdue: 'Tähtaeg möödas',
      db_n: 'päevikut',
      entry: 'sissekanne',
      entry_n: 'sissekanne',
      entries_n: 'sissekanne',
      entries_n2: 'sissekannet',
      db_last: 'Viimased sissekanded',
      db_entries: 'Sissekanded',
      db_new: 'Uus sissekanne',
      db_daybooks: 'Päevikud',
      db_none: 'Selle päeviku kohta sissekandeid pole.',
      db_show_all: 'Näita kõiki',
      db_show_less: 'Näita vähem',
      db_open: 'Vaata päeviku sissekandeid',
      db_close: 'Sulge päevik',
      db_content: 'Tunni sisu',
      db_hw: 'Kodutöö',
      db_grades: 'Hinded',
      db_feedback: 'Tunni tagasiside',
      db_notes: 'Märkused',
      db_given: 'Tunni tagasiside antud',
      db_give: 'Anna tunnile tagasisidet',
      db_good: 'Mis läks hästi',
      db_bad: 'Mis võiks paremini minna',
      db_send: 'Saada tagasiside',
      db_cancel: 'Tühista',
      db_sent: 'Aitäh! Tagasiside on salvestatud.',
      db_save_err: 'Tagasiside salvestamine ebaõnnestus. Proovi uuesti.',
      db_tests: 'Kontrolltööd',
      db_no_neg: 'Negatiivseid hindeid pole.',
      db_neg: 'Hinded, mis vajavad parandamist',
      db_subjects: 'Ained',
      db_search: 'Otsi päevikut või õpetajat…',
      db_empty: 'Otsingule vastavat päevikut pole.',
      db_entries_short: 'sissekanne',
      db_entries_short2: 'sissekannet',
      overdue: 'Hilinenud',
      tomorrow: 'Homme',
      later: 'Hiljem',
      mark_done: 'Märgi tehtud',
      done: 'tehtud',
      indep: 'Iseseisvad tööd',
      graded: 'hinnatakse',
      avg: 'Keskmine',
      count: 'Hindeid',
      neg: 'Negatiivseid',
      sort: 'Järjesta',
      by_recent: 'Uusimad',
      by_az: 'A–Z',
      by_avg: 'Keskmine',
      date: 'Kuupäev',
      teacher: 'Õpetaja',
      work: 'Töö',
      lesson: 'Tunni sisu',
      feedback: 'Tagasiside',
      notes: 'Märkused',
      grade: 'Hinne',
      close: 'Sulge',
      abs_total: 'Puudutud tunde',
      late: 'Hilinemisi',
      lessons: 'Tunde kokku',
      by_subject: 'Ainete kaupa',
      proofs: 'Selgitused ja avaldused',
      since: 'alates',
      place: 'Söögikoht',
      other_pages: 'Muud lehed',
      more_note: 'Need lehed avanevad algses portaalis (vormid, dokumendid, avaldused jm).',
      pro: 'Pro',
      unlock: 'Ava Pro',
      pro_on: 'Pro on aktiivne',
      lock_text: 'Osa Tempo Pro-st (5 € aastas).',
      pro_title: 'Tempo Pro',
      pro_sub: '5 € aastas. Töötab igas brauseris, kuhu oma kontoga sisse logid.',
      ics: 'Lisa kalendrisse',
      lede_free: n => `Täna on sul <b>${n}</b> ${n === 1 ? 'tund' : 'tundi'}.`,
      perks: [
        'Neli lisateemat: tume, must ja kaks kõrge kontrastiga',
        'Tunniplaan õpetajate kaupa värvitud, värvid saad ise valida',
        'Lemmik-tunniplaanid: õpetaja, rühm või ruum ühe klikiga',
        'Järgmise tunni loendur avalehel',
        'Lähenevad kodutööd ja viimased hinded avalehel',
        'Hinnete keskmine, statistika ja CSV eksport',
        'Puudumised ainete kaupa, protsendiga',
        'Nädala eksport kalendrisse (.ics)',
        'Kiirotsing (Ctrl+K)',
      ],
      login: 'Logi sisse',
      register: 'Loo konto',
      email: 'E-post',
      password: 'Parool (vähemalt 8 märki)',
      logout: 'Logi välja',
      subscribe: 'Telli Pro · 5 € aastas',
      price: '5 € aastas, uueneb automaatselt. Tühistada saab igal ajal.',
      paid_check: 'Olen maksnud, värskenda',
      manage: 'Halda tellimust',
      not_yet: 'Makset ei ole veel näha. Proovi mõne sekundi pärast uuesti.',
      pro_until: d => `Pro kehtib kuni ${d}`,
      pro_forever: 'Pro on sulle tasuta, tähtajata',
      e_exists: 'Selle e-postiga konto on juba olemas, logi sisse.',
      e_email: 'Kontrolli e-posti aadressi.',
      e_password: 'Parool peab olema vähemalt 8 märki.',
      e_bad: 'Vale e-post või parool.',
      e_net: 'Serveriga ei saanud ühendust. Proovi hetke pärast uuesti.',
      e_pay: 'Makselehe avamine ebaõnnestus. Proovi uuesti.',
      e_already: 'Sul on aktiivne tellimus juba olemas.',
      th: {
        light: 'Hele',
        dark: 'Tume',
        black: 'Must (OLED)',
        contrast: 'Kõrge kontrast, hele',
        'contrast-dark': 'Kõrge kontrast, tume',
      },
      by_subject: 'Aine järgi',
      by_teacher: 'Õpetaja järgi',
      no_teacher: 'Õpetajata',
      pick_color: 'Vali värv',
      color_reset: 'Lähtesta',
      color_reset_all: 'Lähtesta kõik',
      color_random: 'Juhuslik',
      color_hint: 'Toon ja küllastus järgivad su valikut, heledus kohandub teemaga, et tekst jääks loetavaks.',
      fav_add: 'Lisa lemmikuks',
      fav_del: 'Eemalda lemmikutest',
      csv: 'Ekspordi CSV',
      free_day: 'Rohkem tunde täna pole.',
      next_l: (n, tt, m) => `Järgmine: <b>${n}</b> kell ${tt} <small>(${m} pärast)</small>`,
      now_l: (n, tt) => `Praegu: <b>${n}</b> <small>kuni ${tt}</small>`,
      palette: 'Mine lehele või käivita käsk…',
      theme: 'Teema',
      lang: 'Keel',
      classic: 'Klassikaline vaade',
      refresh: 'Värskenda',
      raw: 'Toorandmed',
      no_data: 'Andmeid pole.',
      open_link: 'Ava link',
      no_menu: 'Menüü pole saadaval.',
      cats: {
        P: 'Pearoad',
        S: 'Supid',
        M: 'Magustoidud',
        J: 'Joogid',
        SO: 'Soojad road',
        KU: 'Külmad road',
        SU: 'Supid',
        MA: 'Magustoidud',
      },
      places: { diner: 'Söökla', restaurant: 'C-korpuse söökla', caffee: 'Õpperestoran Meliss' },
      allergens: 'Allergeenid',
      dataerr: 'Viga andmetes',
      null_msg: 'Tunni nimi puudub (null) — viga portaali andmetes, tund on siiski tunniplaanis.',
      par: n => `${n} korraga`,
      overlaps: n => `Samaaegsed tunnid: ${n} ${n === 1 ? 'rühm' : 'rühma'}`,
      group: 'Rühm',
      my_plan: 'Minu tunniplaan',
      not_public: 'See tunniplaan pole avalik.',
      canceled: 'Tund jäi ära',
      changed: 'Tund muutus',
      info: 'Lisainfo',
      estudy: 'E-õppe link',
      lunch: 'Lõuna',
      open_hint: 'Ava, et näha ruume ja õpetajaid',
      bad_rows: 'Vigased kirjed (kuupäev puudub)',
      time: 'Aeg',
      room: 'Ruum',
    },
    en: {
      today: 'Today',
      week: 'Week',
      grades: 'Grades',
      homework: 'Homework',
      absences: 'Absences',
      menu: 'Menu',
      more: 'More',
      hello: 'Hello',
      loading: 'Loading…',
      retry: 'Retry',
      err: 'Could not load data',
      lessons_today: "Today's lessons",
      no_lessons: 'No lessons.',
      now: 'Now',
      change: 'Change',
      due_soon: 'Due soon',
      nothing_due: 'All done.',
      latest_grades: 'Latest grades',
      no_grades: 'No grades yet.',
      absences_card: 'Absences',
      lesson_n: 'lesson',
      lede: (l, h) =>
        `You have <b>${l}</b> ${l === 1 ? 'lesson' : 'lessons'} today and <b>${h}</b> ${h === 1 ? 'deadline' : 'deadlines'} coming up.`,
      par: 'at once',
      prev: 'Previous week',
      next: 'Next week',
      search: 'Search',
      menu_nav: 'Main menu',
      wrong: 'Something missing or wrong?',
      raw_link: 'View raw data',
      none: 'Nothing due',
      this_week: 'This week',
      daybooks: 'Daybooks',
      works: 'Work',
      elective: 'elective',
      db: 'daybook',
      work_test: 'Test',
      work_tests: 'Tests',
      work_hw: 'Homework',
      work_indep: 'Independent work',
      work_none: 'No work coming up.',
      work_this_week: 'This week',
      work_next_week: 'Next week',
      work_overdue: 'Overdue',
      db_n: 'daybooks',
      entry: 'entry',
      entry_n: 'entry',
      entries_n: 'entries',
      entries_n2: 'entries',
      db_last: 'Latest entries',
      db_entries: 'Entries',
      db_new: 'New entry',
      db_daybooks: 'Daybooks',
      db_none: 'No entries for this daybook yet.',
      db_show_all: 'Show all',
      db_show_less: 'Show less',
      db_open: 'View daybook entries',
      db_close: 'Close daybook',
      db_content: 'Lesson content',
      db_hw: 'Homework',
      db_grades: 'Grades',
      db_feedback: 'Lesson feedback',
      db_notes: 'Notes',
      db_given: 'Your feedback',
      db_give: 'Give lesson feedback',
      db_good: 'What went well',
      db_bad: 'What could be better',
      db_send: 'Send feedback',
      db_cancel: 'Cancel',
      db_sent: 'Thank you! Your feedback was saved.',
      db_save_err: 'Could not save the feedback. Try again.',
      db_tests: 'Tests',
      db_no_neg: 'No negative grades.',
      db_neg: 'Grades to make up',
      db_subjects: 'Subjects',
      db_search: 'Search a daybook or a teacher…',
      db_empty: 'No daybook matches that search.',
      db_entries_short: 'entry',
      db_entries_short2: 'entries',
      overdue: 'Overdue',
      tomorrow: 'Tomorrow',
      later: 'Later',
      mark_done: 'Mark done',
      done: 'done',
      indep: 'Independent work',
      graded: 'graded',
      avg: 'Average',
      count: 'Grades',
      neg: 'Negative',
      sort: 'Sort',
      by_recent: 'Newest',
      by_az: 'A–Z',
      by_avg: 'Average',
      date: 'Date',
      teacher: 'Teacher',
      work: 'Assignment',
      lesson: 'Lesson',
      feedback: 'Feedback',
      notes: 'Notes',
      grade: 'Grade',
      close: 'Close',
      abs_total: 'Lessons missed',
      late: 'Late',
      lessons: 'Total lessons',
      by_subject: 'By subject',
      proofs: 'Excuses & applications',
      since: 'since',
      place: 'Place',
      other_pages: 'Other pages',
      more_note: 'These pages open in the original portal (forms, documents, applications, etc.).',
      pro: 'Pro',
      unlock: 'Unlock Pro',
      pro_on: 'Pro is active',
      lock_text: 'Part of Tempo Pro (€5 a year).',
      pro_title: 'Tempo Pro',
      pro_sub: '€5 a year. Works in every browser you sign in to with your account.',
      ics: 'Add to calendar',
      lede_free: n => `You have <b>${n}</b> ${n === 1 ? 'lesson' : 'lessons'} today.`,
      perks: [
        'Four extra themes: dark, black and two high-contrast',
        'Timetable coloured by teacher, with colours you can change',
        'Favourite timetables: a teacher, group or room in one click',
        'Next-lesson countdown on Today',
        'Homework due soon and latest grades on Today',
        'Grade average, statistics and CSV export',
        'Absences by subject, with percentages',
        'Export the week to your calendar (.ics)',
        'Quick search (Ctrl+K)',
      ],
      login: 'Log in',
      register: 'Create account',
      email: 'Email',
      password: 'Password (at least 8 characters)',
      logout: 'Log out',
      subscribe: 'Get Pro · €5 a year',
      price: '€5 a year, renews automatically. Cancel any time.',
      paid_check: "I've paid, refresh",
      manage: 'Manage subscription',
      not_yet: "The payment isn't visible yet. Try again in a few seconds.",
      pro_until: d => `Pro is active until ${d}`,
      pro_forever: 'Pro is free for you, no end date',
      e_exists: 'An account with this email already exists, log in instead.',
      e_email: 'Check the email address.',
      e_password: 'The password must be at least 8 characters.',
      e_bad: 'Wrong email or password.',
      e_net: 'Could not reach the server. Try again in a moment.',
      e_pay: 'Could not open the payment page. Try again.',
      e_already: 'You already have an active subscription.',
      th: {
        light: 'Light',
        dark: 'Dark',
        black: 'Black (OLED)',
        contrast: 'High contrast, light',
        'contrast-dark': 'High contrast, dark',
      },
      by_subject: 'By subject',
      by_teacher: 'By teacher',
      no_teacher: 'No teacher',
      pick_color: 'Pick a colour',
      color_reset: 'Reset',
      color_reset_all: 'Reset all',
      color_random: 'Random',
      color_hint: 'Hue and saturation follow your pick; lightness adapts to the theme so text stays readable.',
      fav_add: 'Add to favourites',
      fav_del: 'Remove from favourites',
      csv: 'Export CSV',
      free_day: 'No more lessons today.',
      next_l: (n, tt, m) => `Next: <b>${n}</b> at ${tt} <small>(in ${m})</small>`,
      now_l: (n, tt) => `Now: <b>${n}</b> <small>until ${tt}</small>`,
      palette: 'Go to a page or run a command…',
      theme: 'Theme',
      lang: 'Language',
      classic: 'Classic view',
      refresh: 'Refresh',
      raw: 'Raw data',
      no_data: 'No data.',
      open_link: 'Open link',
      no_menu: 'Menu is not available.',
      cats: {
        P: 'Mains',
        S: 'Soups',
        M: 'Desserts',
        J: 'Drinks',
        SO: 'Hot dishes',
        KU: 'Cold dishes',
        SU: 'Soups',
        MA: 'Desserts',
      },
      places: { diner: 'Canteen', restaurant: 'C-building canteen', caffee: 'Restaurant Meliss' },
      allergens: 'Allergens',
      dataerr: 'Data error',
      null_msg: 'Lesson name is missing (null) — a data error in the portal, but the lesson is still in the timetable.',
      par: n => `${n} at once`,
      overlaps: n => `Parallel lessons: ${n} ${n === 1 ? 'group' : 'groups'}`,
      group: 'Group',
      my_plan: 'My timetable',
      not_public: 'This timetable is not public.',
      canceled: 'Lesson cancelled',
      changed: 'Lesson changed',
      info: 'Info',
      estudy: 'E-study link',
      lunch: 'Lunch',
      open_hint: 'Open to see rooms and teachers',
      bad_rows: 'Broken records (no valid date)',
      time: 'Time',
      room: 'Room',
    },
  };
  let lang = store.get('lang', (navigator.language || '').toLowerCase().startsWith('et') ? 'et' : 'en');
  const t = k => I18N[lang][k] ?? I18N.en[k] ?? k;
  const locale = () => (lang === 'et' ? 'et-EE' : 'en-GB');
  const fmt = (d, o) => new Intl.DateTimeFormat(locale(), o).format(d);

  /* ---------------- API ---------------- */
  let me = null; // user_data from app_data
  const PAGE = {
    today: 'student_main',
    week: 'student_plan',
    grades: 'student_current_grades',
    homework: 'student_homework',
    absences: 'student_absences',
    menu: 'food_menu',
    daybooks: 'student_daybooks',
  };
  const raw = {};
  async function api(action, body = {}, { ids = true, key } = {}) {
    const p = { ...body };
    if (ids && me) {
      p.K_student_id ??= me.K_student_id;
      p.user_id ??= me.user_id;
    }
    p.page_name = PAGE[current] || 'student_main';
    const r = await fetch(API + action, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', API: action },
      body: JSON.stringify(p),
    });
    if (r.status === 401) throw new Error('auth');
    const j = await r.json();
    if (j?.status === 401) throw new Error('auth');
    if (j?.status >= 400 || j?.success === false || j?.error === 'SV_ERROR') throw new Error(j?.message || 'fail');
    raw[key || action] = j;
    return j;
  }
  const cache = new Map();
  function cached(key, fn, ttl = 5 * 60e3) {
    const c = cache.get(key);
    if (c && Date.now() - c.at < ttl) return c.p;
    const p = fn().catch(e => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, { at: Date.now(), p });
    return p;
  }
  // Whose timetable the Week page shows: own group (default), or a room / teacher / group picked by clicking a chip.
  let planTarget = { type: 'K_group', id: 0, name: '' };
  const ownTarget = () => ({ type: 'K_group', id: groupId(), name: '' });
  const isOwn = () => planTarget.type === 'K_group' && planTarget.id === groupId();
  const groupId = () => me?.study_info_array?.[me.active_marker]?.group_id ?? 0;

  /* ---------------- data loaders (normalised) ---------------- */
  // The portal files each request under the page it came from; a week plan for another page (Tööd needs the whole week at once)
  // says which one, so the server does not log a timetable request against the wrong page.
  const loadPlan = (mon, target = ownTarget(), page) =>
    cached(`plan${iso(mon)}${target.type}${target.id}${page || ''}`, async () => {
      const j = await api(
        'fc_week_plan',
        {
          K_group_id: groupId(),
          type: target.type,
          type_id: target.id,
          fc_start: iso(mon),
          ...(page ? { page_name: page } : {}),
        },
        { key: 'plan' },
      );
      if (j.not_public) {
        const np = [];
        np.notPublic = true;
        return np;
      }
      const ok = [],
        bad = [];
      for (const e of list(j.events)) {
        if (e.display === 'background') continue;
        const st = e.start ? parseDate(e.start) : null;
        if (!st || isNaN(st)) {
          bad.push(e);
          continue;
        }
        const x = e.extendedProps || {},
          ln = x.lesson_nr || {},
          name = txt(e.title);
        const rooms = pairs(x.room),
          teachers = pairs(x.teacher),
          groups = pairs(x.marker);
        ok.push({
          start: st,
          end: e.end && !isNaN(parseDate(e.end)) ? parseDate(e.end) : null,
          title: name || 'null',
          err: !name || name.toLowerCase() === 'null', // a "null" lesson is a server-side data error: still shown, flagged
          rooms,
          teachers,
          groups,
          room: rooms.map(r => r.name).join(', '),
          teacher: teachers.map(r => r.name).join(', '),
          from: ln.begin,
          to: ln.end,
          status: x.plan_change_info === 'x' ? 'x' : x.plan_change_info ? '!' : '', // portal: "x" = cancelled, "!" = changed
          dining: txt(x.dining), // lunch label attached to a lesson that spans lunch — NOT a separate event, never filter on it
          info: txt(x.additional_info),
          url: /^https?:\/\//i.test(x.e_study_url || '') ? x.e_study_url : '',
        });
      }
      ok.sort((a, b) => a.start - b.start);
      ok.bad = bad;
      return ok;
    });

  // "all: true" asks the server for every homework / independent work of the period, not only the last two weeks.
  const loadHomework = (action = 'homework_data', all = false) =>
    cached(action + (all ? ':all' : ''), async () => {
      const j = await api(action, { all });
      const hw = j.homework ?? j.independent_work ?? {};
      const out = [];
      for (const [date, items] of Object.entries(hw.new ?? {})) {
        for (const it of list(items)) {
          const text = txt(String(it.work_description?.text ?? it.work_description ?? '').split('##_')[0]);
          out.push({
            date: String(date).slice(0, 10),
            subject: txt(it.daybook_title ?? it.title),
            text,
            teachers: txt(it.teacher),
            teacher: txt(it.teacher),
            graded: !!it.will_be_graded,
            neg: it.neg_grade || '',
            kind: action === 'independent_work_data' ? 'indep' : 'hw',
            raw: it,
          });
        }
      }
      return out.sort((a, b) => a.date.localeCompare(b.date));
    });
  const loadTests = () =>
    cached('tests', async () => {
      // kontrolltööd, as the portal's daybooks page lists them
      const j = await api('get_daybooks_data', {});
      // The portal writes dates as YYYY-MM-DD; keep one shape so both views compare and sort them the same way.
      const d8 = v => {
        const m = String(v ?? '').match(/(\d{4})-(\d{2})-(\d{2})/);
        return m ? `${m[1]}-${m[2]}-${m[3]}` : String(v ?? '');
      };
      return list(j.tests_data).map(x => ({
        date: d8(x.date),
        teachers: txt(x.teachers),
        teacher: txt(x.teachers),
        module: txt(x.module_name),
        desc: txt(x.description),
        subject: txt(x.module_name),
        text: txt(x.description),
        kind: 'test',
      }));
    });
  const doneSet = () => new Set(store.get('done', []));
  const hwKey = h => `${h.date}|${h.subject}|${h.text.slice(0, 40)}`;

  /* ---------------- daybooks (päevikud) ---------------- */
  // GET_DAYBOOKS_DATA is one response with everything the page needs: every daybook of the student, their latest entries,
  // the tests, and the daybooks of earlier periods with negative grades. Entry text comes as HTML, so it is parsed inertly.
  const links = v =>
    [...new DOMParser().parseFromString(String(v ?? ''), 'text/html').body.querySelectorAll('a[href]')]
      .map(a => ({ url: a.getAttribute('href'), name: a.textContent.trim() || a.getAttribute('href') }))
      .filter(l => /^https?:/i.test(l.url));
  // The portal writes "##_0", "##_1" ... into a text where a link icon belongs and keeps the addresses in a separate list on the
  // same record. Which field holds that list is not documented, so take every web address outside the description, preferring
  // fields that look like link lists.
  const PLACEHOLDER = /##_(\d+)/g;
  const placeholderUrls = record => {
    const found = [];
    const walk = (value, key) => {
      if (typeof value === 'string') {
        if (/^https?:\/\//i.test(value.trim())) found.push({ key, url: value.trim() });
      } else if (value && typeof value === 'object') {
        Object.entries(value).forEach(([k, v]) => walk(v, Array.isArray(value) ? key : k));
      }
    };
    Object.entries(record ?? {}).forEach(([k, v]) => k !== 'description' && walk(v, k));
    const linkLike = found.filter(f => /link|url|href|file|attach/i.test(f.key));
    return [...new Set((linkLike.length ? linkLike : found).map(f => f.url))];
  };
  // Escaped text with each placeholder turned into a link icon; a placeholder without an address is dropped.
  const linkedText = (text, urls) =>
    esc(text).replace(PLACEHOLDER, (_, i) =>
      urls[i]
        ? ` <a class="lnk inline-link" href="${esc(urls[i])}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t('open_link'))}">${ic('out', 'xs')}</a>`
        : '',
    );
  const dbEntry = (e, date) => ({
    date,
    teacher: txt(e?.teacher),
    content: txt(e?.description),
    homework: txt(e?.homework?.text ?? e?.homework),
    hwUntil: txt(e?.homework_timeline),
    grades: list(e?.grades).map(g => ({ grade: txt(g?.grade), neg: !!g?.is_negative, type: g?.lesson_type })),
    feedback: txt(e?.grade_feedback),
    notes: txt(e?.notes),
    topics: txt(e?.lesson_topics),
    absence: txt(e?.absence),
    links: links(e?.description),
    urls: placeholderUrls(e).length ? placeholderUrls(e) : links(e?.description).map(l => l.url),
    feedbackEnabled: !!e?.feedback_enabled,
    given: { good: txt(e?.lesson_feedback?.lesson_feedback_good), bad: txt(e?.lesson_feedback?.lesson_feedback_bad) },
    raw: e,
  });
  const loadDaybooks = () =>
    cached('daybooks', async () => {
      const j = await api('get_daybooks_data', {});
      const db = d => ({
        id: d.daybook_id,
        name: txt(d.daybook_name || d.module_name || d.subject_name),
        module: txt(d.module_name),
        subject: txt(d.subject_name || d.module_name || d.daybook_name),
        teachers: txt(d.teachers),
        used: txt(d.used_types),
        elective: !!d.is_elective,
        lessons: +d.lesson_size || 0,
        isModule: !!d.is_module,
        neg: txt(d.neg_grade),
        raw: d,
      });
      const bySubject = new Map(),
        groups = [];
      for (const row of list(j.daybooks_data)) {
        if (row?.is_module && list(row.daybooks).length) {
          const g = { module: txt(row.subject_name), items: row.daybooks.map(db) };
          groups.push(g);
          g.items.forEach(d => bySubject.set(d.id, { ...d, group: g.module }));
        } else if (row?.daybook_id) {
          const d = db(row);
          bySubject.set(d.id, d);
          groups.push({ module: '', items: [d] });
        }
      }
      const latest = new Map(); // daybook id -> { entries: [{date, items}], count } from the "latest entries" blocks
      for (const [date, items] of Object.entries(j.last_records ?? {})) {
        for (const it of list(items)) {
          const id = it?.daybook_id;
          if (!id) continue;
          if (!latest.has(id)) latest.set(id, { entries: [], count: 0 });
          const L = latest.get(id);
          const day = L.entries.find(x => x.date === date) ?? { date, items: [] };
          if (!L.entries.includes(day)) L.entries.push(day);
          day.items.push(dbEntry(it, date));
          L.count++;
        }
      }
      latest.forEach((L, id) => L.entries.sort((a, b) => String(b.date).localeCompare(String(a.date))));
      const count = m => Object.values(m ?? {}).reduce((a, v) => a + list(v).length, 0);
      const entryCount = Object.values(j.last_records ?? {}).reduce((a, v) => a + list(v).length, 0);
      const idOf = x => txt(x.daybook ?? x.module_name); // last_records items name the daybook by title, not by id
      const perDb = new Map(); // daybook title -> how many entries the portal sent (the only honest "sissekanne" number there)
      for (const items of Object.values(j.last_records ?? {}))
        for (const it of list(items)) perDb.set(idOf(it), (perDb.get(idOf(it)) || 0) + 1);
      return {
        bySubject,
        groups: groups.filter(g => g.items.length),
        latest,
        perDb,
        entryCount,
        tests: list(j.tests_data).map(x => ({
          date: txt(x.date),
          teachers: txt(x.teachers),
          module: txt(x.module_name),
          desc: txt(x.description),
          kind: 'test',
        })),
        debts: list(j.prev_ungraded_daybooks).map(row => ({
          module: txt(row.subject_name),
          items: list(row.daybooks).map(db),
        })),
        total: bySubject.size,
        raw: j,
        _count: count,
      };
    });
  // One daybook's entries: daybook_records_data gives { records: { "<date>": { daybookList: [...] } }, tests_data }.
  const loadRecords = id =>
    cached(
      `db${id}`,
      async () => {
        const j = await api('daybook_records_data', { daybook_id: id }, { key: 'daybook_records' });
        const entries = Object.entries(j.records ?? {})
          .map(([date, day]) => ({ date, items: list(day?.daybookList).map(e => dbEntry(e, date)) }))
          .sort((a, b) => String(b.date).localeCompare(String(a.date)));
        return {
          entries,
          tests: list(j.tests_data).map(x => ({
            date: txt(x.date),
            teachers: txt(x.teachers),
            desc: txt(x.description),
          })),
        };
      },
      2 * 60e3,
    );
  const dbDay = d => {
    const x = parseDate(d);
    return isNaN(x) ? String(d) : fmt(x, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  };
  const dbShort = d => {
    const x = parseDate(d);
    return isNaN(x) ? String(d) : fmt(x, { day: 'numeric', month: 'short' });
  };
  const dbDate = d => {
    const x = parseDate(d);
    return isNaN(x) ? String(d) : fmt(x, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }; // 09.12.2026, as the portal writes it
  // a daybook is opened by id from the list; the page keeps its id in the URL hash (#/daybooks?db=12) so a reload reopens it
  const openDaybook = async (id, name) => {
    dbSel = { id, name };
    if (location.hash !== `#/daybooks?db=${id}`) {
      location.hash = `#/daybooks?db=${id}`;
      return;
    } // route() draws it
    view.innerHTML = `<div class="sk"></div><div class="sk" style="width:70%"></div>`;
    let r;
    try {
      r = await loadRecords(id);
    } catch (e) {
      return fail(view, e);
    }
    drawDaybook(id, name, r);
  };
  // The daybook itself: every entry date as a row, newest first, each row opening into the entries of that date.
  // Same facts as the portal's modal, but a full page: readable width, one card per entry, feedback where it belongs.
  function drawDaybook(id, name, r) {
    const meta = dbData()?.bySubject.get(id);
    const neg = r.entries.flatMap(x => x.items.flatMap(e => e.grades)).filter(g => g.neg).length;
    const open = r.entries[0]?.date ?? '';
    const nEntries = r.entries.reduce((a, x) => a + x.items.length, 0);
    view.innerHTML =
      head(
        [meta?.module && meta.module !== name ? meta.module : '', meta?.teachers, meta?.used]
          .filter(Boolean)
          .join(' · '),
        name || t('daybooks'),
        `<a class="btn" href="#/homework">${ic('work')}${esc(t('works'))}</a><button class="btn" data-act="dblist">${ic('chevL')}${esc(t('daybooks'))}</button>`,
      ) +
      (r.tests.length
        ? `<section class="card db-tests"><h2>${ic('list')}${esc(t('db_tests'))}</h2><ul class="rows">${r.tests.map(x => `<li><i class="dot sc" style="${hue(name)}"></i><span class="grow"><b>${esc(x.desc || '')}</b><small>${esc([dbShort(x.date), x.teachers].filter(Boolean).join(' · '))}</small></span>${dbDueTag(x.date)}</li>`).join('')}</ul></section>`
        : '') +
      (!r.entries.length
        ? `<p class="empty">${esc(t('db_none'))}</p>`
        : `<div class="dbstats"><span class="pill">${nOf(nEntries, t('entry'), t('entries_n2'))}</span>${neg ? `<span class="pill bad">${ic('warn')}${esc(t('db_neg'))}: ${neg}</span>` : ''}</div>
        <ol class="dbdays dbpage">${r.entries
          .map(
            day => `<li><details ${day.date === open ? 'open' : ''}><summary><span class="m">${ic('calendar')}${esc(dbDay(day.date))}</span><span class="grow"></span><span class="pill">${nOf(day.items.length, t('entry'), t('entries_n2'))}</span>${day.items.some(e => e.grades.some(g => g.neg)) ? ic('warn', 'xs sig') : ''}${ic('chevD', 'chev')}</summary>
          <div class="dbbody">${day.items.map((e, i) => dbEntryHtml({ ...e, dbId: id, idx: i, date: day.date }, { records: true })).join('')}</div></details></li>`,
          )
          .join('')}</ol>`);
    document.title = `${name || t('daybooks')} · Tempo`;
  }
  const nOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  // A due date as a tag: red when it has passed, yellow for today, plain otherwise — the same signal as on the Tööd board.
  const dbDueTag = date => {
    const x = parseDate(date);
    if (!date || isNaN(x)) return '';
    const n = Math.round((startOfDay(x) - startOfDay(new Date())) / 864e5);
    const cls = n < 0 ? 'bad' : n === 0 ? 'now' : '';
    return `<span class="tag ${cls}">${ic('calendar')}${esc(dbShort(date))}</span>`;
  };

  const loadGrades = () =>
    cached('grades', async () => {
      const j = await api('current_grades_data', {});
      const subjects = [];
      for (const mod of list(j.current_grades)) {
        for (const db of list(mod.daybooks)) {
          const grades = list(db.current_grades)
            .map(g => ({
              grade: txt(g.grade),
              date: g.date,
              teacher: txt(g.teacher),
              desc: txt(g.description),
              neg: !!g.is_negative,
              type: g.lesson_type,
              daybook_id: g.daybook_id,
              lesson_id: g.K_lesson_id,
            }))
            .sort((a, b) => String(a.date).localeCompare(String(b.date)));
          const nums = grades.map(g => parseFloat(g.grade)).filter(n => n >= 1 && n <= 5);
          subjects.push({
            name: txt(db.name),
            module: txt(mod.module_name),
            grades,
            avg: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null,
            hasNeg: grades.some(g => g.neg),
            last: grades.at(-1)?.date || '',
          });
        }
      }
      return subjects;
    });

  const academicStart = () => {
    const n = new Date();
    return new Date(n.getMonth() >= 7 ? n.getFullYear() : n.getFullYear() - 1, 7, 1);
  };
  const loadAbsences = () =>
    cached('abs', async () => {
      const j = await api('absences_data', { date_from: iso(academicStart()), date_to: iso(new Date()) });
      const d = j.data ?? {};
      const subjects = Object.entries(d.lessons_list?.lessons_absences_array ?? {})
        .map(([name, v]) => ({
          name,
          abs: +v?.absences_total || 0,
          late: +(v?.late_total ?? v?.lessons_late) || 0,
          total: +v?.lessons_size_total || 0,
        }))
        .sort((a, b) => b.abs - a.abs);
      const ap = d.absences_proofs_and_applications_list ?? {};
      const proofs = [...list(ap.proofs_list), ...list(ap.applications_list)].map(p => ({
        title: txt(p.K_absence_proof_title),
        from: p.K_absence_proof_begin,
        to: p.K_absence_proof_end,
        status: txt(p.K_absence_proof_status),
      }));
      return {
        subjects,
        proofs,
        abs: subjects.reduce((a, s) => a + s.abs, 0),
        late: subjects.reduce((a, s) => a + s.late, 0),
        total: subjects.reduce((a, s) => a + s.total, 0),
      };
    });

  const loadMenu = () =>
    cached('menu', async () => {
      const j = await api('get_food_menu', {});
      const toPlace = (name, o) => {
        if (!o || typeof o !== 'object') return null;
        const cats = Object.entries(o)
          .map(([k, v]) => [k, list(v).filter(x => x && typeof x === 'object' && x.name)])
          .filter(([, v]) => v.length);
        return cats.length ? { name, cats, note: txt(o.description) } : null;
      };
      const out = [];
      for (const [key, v] of Object.entries(j)) {
        if (!['diner', 'restaurant', 'caffee'].includes(key)) continue;
        if (Array.isArray(v))
          v.forEach(p => {
            const x = toPlace(p.dining_place_name || t('places')[key] || key, p);
            if (x) out.push(x);
          });
        else {
          const x = toPlace(t('places')[key] || key, v);
          if (x) out.push(x);
        }
      }
      return out;
    });

  /* ---------------- shell ---------------- */
  const NAV = ['today', 'week', 'daybooks', 'grades', 'homework', 'absences', 'menu', 'more'];
  const PATHS = {
    '/': 'today',
    '/tunniplaan': 'week',
    '/kodused_ylesanded': 'homework',
    '/jooksvad_hinded': 'grades',
    '/puudumised': 'absences',
    '/toidumenyy': 'menu',
  };
  const MORE = [
    ['/minu_andmed', 'Minu andmed', 'My data'],
    ['/kokkuvotvad_hinded', 'Kokkuvõtvad hinded', 'Summary grades'],
    ['/iseseisvad_tood', 'Iseseisvad tööd', 'Independent work'],
    ['/oppematerjalid', 'Õppematerjalid', 'Study materials'],
    ['/konsultatsioonid', 'Konsultatsioonid', 'Consultations'],
    ['/valikained', 'Valikained', 'Electives'],
    ['/individuaalne_oppekava', 'Individuaalne õppekava', 'Individual curriculum'],
    ['/opiabi', 'Õpiabi', 'Learning assistance'],
    ['/vota', 'VÕTA', 'APEL'],
    ['/toetused', 'Toetused', 'Subsidies'],
    ['/avaldused', 'Avaldused', 'Applications'],
    ['/dokumendid', 'Dokumendid', 'Documents'],
    ['/praktika', 'Praktika', 'Practice'],
    ['/oppetooraafik', 'Õppetöögraafik', 'Study schedule'],
    ['/labitud_teema_tagasiside', 'Teema tagasiside', 'Subject feedback'],
    ['/kusitlus', 'Küsitlused', 'Polls'],
    ['/haaletus', 'Hääletus', 'Voting'],
    ['/toidumenyy_valjas', 'Menüü (väljas)', 'Menu (outside)'],
  ];

  let host,
    shadow,
    root,
    view,
    current = 'today',
    tok = 0;
  const $ = s => shadow.querySelector(s);
  let acct = null; // {email, until, paid, exp}: only ever set from a statement the server signed
  const isPro = () => !!acct && acct.until > Date.now() && acct.exp > Date.now();
  const PRO_ACTIONS = new Set(['csv', 'fav', 'ics']);
  const THEMES = ['light', 'dark', 'black', 'contrast', 'contrast-dark'];
  const theme = () => {
    const x = store.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    return isPro() && THEMES.includes(x) ? x : 'light';
  };

  function mount() {
    host = document.createElement('div');
    host.id = 'tempo-host';
    shadow = host.attachShadow({ mode: 'open' });
    // CSS is embedded in style.js (generated from tempo.css): no extra file request, so a page CSP or a failed load cannot leave the UI unstyled.
    const css = globalThis.__TEMPO_CSS || '';
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      const st = document.createElement('style');
      st.textContent = css;
      shadow.append(st);
    }
    root = document.createElement('div');
    root.className = 'root';
    shadow.append(root);
    // The login form lives in the page's normal DOM (shown inside the sheet through a <slot>): password managers such as Proton Pass
    // only look for forms there, not inside a shadow root. Custom properties still reach it, because the slot sits inside .root.
    const lf = document.createElement('style');
    lf.textContent = `#tempo-host form.auth{display:grid;gap:10px;margin:14px 0 0;font:inherit;color:var(--ink)}
#tempo-host form.auth input{box-sizing:border-box;width:100%;min-height:48px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:16px;min-width:0}
#tempo-host form.auth input::placeholder{color:var(--mute)}
#tempo-host form.auth .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#tempo-host form.auth button{min-height:48px;padding:0 18px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-weight:600;font-size:16px;cursor:pointer}
#tempo-host form.auth button.primary{background:var(--pri);color:var(--pri-ink);border-color:var(--pri)}
#tempo-host form.auth :focus-visible{outline:3px solid var(--pri);outline-offset:2px}`;
    host.append(lf);
    document.body.appendChild(host);
    root.addEventListener('pointerdown', e => (pressedOnBackdrop = e.target instanceof HTMLDialogElement));
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('submit', e => e.preventDefault());
    addEventListener('focus', onFocus);
    document.addEventListener('keydown', onKey);
    addEventListener('hashchange', route);
    renderShell();
  }

  function renderShell() {
    root.dataset.theme = theme();
    root.lang = lang;
    const name = txt(`${me.firstname ?? ''} ${me.lastname ?? ''}`);
    const initials = name
      .split(/\s+/)
      .map(w => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    root.innerHTML = `${SPRITE}
      <div class="app">
        <aside class="rail">
          <a class="brand" href="#/today">${ic('logo', 'mark')}<span>Tempo</span></a>
          <nav aria-label="${esc(t('menu_nav'))}">${NAV.map(id => `<a href="#/${id}" data-nav="${id}">${ic(id)}<span>${esc(t(id))}</span></a>`).join('')}</nav>
          <div class="rail-foot">
            <div class="who"><span class="avatar" aria-hidden="true">${esc(initials)}</span><span>${esc(name)}</span></div>
            <button data-act="pro" class="pro-btn">${ic(isPro() ? 'check' : 'lock')}<span>${esc(isPro() ? t('pro_on') : t('unlock'))}</span></button>
            <button data-act="palette">${ic('search')}<span>${esc(t('search'))}</span><kbd>Ctrl K</kbd></button>
            <button data-act="theme">${ic('moon')}<span>${esc(t('theme'))}</span></button>
            <button data-act="lang">${ic('globe')}<span>${lang === 'et' ? 'Eesti' : 'English'}</span></button>
            <button data-act="classic">${ic('exit')}<span>${esc(t('classic'))}</span></button>
          </div>
        </aside>
        <main tabindex="-1"><div id="view"></div><p class="foot">${esc(t('wrong'))} <button class="link" data-act="raw">${esc(t('raw_link'))}</button></p></main>
      </div>
      <dialog id="sheet"></dialog><dialog id="pal" class="pal"></dialog>`;
    view = $('#view');
    route();
  }

  /* ---------------- router ---------------- */
  const VIEWS = {
    today: viewToday,
    week: viewWeek,
    daybooks: viewDaybooks,
    grades: viewGrades,
    homework: viewHomework,
    absences: viewAbsences,
    menu: viewMenu,
    more: viewMore,
  };
  async function route() {
    const h = location.hash.replace(/^#\//, '');
    const id = h.split('?')[0];
    current = VIEWS[id] ? id : 'today';
    if (current !== 'week') planTarget = ownTarget(); // leaving the Week page returns to your own timetable
    if (current !== 'daybooks') dbSel = null;
    const my = ++tok;
    shadow
      .querySelectorAll('[data-nav]')
      .forEach(a =>
        a.dataset.nav === current ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'),
      );
    document.title = `${t(current)} · Tempo`;
    $('main').classList.toggle('full', current === 'week');
    $('.foot').hidden = current === 'more';
    view.innerHTML = `<div class="sk"></div><div class="sk" style="width:60%"></div>`;
    const db = current === 'daybooks' ? +(new URLSearchParams(h.split('?')[1] || '').get('db') || 0) : 0;
    if (db) dbSel = { id: db, name: dbNameOf(db) };
    try {
      await (db ? openDaybook(db, dbSel.name) : VIEWS[current](view, () => my === tok));
    } catch (e) {
      if (my === tok) fail(view, e);
    }
    root.scrollTop = 0;
  }
  const alive = my => my();
  function fail(el, e) {
    if (e?.message === 'auth') {
      el.innerHTML = `<p class="err">Session expired — <a href="${ORIGIN}/" onclick="sessionStorage.setItem('tempo.classic','1')" style="text-decoration:underline">log in</a> and reload.</p>`;
      return;
    }
    // Say what failed, in one short line: "homework_data: fail" tells the cause, "could not load" does not.
    const why = e?.message && e.message !== 'fail' ? e.message : 'portal error';
    el.innerHTML = `<p class="err">${esc(t('err'))} <small class="errwhy">(${esc(why)})</small> <button class="btn ghost" data-act="reload">${esc(t('retry'))}</button></p>`;
  }
  const head = (sub, title, actions = '', refresh = true) =>
    `<div class="pagehead"><div><p class="sub">${esc(sub)}</p><h1>${esc(title)}</h1></div><div class="actions">${actions}${refresh ? `<button class="icon-btn" data-act="reload" aria-label="${esc(t('refresh'))}" title="${esc(t('refresh'))}">${ic('refresh')}</button>` : ''}</div></div>`;
  const skel = '<div class="sk"></div><div class="sk" style="width:70%"></div><div class="sk" style="width:85%"></div>';

  /* ---------------- shared renderers ---------------- */
  const endOf = e => e.end || new Date(+e.start + 45 * 6e4);
  // Groups lessons that overlap in time (chained overlaps count as one group) so parallel lessons can be shown as one collapsible block.
  function clusters(evs) {
    const out = [];
    let end = 0;
    for (const e of [...evs].sort((a, b) => a.start - b.start)) {
      if (out.length && +e.start < end) {
        out.at(-1).push(e);
        end = Math.max(end, +endOf(e));
      } else {
        out.push([e]);
        end = +endOf(e);
      }
    }
    return out;
  }
  const groupNames = g => {
    const m = new Map();
    g.forEach(e => m.set(e.title, (m.get(e.title) || 0) + 1));
    return [...m].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n));
  };
  const groupSpan = g => [new Date(Math.min(...g.map(e => +e.start))), new Date(Math.max(...g.map(e => +endOf(e))))];
  const state = (e, now) => (e.end && now >= e.start && now < e.end ? 'now' : e.end && now >= e.end ? 'past' : '');
  const tgt = (type, p) =>
    Number.isInteger(p.id)
      ? `<button class="lnk" data-act="target" data-type="${type}" data-id="${p.id}" data-name="${esc(p.name)}">${esc(p.name)}</button>`
      : esc(p.name);
  const m = (icon, inner) => `<span class="m">${ic(icon)}${inner}</span>`;
  const meta = (e, groups = !isOwn()) =>
    [
      ...e.rooms.map(p => m('door', tgt('room', p))),
      ...e.teachers.map(p => m('user', tgt('teacher', p))),
      ...(groups ? e.groups.map(p => m('users', tgt('K_group', p))) : []),
    ].join('');
  const tagsOf = (e, now) => {
    const nr = e.from ? (e.to && e.to !== e.from ? `${e.from}–${e.to}` : e.from) : '';
    return [
      state(e, now) === 'now' ? `<span class="tag now"><i class="live"></i>${esc(t('now'))}</span>` : '',
      nr ? `<span class="tag">${nr}. ${esc(t('lesson_n'))}</span>` : '',
      e.status === 'x'
        ? `<span class="tag cx">${esc(t('canceled'))}</span>`
        : e.status
          ? `<span class="tag chg">${esc(t('changed'))}</span>`
          : '',
      e.dining ? `<span class="tag">${ic('menu')}${esc(e.dining)}</span>` : '',
      e.err ? `<span class="tag bad">${ic('warn')}${esc(t('dataerr'))}</span>` : '',
    ].join('');
  };
  function timeline(events, now = new Date()) {
    if (!events.length) return `<p class="empty">${esc(t('no_lessons'))}</p>`;
    return `<ol class="tl">${clusters(events)
      .map(g => {
        const [from, to] = groupSpan(g);
        const time = `<time>${hhmm(from)}${g.length > 1 || g[0].end ? `<small>${hhmm(to)}</small>` : ''}</time>`;
        if (g.length === 1) {
          const e = g[0];
          return `<li class="${state(e, now)} ${e.status === 'x' ? 'cx' : ''}">${time}<div class="lesson ${e.err ? 'bad' : 'sc'}" style="${evCss(e)}"><b>${esc(e.title)}</b><p class="meta">${meta(e)}</p><div class="tags">${tagsOf(e, now)}</div></div></li>`;
        }
        return `<li class="grp ${g.some(e => state(e, now) === 'now') ? 'now' : g.every(e => state(e, now) === 'past') ? 'past' : ''}">${time}
        <details><summary title="${esc(t('open_hint'))}"><span class="tag par">${ic('layers')}${esc(I18N[lang].par(g.length))}</span><b>${esc(groupNames(g).join(', '))}</b>${ic('chevD', 'chev')}</summary>
        <ul class="subl">${g.map(e => `<li class="lesson ${e.err ? 'bad' : 'sc'} ${e.status === 'x' ? 'cx' : ''}" style="${evCss(e)}"><b>${esc(e.title)}</b><p class="meta">${m('clock', `${hhmm(e.start)}${e.end ? '–' + hhmm(e.end) : ''}`)}${meta(e)}</p><div class="tags">${tagsOf(e, now)}</div></li>`).join('')}</ul></details></li>`;
      })
      .join('')}</ol>`;
  }
  const chip = (g, i, cls = '') =>
    `<button class="chip ${g.neg ? 'neg' : ''} ${/^\d(\.\d)?$/.test(g.grade) ? '' : 'txt'} ${cls}" data-act="grade" data-s="${i[0]}" data-g="${i[1]}" title="${esc(g.date)}">${esc(g.grade)}</button>`;
  const daysUntil = (date, today) => Math.round((startOfDay(parseDate(date)) - today) / 864e5);
  const dueLabel = (date, today) => {
    const n = daysUntil(date, today);
    return n < 0
      ? t('overdue')
      : n === 0
        ? t('today')
        : n === 1
          ? t('tomorrow')
          : fmt(parseDate(date), { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const workKindLabel = h =>
    `<span class="tag k-${h.kind}">${esc(t(h.kind === 'test' ? 'work_test' : h.kind === 'indep' ? 'work_indep' : 'work_hw'))}</span>`;

  // The Tööd card: tests, homework and independent work together, two weeks ahead (the portal spreads them over three pages).
  async function upcomingWork(today) {
    const done = doneSet();
    const [tests, hw, indep] = await Promise.all([
      loadTests().catch(() => []),
      loadHomework('homework_data'),
      loadHomework('independent_work_data').catch(() => []),
    ]);
    const items = [...tests, ...hw, ...indep]
      .filter(h => h.date && !done.has(hwKey(h)) && daysUntil(h.date, today) <= 13)
      .sort((a, b) => parseDate(a.date) - parseDate(b.date));
    const row = h => {
      const detail = [h.text, h.teachers].filter(Boolean).join(' · ').slice(0, 80);
      return `<li class="${parseDate(h.date) < today ? 'over' : ''}"><i class="dot sc" style="${hue(h.subject)}"></i><span class="grow"><b>${esc(h.subject)}</b><small>${esc(detail)}</small></span>${workKindLabel(h)}<small class="when">${esc(dueLabel(h.date, today))}</small></li>`;
    };
    return {
      n: items.filter(h => daysUntil(h.date, today) < 7).length,
      html: items.length
        ? `<ul class="rows works">${items.map(row).join('')}</ul>`
        : `<p class="empty">${esc(t('work_none'))}</p>`,
    };
  }

  /* ---------------- views ---------------- */
  async function viewToday(v, ok) {
    const now = new Date(),
      today = startOfDay(now);
    const first = txt(me.firstname).split(' ')[0];
    const go = id => `<a class="go" href="#/${id}" aria-label="${esc(t(id))}" title="${esc(t(id))}">${ic('chevR')}</a>`;
    v.innerHTML = `
      <header class="hero"><p class="sub">${esc(fmt(now, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <h1>${esc(t('hello'))}, ${esc(first)}</h1><p class="lede" id="lede">&nbsp;</p><p class="next" id="next"></p></header>
      <div class="bento">
        <section class="card span2" id="c-sched"><h2>${esc(t('lessons_today'))}${go('week')}</h2><div class="body">${skel}</div></section>
        <section class="card flat" id="c-hw"><h2>${esc(t('works'))}${go('homework')}</h2><div class="body">${skel}</div></section>
        <section class="card flat span2" id="c-gr"><h2>${esc(t('latest_grades'))}${go('grades')}</h2><div class="body">${skel}</div></section>
        <section class="card flat" id="c-ab"><h2>${esc(t('absences_card'))}${go('absences')}</h2><div class="body">${skel}</div></section>
      </div>`;
    const fill = async (id, fn) => {
      let out;
      try {
        out = await fn();
      } catch (e) {
        out = null;
        if (alive(ok))
          $(`#${id} .body`).innerHTML =
            `<p class="err">${esc(t('err'))}${e.message === 'auth' ? ' (login)' : ` <small class="errwhy">(${esc(e.message || 'portal error')})</small>`}</p>`;
        return null;
      }
      if (alive(ok)) $(`#${id} .body`).innerHTML = out.html;
      return out.n;
    };
    const pro = isPro();
    let todayEv = [];
    if (!pro)
      ['c-hw', 'c-gr', 'c-ab'].forEach(id => {
        $(`#${id} .body`).innerHTML = lock();
      });
    const [nl, nh] = await Promise.all([
      fill('c-sched', async () => {
        const ev = (await loadPlan(monday(now))).filter(e => iso(e.start) === iso(now));
        todayEv = ev;
        return { html: timeline(ev, now), n: ev.length };
      }),
      !pro ? null : fill('c-hw', () => upcomingWork(today)),
      !pro
        ? null
        : fill('c-gr', async () => {
            const subs = await loadGrades();
            const all = subs
              .flatMap((s, si) => s.grades.map((g, gi) => ({ ...g, s: si, gi, subject: s.name })))
              .sort((a, b) => String(b.date).localeCompare(String(a.date)))
              .slice(0, 8);
            return {
              html: all.length
                ? `<ul class="rows">${all.map(g => `<li><i class="dot sc" style="${hue(g.subject)}"></i><span class="grow"><b>${esc(g.subject)}</b><small>${esc(g.date)}</small></span>${chip(g, [g.s, g.gi], 'sm')}</li>`).join('')}</ul>`
                : `<p class="empty">${esc(t('no_grades'))}</p>`,
            };
          }),
      !pro
        ? null
        : fill('c-ab', async () => {
            const a = await loadAbsences();
            return {
              html: `<div class="stats tight"><div class="stat ${a.abs ? 'bad' : ''}"><strong>${a.abs}</strong><span>${esc(t('abs_total'))}</span></div><div class="stat"><strong>${a.late}</strong><span>${esc(t('late'))}</span></div></div>`,
            };
          }),
    ]);
    if (alive(ok) && nl != null && !pro) $('#lede').innerHTML = I18N[lang].lede_free(nl);
    else if (alive(ok) && nl != null && nh != null) $('#lede').innerHTML = I18N[lang].lede(nl, nh);
    else if (alive(ok)) $('#lede').innerHTML = '';
    if (pro && alive(ok)) {
      // Pro: what is on right now / what comes next
      const live = todayEv.filter(e => e.status !== 'x'),
        cur = live.find(e => state(e, now) === 'now'),
        nx = live.find(e => e.start > now);
      const mins = nx ? Math.max(1, Math.round((nx.start - now) / 6e4)) : 0,
        L = I18N[lang];
      $('#next').innerHTML = cur
        ? L.now_l(esc(cur.title), hhmm(endOf(cur)))
        : nx
          ? L.next_l(
              esc(nx.title),
              hhmm(nx.start),
              mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`,
            )
          : live.length
            ? esc(t('free_day'))
            : '';
    }
  }

  // Colour mode switch, saved favourite timetables, and one legend chip per subject or teacher in view; a chip opens the colour picker.
  function weekLegend(events) {
    const names = [...new Set(events.flatMap(e => e.teachers.map(p => p.name)))].sort((a, b) =>
      a.localeCompare(b, locale()),
    );
    const byT = colorBy() === 'teacher';
    const subs = [...new Set(events.filter(e => !e.err).map(e => e.title))].sort((a, b) =>
      a.localeCompare(b, locale()),
    );
    const lg = (key, n) =>
      `<button class="lg" data-act="color" data-key="${esc(key)}" data-label="${esc(n)}" title="${esc(t('pick_color'))}"><i class="dot sc" style="${css(key)}"></i>${esc(n)}</button>`;
    return `<div class="legend">${seg(
      [
        ['subject', t('by_subject')],
        ['teacher', t('by_teacher')],
      ],
      colorBy(),
      'colorby',
      'k',
    )}${byT ? names.map(n => lg('t:' + n, n)).join('') + (events.some(e => !e.teachers.length) ? `<span class="lg"><i class="dot sc" style="--h:0;--k:0"></i>${esc(t('no_teacher'))}</span>` : '') : subs.map(n => lg('s:' + n, n)).join('')}${
      isPro()
        ? favs()
            .map(
              f =>
                `<button class="lg fav" data-act="target" data-type="${esc(f.type)}" data-id="${f.id}" data-name="${esc(f.name)}">${ic('star', 'xs')}${esc(f.name)}</button>`,
            )
            .join('')
        : ''
    }</div>`;
  }

  async function viewWeek(v, ok) {
    let start = monday(new Date()),
      events = [],
      flat = [];
    const todayIso = iso(new Date());
    const mins = d => d.getHours() * 60 + d.getMinutes();
    const endM = e => (e.end ? mins(e.end) : mins(e.start) + 45);
    const lunchTag = e => (e.dining ? `<span class="tag lunch">${ic('menu')}${esc(e.dining)}</span>` : '');
    const weekRange = days => {
      const kind = isOwn() ? '' : t(planTarget.type === 'K_group' ? 'group' : planTarget.type) + ' · ';
      return `${kind}${fmt(days[0], { day: 'numeric', month: 'short' })} – ${fmt(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}`;
    };
    const stepButton = (dir, icon, label) =>
      `<button class="icon-btn" data-act="wk" data-d="${dir}" aria-label="${esc(label)}" title="${esc(label)}">${ic(icon)}</button>`;
    const weekActions = () => {
      const other = isOwn()
        ? ''
        : `<button class="btn primary" data-act="mine">${ic('x')}${esc(t('my_plan'))}</button>` +
          (isPro()
            ? `<button class="btn" data-act="fav">${ic('star')}${esc(t(isFav(planTarget) ? 'fav_del' : 'fav_add'))}</button>`
            : '');
      return (
        other +
        `<button class="btn" data-act="${isPro() ? 'ics' : 'pro'}">${ic('download')}${esc(t('ics'))}</button>` +
        `<div class="stepper">${stepButton(-1, 'chevL', t('prev'))}<button class="btn" data-act="wk" data-d="0">${esc(t('this_week'))}</button>${stepButton(1, 'chevR', t('next'))}</div>`
      );
    };
    // What is due that week: tests, homework and independent work as one chip per day, linking to the homework page.
    const workStrip = days => {
      const work = view._work;
      if (!work?.length) return '';
      const dayChip = d => {
        const n = work.filter(x => iso(parseDate(x.date)) === iso(d)).length;
        const title = esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'short' }));
        return `<span class="wd ${n ? 'has' : ''} ${iso(d) === todayIso ? 'today' : ''}" title="${title}"><i>${esc(fmt(d, { weekday: 'narrow' }))}</i>${n ? `<b>${n}</b>` : ''}</span>`;
      };
      return `<a class="wstrip" href="#/homework">${ic('work')}<span class="wstrip-days">${days.map(dayChip).join('')}</span><span class="grow">${esc(t('works'))} ${esc(t('work_this_week').toLowerCase())} · ${work.length}</span>${ic('chevR', 'xs')}</a>`;
    };
    const weekNote = (nGroups, nErr) =>
      nGroups || nErr
        ? `<p class="wk-note">${nGroups ? `<span class="pill">${ic('layers')}${esc(I18N[lang].overlaps(nGroups))}</span>` : ''}${nErr ? `<span class="pill bad">${ic('warn')}${esc(t('dataerr'))}: ${nErr}</span>` : ''}</p>`
        : '';
    const badRows = bad =>
      bad.length
        ? `<div class="card" style="margin-top:20px"><h2>${ic('warn')}${esc(t('bad_rows'))}</h2><ul class="rows">${bad.map(e => `<li><span class="grow"><b>${esc(txt(e.title) || 'null')}</b><small>${esc(JSON.stringify(e).slice(0, 160))}</small></span></li>`).join('')}</ul></div>`
        : '';
    // One lesson of a parallel group, listed inside the collapsible block.
    const groupItem = e =>
      `<li><div role="button" tabindex="0" data-act="ev" data-i="${flat.indexOf(e)}" class="item ${e.err ? 'bad' : 'sc'} ${e.status === 'x' ? 'cx' : ''}" style="${evCss(e)}"><b>${e.err ? ic('warn', 'xs') : ''}${esc(e.title)}</b><span class="meta">${m('clock', `${hhmm(e.start)}${e.end ? '–' + hhmm(e.end) : ''}`)}${meta(e)}</span>${lunchTag(e)}</div></li>`;
    // Parallel lessons: one collapsible block that lists their names.
    const groupBlock = (g, { lo, PPM, now }) => {
      const [from, to] = groupSpan(g);
      const top = (mins(from) - lo) * PPM;
      const h = (mins(to) - mins(from)) * PPM - 3;
      const timing = g.every(e => state(e, now) === 'past')
        ? 'past'
        : g.some(e => state(e, now) === 'now')
          ? 'now'
          : '';
      return `<div class="ev grp ${timing}" style="top:${top}px;height:${h}px;--h:${h}px"><details><summary title="${esc(t('open_hint'))}"><span class="top"><time>${hhmm(from)}–${hhmm(to)}</time><span class="par">${ic('layers', 'xs')}${g.length}</span></span><span class="names">${esc(groupNames(g).join(', '))}</span>${ic('chevD', 'chev')}</summary><ul>${g.map(groupItem).join('')}</ul></details></div>`;
    };
    const lessonBlock = (e, { lo, PPM, now }) => {
      const short = (endM(e) - mins(e.start)) * PPM < 66;
      const cls = `ev ${e.err ? 'bad' : 'sc'} ${state(e, now)} ${e.status === 'x' ? 'cx' : e.status ? 'chg' : ''} ${short ? 'short' : ''}`;
      const pos = `top:${(mins(e.start) - lo) * PPM}px;height:${(endM(e) - mins(e.start)) * PPM - 3}px`;
      const time = `${hhmm(e.start)}${e.end && !short ? '–' + hhmm(e.end) : ''}`;
      return `<div role="button" tabindex="0" class="${cls}" data-act="ev" data-i="${flat.indexOf(e)}" style="${evCss(e)};${pos}"><span class="top"><time>${time}</time>${e.dining ? ic('menu', 'xs') : ''}${e.err ? ic('warn', 'xs sig') : ''}</span><b>${esc(e.title)}</b><span class="meta">${meta(e)}</span>${lunchTag(e)}</div>`;
    };
    const dayColumn = (d, groups, L) => {
      const { lo, hi, PPM, now } = L;
      const blocks = groups.map(g => (g.length > 1 ? groupBlock(g, L) : lessonBlock(g[0], L))).join('');
      const nowLine =
        iso(d) === todayIso && mins(now) >= lo && mins(now) <= hi
          ? `<div class="nowline" style="top:${(mins(now) - lo) * PPM}px"></div>`
          : '';
      return `<div class="wk-col ${iso(d) === todayIso ? 'today' : ''}" style="height:${(hi - lo) * PPM}px">${blocks}${nowLine}</div>`;
    };
    const draw = () => {
      const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
      const byDay = d => events.filter(e => iso(e.start) === iso(d));
      const shown = days.filter((d, i) => i < 5 || byDay(d).length); // Sat/Sun only when they have lessons
      const cols = shown.map(d => clusters(byDay(d)));
      flat = cols.flat(2);
      const lo = flat.length ? Math.floor(Math.min(...flat.map(e => mins(e.start))) / 60) * 60 : 8 * 60;
      const hi = flat.length ? Math.ceil(Math.max(...flat.map(endM)) / 60) * 60 : 16 * 60;
      // Fit the day on screen: at least 0.85 px/min keeps a 45-minute lesson readable as one line; taller screens get roomier blocks.
      const PPM = Math.min(1.6, Math.max(0.85, (root.clientHeight - 300) / (hi - lo)));
      const L = { lo, hi, PPM, now: new Date() };
      const hours = [];
      for (let h = lo; h < hi; h += 60) hours.push(h);
      const nGroups = cols.flat().filter(g => g.length > 1).length;
      const nErr = flat.filter(e => e.err).length;
      const hdr = head(weekRange(days), isOwn() ? t('week') : planTarget.name, weekActions());
      if (events.notPublic) {
        v.innerHTML = hdr + `<p class="empty">${esc(t('not_public'))}</p>`;
        return;
      }
      const dayHeads = shown
        .map(
          d =>
            `<div class="wk-h ${iso(d) === todayIso ? 'today' : ''}"><span>${esc(fmt(d, { weekday: 'short' }))}</span><strong>${d.getDate()}</strong></div>`,
        )
        .join('');
      const hourLabels = hours
        .map(h => `<span style="top:${(h - lo) * PPM}px">${String(h / 60).padStart(2, '0')}:00</span>`)
        .join('');
      v.innerHTML =
        hdr +
        weekLegend(events) +
        workStrip(days.slice(0, shown.length)) +
        weekNote(nGroups, nErr) +
        `<div class="wk-scroll"><div class="wk" style="--hh:${60 * PPM}px;grid-template-columns:56px repeat(${shown.length}, minmax(110px, 1fr))">
          <div class="wk-h"></div>${dayHeads}
          <div class="wk-hours" style="height:${(hi - lo) * PPM}px">${hourLabels}</div>
          ${shown.map((d, i) => dayColumn(d, cols[i], L)).join('')}
        </div></div>` +
        badRows(events.bad || []);
    };
    view._draw = draw;
    view._events = () => events.filter(e => !isNaN(e.start));
    // the week's work chips (best effort: a failing work request must not break the timetable)
    const workChips = async () => {
      const from = start,
        to = addDays(start, 7);
      try {
        if (!isPro()) {
          view._work = [];
          return;
        }
        const all = await Promise.all(
          [loadTests(), loadHomework('homework_data'), loadHomework('independent_work_data')].map(p =>
            p.catch(() => []),
          ),
        );
        view._work = all.flat().filter(x => x.date && parseDate(x.date) >= from && parseDate(x.date) < to);
      } catch {
        view._work = [];
      }
    };
    view._week = async d => {
      start = d === 0 ? monday(new Date()) : addDays(start, d * 7);
      v.innerHTML = skel;
      try {
        events = await loadPlan(start, planTarget);
      } catch (e) {
        return fail(v, e);
      }
      await workChips();
      draw();
    };
    view._retarget = async () => {
      v.innerHTML = skel;
      try {
        events = await loadPlan(start, planTarget);
      } catch (e) {
        return fail(v, e);
      }
      await workChips();
      draw();
    };
    view._ev = i => {
      const e = flat[i];
      const nr = e.from ? (e.to && e.to !== e.from ? `${e.from}–${e.to}` : e.from) : '';
      sheet(`<p class="sub">${esc(fmt(e.start, { weekday: 'long', day: 'numeric', month: 'long' }))}</p><h3>${esc(e.title)}</h3>
        ${e.err ? `<p class="callout bad">${ic('warn')}<span>${esc(t('null_msg'))}</span></p>` : ''}${e.status ? `<p><span class="tag ${e.status === 'x' ? 'cx' : 'chg'}">${esc(t(e.status === 'x' ? 'canceled' : 'changed'))}</span></p>` : ''}
        <dl><dt>${esc(t('time'))}</dt><dd>${hhmm(e.start)}${e.end ? '–' + hhmm(e.end) : ''}${nr ? `, ${nr}. ${esc(t('lesson_n'))}` : ''}</dd>
        ${e.rooms.length ? `<dt>${esc(t('room'))}</dt><dd>${e.rooms.map(p => tgt('room', p)).join(', ')}</dd>` : ''}${e.teachers.length ? `<dt>${esc(t('teacher'))}</dt><dd>${e.teachers.map(p => tgt('teacher', p)).join(', ')}</dd>` : ''}${e.groups.length ? `<dt>${esc(t('group'))}</dt><dd>${e.groups.map(p => tgt('K_group', p)).join(', ')}</dd>` : ''}
        ${e.dining ? `<dt>${esc(t('lunch'))}</dt><dd>${esc(e.dining)}</dd>` : ''}${e.info ? `<dt>${esc(t('info'))}</dt><dd>${esc(e.info)}</dd>` : ''}
        ${e.url ? `<dt>E-õpe</dt><dd><a class="lnk" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(t('estudy'))} ${ic('out', 'xs')}</a></dd>` : ''}</dl>`);
    };
    events = await loadPlan(start, planTarget);
    await workChips();
    if (alive(ok)) draw();
  }

  /* ---------------- daybooks ---------------- */
  const dbGrade = g =>
    `<span class="gchip ${g.neg ? 'neg' : ''} ${/^\d/.test(g.grade) ? '' : 'txt'}">${esc(g.grade)}</span>`;

  // One entry: teacher, lesson content, grades, homework (with its deadline), feedback and notes, in the same order as the portal's
  // daybook card but as one readable block: no box inside a box, no dashed rules under every label.
  const dbEntryHtml = (e, { records = false } = {}) => {
    const rows = [
      e.content
        ? `<div class="dbe"><b>${esc(t('db_content'))}</b><p>${linkedText(e.content, e.urls)}</p>${e.links.length ? `<p class="db-links">${e.links.map(l => `<a class="lnk" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.name)} ${ic('out', 'xs')}</a>`).join('')}</p>` : ''}</div>`
        : '',
      e.grades.length
        ? `<div class="dbe"><b>${esc(t('db_grades'))}</b><p class="gchips">${e.grades.map(dbGrade).join('')}</p></div>`
        : '',
      e.homework
        ? `<div class="dbe"><b>${esc(t('db_hw'))}</b>${e.hwUntil ? `<span class="tag">${ic('calendar')}${esc(e.hwUntil)}</span>` : ''}<p>${linkedText(e.homework, e.urls)}</p></div>`
        : '',
      e.feedback ? `<div class="dbe"><b>${esc(t('db_feedback'))}</b><p>${esc(e.feedback)}</p></div>` : '',
      e.notes ? `<div class="dbe"><b>${esc(t('db_notes'))}</b><p>${esc(e.notes)}</p></div>` : '',
      e.topics ? `<div class="dbe"><b>${esc(t('info'))}</b><p>${esc(e.topics)}</p></div>` : '',
    ].join('');
    const given =
      e.given.good || e.given.bad
        ? `<div class="dbe fb-given"><b>${esc(t('db_given'))}</b>${e.given.good ? `<p class="fb-good">${ic('check', 'xs')}${esc(e.given.good)}</p>` : ''}${e.given.bad ? `<p class="fb-bad">${ic('warn', 'xs')}${esc(e.given.bad)}</p>` : ''}</div>`
        : '';
    const give =
      e.feedbackEnabled && records
        ? `<button class="btn fb-btn" data-act="feedback" data-db="${esc(e.dbId ?? '')}" data-date="${esc(e.date)}" data-i="${e.idx ?? 0}">${ic('feedback')}${esc(t('db_give'))}</button>`
        : '';
    return `<article class="dbentry ${e.absence ? 'absent' : ''}">
      <header><span class="teacher">${ic('user', 'xs')}${esc(e.teacher || '—')}</span>${e.absence ? `<span class="tag bad">${esc(e.absence)}</span>` : ''}</header>
      ${rows || `<p class="empty">${esc(t('no_data'))}</p>`}${given}${give}</article>`;
  };

  // Daybook list: the module (eriala) groups, every daybook as one row with what it is and how many lessons it has.
  async function viewDaybooks(v, ok) {
    const d = await loadDaybooks();
    if (!alive(ok)) return;
    dbResolve = [d];
    drawDaybookList(v, d);
  }
  function drawDaybookList(v, d) {
    const nEntries = x => d.perDb.get(x.name) ?? 0; // entries the portal actually sent for this daybook (none, if none)
    const row = x => {
      const n = nEntries(x);
      return `<li class="dbrow sc" style="${hue(x.name)}" data-id="${esc(x.id)}" data-name="${esc(x.name)}" data-q="${esc(`${x.name} ${x.module} ${x.teachers}`.toLowerCase())}"><span class="mark" aria-hidden="true">${ic(x.isModule ? 'books' : 'book')}</span>
        <span class="grow"><b>${esc(x.name)}</b><small>${[x.module && x.module !== x.name ? x.module : '', x.used, x.elective ? esc(t('elective')) : ''].filter(Boolean).map(esc).join(' · ') || esc(t('db'))}</small></span>
        <span class="dbmeta">${n ? `<span class="pill">${nOf(n, t('entry'), t('entries_n2'))}</span>` : ''}${x.neg ? `<span class="tag bad">${esc(x.neg)}</span>` : ''}</span>
        <button class="btn" data-act="db" data-id="${esc(x.id)}" data-name="${esc(x.name)}">${ic('eye')}${esc(t('db_open'))}</button></li>`;
    };
    // What the portal's daybooks page leads with: the tests (kontrolltööd) and the daybooks with an old grade still to be fixed.
    const neg = d.debts.reduce((a, g) => a + g.items.length, 0);
    const recent = [...d.latest]
      .flatMap(([id, L]) =>
        L.entries.flatMap(x => x.items.map(e => ({ ...e, id, name: d.bySubject.get(id)?.name || '' }))),
      )
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 6);
    const tests = [...d.tests].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    v.innerHTML =
      head(nOf(d.total, t('db'), t('db_n')), t('daybooks')) +
      `<div class="dbtools"><label class="dbsearch">${ic('search')}<input type="search" data-act="dbfilter" value="${esc(dbFilter)}" placeholder="${esc(t('db_search'))}" aria-label="${esc(t('db_search'))}"></label></div>` +
      `<section class="dbsec db-tests"><h2>${ic('list')}${esc(t('db_tests'))}<span class="pill">${tests.length}</span><span class="sub dbfound"></span></h2>${
        tests.length
          ? `<ul class="dbTestList">${tests
              .map(
                x => `<li class="dbTest">
            <span class="dbTestMeta">${ic('calendar', 'xs')}${esc(dbDate(x.date))}</span>
            <span class="dbTestMeta">${ic('user', 'xs')}${esc(x.teachers)}</span>
            <span class="dbTestMeta">${ic('book', 'xs')}${esc(x.module)}</span>
            <span class="dbTestDesc">${ic('list', 'xs')}${esc(x.desc)}</span>${dbDueTag(x.date)}</li>`,
              )
              .join('')}</ul>`
          : `<p class="empty">${esc(t('db_none'))}</p>`
      }</section>` +
      (recent.length
        ? `<section class="dbsec db-recent"><h2>${ic('list')}${esc(t('db_last'))}</h2><ul class="rows">${recent.map(e => `<li data-act="db" data-id="${esc(e.id)}" data-name="${esc(e.name)}"><i class="dot sc" style="${hue(e.name)}"></i><span class="grow"><b>${esc(e.name)}</b><small>${[esc([dbShort(e.date), e.teacher].filter(Boolean).join(' · ')), linkedText(e.content, e.urls)].filter(Boolean).join(' · ')}</small></span>${e.grades.map(g => `<span class="tag ${g.neg ? 'bad' : ''}">${esc(g.grade)}</span>`).join('')}</li>`).join('')}</ul></section>`
        : '') +
      (d.debts.length
        ? `<section class="dbsec db-debts"><h2>${ic('warn')}${esc(t('db_neg'))}<span class="pill bad">${neg}</span></h2><ul class="dblist">${d.debts.map(g => (g.module ? `<li class="dbgroup"><h3>${ic('books', 'xs')}${esc(g.module)}</h3><ul>${g.items.map(row)}</ul></li>` : g.items.map(row))).join('')}</ul></section>`
        : '') +
      `<section class="dbsec"><h2>${esc(t('db_daybooks'))}<span class="sub dbfound"></span></h2><ul class="dblist dbgroups">${d.groups
        .map(g =>
          g.module
            ? `<li class="dbgroup"><h3>${ic('books', 'xs')}${esc(g.module)}</h3><ul>${g.items.map(row).join('')}</ul></li>`
            : g.items.map(row).join(''),
        )
        .join('')}</ul></section>`;
    dbFilterRows(v);
  }
  // A search narrows the daybook list down (module headings without a hit disappear) and shows how many were found.
  function dbFilterRows(v) {
    const q = dbFilter.trim().toLowerCase();
    let hits = 0;
    v.querySelectorAll('.dbrow').forEach(li => {
      const ok = !q || (li.dataset.q || '').includes(q);
      li.hidden = !ok;
      if (ok) hits++;
    });
    v.querySelectorAll('.dbgroup').forEach(g => (g.hidden = !g.querySelector('.dbrow:not([hidden])')));
    const note = v.querySelector('.dbfound');
    if (note) note.textContent = q ? `${hits} / ${v.querySelectorAll('.dbrow').length}` : '';
  }

  const seg = (items, cur, act, key) =>
    `<div class="seg" role="group">${items.map(([id, label], n) => `<button data-act="${act}" data-${key}="${esc(id)}" aria-pressed="${id === cur}">${esc(label)}</button>`).join('')}</div>`;

  async function viewHomework(v, ok) {
    let kind = 'homework_data';
    const load = k => (k === 'tests' ? loadTests() : loadHomework(k));
    const today = startOfDay(new Date());
    const draw = items => {
      const done = doneSet();
      const col = h => {
        const n = daysUntil(h.date, today);
        return n < 0 ? 0 : n === 0 ? 1 : n === 1 ? 2 : 3;
      };
      const cols = [
        [t('overdue'), 'over'],
        [t('today'), ''],
        [t('tomorrow'), ''],
        [t('later'), ''],
      ].map(([n, c]) => ({ n, c, items: [] }));
      items.forEach(h => cols[col(h)].items.push(h));
      v.innerHTML =
        head(
          `${items.filter(h => !done.has(hwKey(h))).length} / ${items.length}`,
          t('homework'),
          seg(
            [
              ['homework_data', t('homework')],
              ['independent_work_data', t('indep')],
              ['tests', t('work_tests')],
            ],
            kind,
            'hwkind',
            'k',
          ),
        ) +
        (items.length
          ? `<div class="kanban">${cols
              .map(
                c =>
                  `<section class="col ${c.c}"><h2><span>${esc(c.n)}</span><span class="count">${c.items.length}</span></h2>${
                    c.items
                      .map(h => {
                        const d = done.has(hwKey(h));
                        return `<article class="task sc ${d ? 'done' : ''}" style="${hue(h.subject)}"><h3>${esc(h.subject)}</h3><p>${esc(h.text)}</p><footer><span class="foot-meta"><span>${esc(fmt(parseDate(h.date), { day: 'numeric', month: 'short' }))}</span>${h.teacher ? `<span>${esc(h.teacher)}</span>` : ''}${h.graded ? `<span>${esc(t('graded'))}</span>` : ''}</span><button class="check" data-act="done" data-k="${esc(hwKey(h))}" aria-pressed="${d}" aria-label="${esc(t('mark_done'))}" title="${esc(t('mark_done'))}">${ic('check')}</button></footer></article>`;
                      })
                      .join('') || `<p class="none">${esc(t('none'))}</p>`
                  }</section>`,
              )
              .join('')}</div>`
          : `<p class="empty">${esc(t('nothing_due'))}</p>`);
    };
    view._hw = async k => {
      kind = k;
      v.innerHTML = skel;
      try {
        draw(await load(kind));
      } catch (e) {
        fail(v, e);
      }
    };
    view._redraw = async () => draw(await load(kind));
    const items = await load(kind);
    if (alive(ok)) draw(items);
  }

  async function viewGrades(v, ok) {
    const subs = await loadGrades();
    if (!alive(ok)) return;
    let sort = store.get('gsort', 'recent');
    const all = subs.flatMap(s => s.grades);
    const nums = all.map(g => parseFloat(g.grade)).filter(n => n >= 1 && n <= 5);
    const overall = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : '–';
    const order = {
      recent: (a, b) => b.last.localeCompare(a.last),
      az: (a, b) => a.name.localeCompare(b.name, locale()),
      avg: (a, b) => (b.avg ?? 0) - (a.avg ?? 0),
    };
    const idx = new Map(subs.map((s, i) => [s, i]));
    v.innerHTML =
      head(
        `${all.length} ${t('grades').toLowerCase()}`,
        t('grades'),
        `${isPro() ? `<button class="btn" data-act="csv">${ic('download')}${esc(t('csv'))}</button>` : ''}<label class="sort"><span>${esc(t('sort'))}</span><select class="select" data-act="gsort">${[
          ['recent', 'by_recent'],
          ['az', 'by_az'],
          ['avg', 'by_avg'],
        ]
          .map(([k, l]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${esc(t(l))}</option>`)
          .join('')}</select></label>`,
      ) +
      (!isPro()
        ? `<div class="card" style="margin-bottom:24px">${lock()}</div>`
        : `<div class="stats"><div class="stat"><strong>${overall}</strong><span>${esc(t('avg'))}</span></div><div class="stat"><strong>${all.length}</strong><span>${esc(t('count'))}</span></div><div class="stat ${all.some(g => g.neg) ? 'bad' : ''}"><strong>${all.filter(g => g.neg).length}</strong><span>${esc(t('neg'))}</span></div></div>`) +
      `
      <div class="gboard" id="gboard"></div>`;
    const board = () => {
      $('#gboard').innerHTML =
        [...subs]
          .filter(s => s.grades.length)
          .sort(order[sort])
          .map(
            s => `
        <article class="card gcard sc ${s.hasNeg ? 'has-neg' : ''}" style="${hue(s.name)}"><header><div><p class="mod">${esc(s.module)}</p><h3>${esc(s.name)}</h3></div><span class="avg">${s.avg ? s.avg.toFixed(1) : ''}</span></header>
        <div class="chips">${s.grades.map((g, gi) => chip(g, [idx.get(s), gi])).join('')}</div></article>`,
          )
          .join('') || `<p class="empty">${esc(t('no_grades'))}</p>`;
    };
    board();
    view._gsort = s => {
      sort = s;
      store.set('gsort', s);
      board();
    };
    view._csv = () => {
      // quoted, and a leading = + - @ is neutralised so a spreadsheet never runs portal text as a formula
      const q = x => {
        let c = String(x ?? '');
        if (/^[=+\-@\t\r]/.test(c)) c = "'" + c;
        return '"' + c.replace(/"/g, '""') + '"';
      };
      const rows = [
        ['subject', 'module', 'date', 'grade', 'teacher', 'description'],
        ...subs.flatMap(x => x.grades.map(g => [x.name, x.module, g.date, g.grade, g.teacher, g.desc])),
      ];
      save('tempo-grades.csv', 'text/csv;charset=utf-8', '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n'));
    };
  }

  async function viewAbsences(v, ok) {
    const a = await loadAbsences();
    if (!alive(ok)) return;
    const max = Math.max(1, ...a.subjects.map(s => s.abs + s.late));
    v.innerHTML =
      head(`${t('since')} ${fmt(academicStart(), { day: 'numeric', month: 'long', year: 'numeric' })}`, t('absences')) +
      `<div class="stats"><div class="stat ${a.abs ? 'bad' : ''}"><strong>${a.abs}</strong><span>${esc(t('abs_total'))}</span></div><div class="stat"><strong>${a.late}</strong><span>${esc(t('late'))}</span></div><div class="stat"><strong>${a.total || '–'}</strong><span>${esc(t('lessons'))}</span></div></div>
      <div class="card"><h2>${esc(t('by_subject'))}</h2>${!isPro() ? lock() : a.subjects.length ? a.subjects.map(s => `<div class="subj"><b>${esc(s.name)}</b><span class="n">${s.abs}${s.late ? `<small> +${s.late}</small>` : ''}${s.total ? `<small> · ${Math.round((s.abs / s.total) * 100)}%</small>` : ''}</span><div class="bar"><i style="width:${(s.abs / max) * 100}%"></i><i class="late" style="width:${(s.late / max) * 100}%"></i></div></div>`).join('') : `<p class="empty">${esc(t('no_data'))}</p>`}</div>
      ${a.proofs.length ? `<div class="card" style="margin-top:20px"><h2>${esc(t('proofs'))}</h2><ul class="rows">${a.proofs.map(p => `<li><span class="grow"><b>${esc(p.title)}</b><small>${esc(p.from)} – ${esc(p.to)}</small></span><span class="pill">${esc(p.status)}</span></li>`).join('')}</ul></div>` : ''}`;
  }

  async function viewMenu(v, ok) {
    const places = await loadMenu();
    if (!alive(ok)) return;
    let i = 0;
    const draw = () => {
      const p = places[i];
      v.innerHTML =
        head(
          fmt(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }),
          t('menu'),
          places.length > 1
            ? seg(
                places.map((x, n) => [String(n), x.name]),
                String(i),
                'place',
                'i',
              )
            : '',
        ) +
        (p
          ? `${p.cats.map(([k, items]) => `<section class="menu-cat"><h2>${esc(t('cats')[k] || k)}</h2>${items.map(d => `<div class="dish"><b>${esc(txt(d.name))}</b><span class="price">${d.price ? esc(d.price) + ' €' : ''}</span><small>${[d.size, d.description].map(txt).filter(Boolean).map(esc).join(', ')}${d.allergens ? `<br><i>${esc(t('allergens'))}: ${esc(txt(d.allergens))}</i>` : ''}</small></div>`).join('')}</section>`).join('')}
        ${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}`
          : `<p class="empty">${esc(t('no_menu'))}</p>`);
    };
    view._place = n => {
      i = n;
      draw();
    };
    draw();
  }

  async function viewMore(v) {
    v.innerHTML =
      head(t('other_pages'), t('more'), '', false) +
      `<div class="links">${MORE.map(([p, et, en]) => `<a href="${ORIGIN}${p}?classic=1"><span>${esc(lang === 'et' ? et : en)}</span>${ic('out')}</a>`).join('')}</div><p class="note">${esc(t('more_note'))}</p>`;
  }

  let dbSel = null; // the daybook open in the page (its id), null = the daybook list
  let dbFilter = ''; // the search box
  let dbShowAll = false; // "Latest entries": show every day or only the newest few
  let dbResolve = []; // the daybooks already loaded, so an opened daybook can show its module and teachers
  const dbData = () => dbResolve.find(x => x.bySubject.has(dbSel?.id)) || null;
  const dbNameOf = id => {
    const x = dbData()?.bySubject.get(id);
    return x ? x.name : '';
  };

  /* ---------------- dialogs ---------------- */
  const sheet = inner => {
    const d = $('#sheet');
    d.innerHTML = `<div class="sheet"><button class="icon-btn x" data-act="close" aria-label="${esc(t('close'))}" title="${esc(t('close'))}">${ic('x')}</button>${inner}</div>`;
    if (!d.open) d.showModal();
  };
  async function openGrade(si, gi) {
    const s = (await loadGrades())[si],
      g = s.grades[gi];
    const rows = (extra = '') =>
      `<p class="sub">${esc(s.name)}</p><div class="gradehead"><span class="chip big ${g.neg ? 'neg' : ''} ${/^\d(\.\d)?$/.test(g.grade) ? '' : 'txt'}">${esc(g.grade)}</span><span>${esc(g.date)}</span></div><dl><dt>${esc(t('teacher'))}</dt><dd>${esc(g.teacher)}</dd>${g.desc ? `<dt>${esc(t('work'))}</dt><dd>${esc(g.desc)}</dd>` : ''}${extra}</dl>`;
    sheet(rows());
    if (!g.daybook_id) return;
    try {
      const j = await api(
        'daybook_records_data',
        { daybook_id: g.daybook_id, K_lesson_id: g.lesson_id },
        { key: 'daybook_records' },
      );
      const r = list(j.records?.[g.date]?.daybookList)[0];
      if (!r) return;
      const extra = [
        [t('lesson'), r.description],
        [t('feedback'), r.grade_feedback],
        [t('notes'), r.notes],
      ]
        .filter(([, x]) => txt(x))
        .map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(txt(x))}</dd>`)
        .join('');
      if ($('#sheet').open) sheet(rows(extra));
    } catch {
      /* basic info is already shown */
    }
  }

  const COMMANDS = () => [
    ...NAV.map((id, i) => ({ label: t(id), icon: id, hint: String(i + 1), run: () => (location.hash = '#/' + id) })),
    { label: t('theme'), icon: 'moon', run: openThemes },
    { label: t('lang'), icon: 'globe', run: toggleLang },
    { label: t('refresh'), icon: 'refresh', run: reload },
    { label: t('classic'), icon: 'exit', run: goClassic },
  ];
  let palSel = 0;
  function openPalette() {
    if (!isPro()) return openPro();
    const d = $('#pal');
    d.innerHTML = `<div class="pal-in">${ic('search')}<input type="text" placeholder="${esc(t('palette'))}" aria-label="${esc(t('palette'))}"></div><ul></ul>`;
    palSel = 0;
    palList('');
    d.showModal();
    d.querySelector('input').focus();
    d.querySelector('input').addEventListener('input', e => {
      palSel = 0;
      palList(e.target.value);
    });
  }
  function palList(q) {
    const all = COMMANDS(),
      items = all.filter(c => c.label.toLowerCase().includes(q.trim().toLowerCase()));
    palSel = Math.min(palSel, Math.max(0, items.length - 1));
    const ul = $('#pal ul');
    ul.innerHTML = items
      .map(
        (c, i) =>
          `<li><button data-act="cmd" data-i="${all.indexOf(c)}" aria-selected="${i === palSel}">${ic(c.icon)}<span>${esc(c.label)}</span>${c.hint ? `<kbd>${c.hint}</kbd>` : ''}</button></li>`,
      )
      .join('');
    ul._items = items;
  }

  /* ---------------- Pro: account + yearly subscription (server code in /server) ---------------- */
  // All account calls go through background.js, which holds the login token; this page only ever sees {status, json}.
  const ask = msg =>
    new Promise(res => {
      try {
        chrome.runtime.sendMessage({ ...msg, body: { ...msg.body, iid: installId } }, r =>
          res(chrome.runtime.lastError || !r ? { status: 0, json: {} } : r),
        );
      } catch {
        res({ status: 0, json: {} });
      }
    });
  // Pro is whatever the server signed (Ed25519, see SERVER-SETUP.md): editing browser storage cannot forge a signature.
  // The statement names this install, so a copy of it does not work in another browser, and it expires within days.
  const SERVER_PUBLIC_KEY = 'O8ZB6vOzKniASfeeod93+xfCvk4JERIXOHaiwNH8DjY=';
  const fromBase64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  let installId = '';
  async function verifyEntitlement(signed) {
    try {
      const key = await crypto.subtle.importKey('raw', fromBase64(SERVER_PUBLIC_KEY), 'Ed25519', false, ['verify']);
      const data = new TextEncoder().encode(signed.data);
      if (!(await crypto.subtle.verify('Ed25519', key, fromBase64(signed.sig), data))) return null;
      const e = JSON.parse(signed.data);
      const valid =
        e.iid === installId && typeof e.email === 'string' && Number.isFinite(e.until) && e.exp > Date.now();
      return valid ? { email: e.email, until: e.until, paid: !!e.paid, exp: e.exp } : null;
    } catch {
      return null;
    }
  }
  const storageGet = key =>
    new Promise(res => {
      try {
        chrome.storage.local.get(key, v => res(chrome.runtime.lastError ? undefined : v[key]));
      } catch {
        res(undefined);
      }
    });
  const storageSet = (key, value) => {
    try {
      chrome.storage.local.set({ [key]: value });
    } catch {}
  };
  async function loadInstallId() {
    let id = await storageGet('iid');
    if (!id) {
      id = crypto.randomUUID();
      storageSet('iid', id);
    }
    return id;
  }
  async function adoptEntitlement(json) {
    acct = await verifyEntitlement(json?.entitlement);
    storageSet('entitlement', acct ? json.entitlement : null);
    return !!acct;
  }
  const signOut = () => {
    acct = null;
    storageSet('entitlement', null);
  };
  async function refreshMe() {
    const r = await ask({ type: 'api', path: '/me' });
    if (r.status === 200) await adoptEntitlement(r.json);
    else if (r.status === 401) signOut();
    return r;
  }
  const lock = () =>
    `<div class="lock">${ic('lock')}<p>${esc(t('lock_text'))}</p><button class="btn primary" data-act="pro">${esc(t('unlock'))}</button></div>`;
  function openPro(msg = '') {
    const top = `<p class="sub">${esc(t('pro_sub'))}</p><h3>${esc(t('pro_title'))}</h3><ul class="perks">${I18N[lang].perks.map(x => `<li>${ic('check')}${esc(x)}</li>`).join('')}</ul>`;
    const err = `<p class="err" role="alert">${esc(msg)}</p>`;
    host.querySelector('form.auth')?.remove();
    if (!acct) {
      sheet(top + `<p class="price">${esc(t('price'))}</p><slot name="auth"></slot>${err}`);
      return authForm();
    }
    const until =
      acct.until > 2e14
        ? t('pro_forever')
        : I18N[lang].pro_until(fmt(new Date(acct.until), { day: 'numeric', month: 'long', year: 'numeric' }));
    sheet(
      top +
        `<div class="acct"><span>${esc(acct.email)}</span><button class="btn" data-act="logout">${esc(t('logout'))}</button></div>` +
        (isPro()
          ? `<p class="callout ok">${ic('check')}<span>${esc(until)}</span></p>${acct.paid ? `<button class="btn" data-act="portal">${esc(t('manage'))}</button>` : ''}`
          : `<p class="price">${esc(t('price'))}</p><div class="stack"><button class="btn primary buy" data-act="checkout">${esc(t('subscribe'))}</button><button class="btn" data-act="refreshme">${esc(t('paid_check'))}</button></div>`) +
        err,
    );
  }
  function authForm() {
    const f = document.createElement('form');
    f.className = 'auth';
    f.slot = 'auth';
    f.innerHTML = `<input type="email" id="tempo-email" name="email" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="${esc(t('email'))}" aria-label="${esc(t('email'))}" required><input type="password" id="tempo-password" name="password" autocomplete="current-password" minlength="8" placeholder="${esc(t('password'))}" aria-label="${esc(t('password'))}" required><div class="row2"><button class="primary" data-mode="login">${esc(t('login'))}</button><button type="submit" data-mode="register">${esc(t('register'))}</button></div>`;
    f.addEventListener('submit', e => {
      e.preventDefault();
      authSubmit(f, e.submitter?.dataset.mode === 'register' ? 'register' : 'login');
    });
    host.append(f);
  }
  async function authSubmit(form, mode) {
    const email = form.email.value.trim(),
      password = form.password.value;
    if (!email || !password) return;
    form.password.autocomplete = mode === 'register' ? 'new-password' : 'current-password'; // so the browser saves it as the right kind of login
    form.querySelectorAll('button').forEach(b => (b.disabled = true));
    const r = await ask({ type: 'api', path: '/' + mode, body: { email, password } });
    if (r.status !== 200)
      return openPro(
        t(
          r.status === 409
            ? 'e_exists'
            : r.status === 400
              ? r.json?.error === 'email'
                ? 'e_email'
                : 'e_password'
              : r.status === 401
                ? 'e_bad'
                : 'e_net',
        ),
      );
    if (!(await adoptEntitlement(r.json))) return openPro(t('e_net'));
    form.remove(); // leaving the DOM after a good login is also what tells the browser to offer saving the password
    renderShell();
    if (!isPro()) openPro(); // signed in without Pro: go straight to the subscribe button
  }
  async function pay(path) {
    // /checkout or /portal: the server returns a Polar page to open in a new tab
    const r = await ask({ type: 'api', path });
    if (r.status === 200 && /^https:\/\//.test(r.json.url || '')) {
      const a = document.createElement('a');
      a.href = r.json.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }
    if (r.status === 409) {
      await refreshMe();
      renderShell();
      return openPro(t('e_already'));
    }
    if (r.status === 401) {
      signOut();
      renderShell();
      return openPro(t('e_bad'));
    }
    openPro(t(r.status === 0 ? 'e_net' : 'e_pay'));
  }
  async function logout() {
    await ask({ type: 'api', path: '/logout' });
    signOut();
    renderShell();
  }
  function onFocus() {
    // coming back from the payment tab: pick up the new subscription without a click
    if (acct && !isPro() && $('#sheet')?.open)
      refreshMe().then(() => {
        if (isPro()) {
          renderShell();
          openPro();
        }
      });
  }
  const recolor = () => {
    store.set('hcol3', hcol);
    view._draw ? view._draw() : route();
  };
  // A colour is stored as hue + saturation; lightness comes from the theme (see --c-l), so any picked colour stays readable.
  const SAT_BASE = 60; // saturation (%) that k = 1 stands for in the CSS
  const hueSatToHex = (h, s) => {
    const a = (s / 100) * 0.5; // HSL at 50 % lightness
    const channel = n => {
      const k = (n + h / 30) % 12;
      const v = 0.5 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(v * 255)
        .toString(16)
        .padStart(2, '0');
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
  };
  const hexToHueSat = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(max + min - 1));
    const sector = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [Math.round(sector * 60) % 360, Math.round(sat * 100)];
  };
  function openColor(key, label) {
    const [cur, curK] = slot(key);
    const swatches = TONES.flatMap(k => GRID.map(h => [h, k]))
      .map(
        ([h, k]) =>
          `<button class="swatch" data-act="setcolor" data-key="${esc(key)}" data-h="${h}" data-k="${k}" style="--h:${h};--k:${k}" aria-pressed="${h === cur && k === curK}" aria-label="${esc(t('pick_color'))} ${h}"></button>`,
      )
      .join('');
    const keyAttrs = `data-key="${esc(key)}" data-label="${esc(label)}"`;
    sheet(
      `<p class="sub">${esc(t('pick_color'))}</p><h3>${esc(label)}</h3><div class="swatches">${swatches}</div>
      <div class="wheel" role="slider" aria-label="${esc(t('pick_color'))}" aria-valuemin="0" aria-valuemax="359"><i class="knob"></i></div>
      <div class="hexrow"><i class="preview"></i><input class="hex" type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hex"><button class="btn" data-act="resetcolor" ${keyAttrs}>${esc(t('color_reset'))}</button><button class="btn" data-act="randomcolor" ${keyAttrs}>${esc(t('color_random'))}</button><button class="btn" data-act="resetall" ${keyAttrs}>${esc(t('color_reset_all'))}</button></div>
      <p class="sub hint">${esc(t('color_hint'))}</p>`,
    );
    const wheel = $('#sheet .wheel');
    const preview = $('#sheet .preview');
    const hex = $('#sheet .hex');
    const show = (h, k) => {
      const sat = Math.min(100, k * SAT_BASE);
      const angle = (h * Math.PI) / 180;
      wheel.style.setProperty('--h', h);
      wheel.setAttribute('aria-valuenow', h);
      wheel.querySelector('.knob').style.left = `${50 + (sat / 2) * Math.sin(angle)}%`;
      wheel.querySelector('.knob').style.top = `${50 - (sat / 2) * Math.cos(angle)}%`;
      preview.style.cssText = `--h:${h};--k:${k}`;
      hex.value = hueSatToHex(h, sat);
    };
    const choose = (h, k) => {
      hcol[key] = [h, k];
      show(h, k);
    };
    const fromPointer = ev => {
      const box = wheel.getBoundingClientRect();
      const dx = ev.clientX - box.left - box.width / 2;
      const dy = ev.clientY - box.top - box.height / 2;
      const h = Math.round((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360;
      const sat = Math.min(1, Math.hypot(dx, dy) / (box.width / 2)) * 100;
      choose(h, +(sat / SAT_BASE).toFixed(2));
    };
    wheel.onpointerdown = ev => {
      wheel.setPointerCapture(ev.pointerId);
      fromPointer(ev);
      wheel.onpointermove = fromPointer;
    };
    wheel.onpointerup = () => {
      wheel.onpointermove = null;
      recolor();
    };
    hex.oninput = () => {
      const typed = hex.value.trim().replace(/^#?/, '#');
      if (!/^#[0-9a-f]{6}$/i.test(typed)) return;
      const [h, sat] = hexToHueSat(typed);
      hcol[key] = [h, +(sat / SAT_BASE).toFixed(2)];
      show(h, hcol[key][1]);
      recolor();
      hex.value = typed; // keep what was typed instead of the rounded round-trip
    };
    show(cur, curK);
  }
  // Lesson feedback on one entry (the portal's "Anna tunnile tagasisidet"): two short texts, saved with SAVE_LESSON_FEEDBACK.
  // The entry is found again in the cached daybook response, so the form knows its K_lesson_id and shows what was already written.
  async function openFeedback(daybookId, idx, date) {
    let r;
    try {
      r = await loadRecords(+daybookId);
    } catch {
      return;
    }
    const e = r.entries.find(x => x.date === date)?.items[idx];
    if (!e) return;
    const id = e.raw?.K_lesson_id;
    sheet(`<p class="sub">${esc(dbDay(date))}</p><h3>${esc(t('db_give'))}</h3>
      <div class="fbdialog" data-db="${esc(daybookId)}" data-l="${esc(id)}" data-date="${esc(date)}" data-i="${idx}">
        <label class="fbl"><span>${ic('check', 'xs')}${esc(t('db_good'))}</span><textarea name="good" rows="3" maxlength="2000">${esc(e.given.good)}</textarea></label>
        <label class="fbl"><span>${ic('warn', 'xs')}${esc(t('db_bad'))}</span><textarea name="bad" rows="3" maxlength="2000">${esc(e.given.bad)}</textarea></label>
        <p class="fberr err" role="alert"></p>
        <div class="fbrow"><button class="btn" data-act="fbcancel">${esc(t('db_cancel'))}</button><button class="btn primary" data-act="fbsave">${ic('feedback')}${esc(t('db_send'))}</button></div>
      </div>`);
  }
  async function saveFeedback(box) {
    if (!box) return;
    const [good, bad] = [...box.querySelectorAll('textarea')].map(x => x.value.trim());
    const btn = box.querySelector('[data-act="fbsave"]');
    btn.disabled = true;
    try {
      await api('save_lesson_feedback', {
        daybook_id: +box.dataset.db,
        K_lesson_id: box.dataset.l,
        lesson_feedback_good: good,
        lesson_feedback_bad: bad,
      });
    } catch (e) {
      box.querySelector('.fberr').textContent = t('db_save_err');
      btn.disabled = false;
      return;
    }
    const id = +box.dataset.db,
      date = box.dataset.date,
      i = +box.dataset.i;
    // a cached response can be a promise still in flight (an open that was cancelled), so wait for the resolved list
    await loadRecords(id).catch(() => null);
    // the portal's save reply does not echo the text back, so the entry that was just sent is updated in the cached response
    // and shown; a reload fetches the server's own copy again (the next open of this daybook does).
    const c = cache.get(`db${id}`);
    const e = c?.d?.entries.find(x => x.date === date)?.items[i];
    if (e) {
      e.given = { good, bad };
      e.feedbackEnabled = true;
    }
    $('#sheet').close();
    if (dbSel?.id === id && c) drawDaybook(id, dbSel.name, c.d);
  }

  function save(name, type, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }
  function exportIcs(events) {
    const p2 = n => String(n).padStart(2, '0');
    const d = x =>
      `${x.getFullYear()}${p2(x.getMonth() + 1)}${p2(x.getDate())}T${p2(x.getHours())}${p2(x.getMinutes())}00`;
    const f = x => String(x).replace(/[\;,]/g, '\\$&').replace(/\s+/g, ' ');
    const body = events.flatMap((e, i) => [
      'BEGIN:VEVENT',
      `UID:${d(e.start)}-${i}@tempo`,
      `DTSTAMP:${d(new Date())}`,
      `DTSTART:${d(e.start)}`,
      `DTEND:${d(e.end || new Date(+e.start + 45 * 6e4))}`,
      `SUMMARY:${f(e.err ? '(?)' : e.title)}`,
      `LOCATION:${f(e.rooms.map(r => r.name).join(', '))}`,
      'END:VEVENT',
    ]);
    save(
      'tempo-week.ics',
      'text/calendar',
      ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tempo//EN', ...body, 'END:VCALENDAR'].join('\r\n'),
    );
  }

  /* ---------------- actions ---------------- */
  const PREV = {
    light: ['#f4f6f5', '#0d1a15', '#0f5a43'],
    dark: ['#0b100e', '#f1f7f4', '#6fe0ae'],
    black: ['#000', '#fff', '#7ae8b6'],
    contrast: ['#fff', '#000', '#004632'],
    'contrast-dark': ['#000', '#fff', '#8dffc8'],
  };
  function openThemes() {
    sheet(
      `<p class="sub">${esc(t('theme'))}</p><h3>${esc(t('theme'))}</h3><div class="themes">${THEMES.map(id => {
        const [bg, ink, pri] = PREV[id],
          locked = id !== 'light' && !isPro();
        return `<button class="theme" data-act="settheme" data-id="${id}" aria-pressed="${id === theme()}"><span class="prev" style="background:${bg}"><i style="background:${ink}"></i><i style="background:${pri}"></i><i style="background:${ink};opacity:.5"></i></span>${esc(t('th')[id])}${locked ? `<span class="lk">${ic('lock', 'xs')}Pro</span>` : ''}</button>`;
      }).join('')}</div>`,
    );
  }
  function setTheme(id) {
    if (id !== 'light' && !isPro()) {
      $('#sheet').close();
      return openPro();
    }
    store.set('theme', id);
    root.dataset.theme = theme();
    openThemes();
  }
  function toggleLang() {
    lang = lang === 'et' ? 'en' : 'et';
    store.set('lang', lang);
    renderShell();
  }
  function reload() {
    cache.clear();
    route();
  }
  function goClassic() {
    try {
      sessionStorage.setItem('tempo.classic', '1');
    } catch {}
    location.reload();
  }

  // A click on a modal's dimmed backdrop lands on the <dialog> itself, outside its box: close it (palette and every sheet).
  let pressedOnBackdrop = false;
  function closeOnBackdrop(e) {
    const dialog = e.target;
    if (!(dialog instanceof HTMLDialogElement) || !pressedOnBackdrop) return false;
    const box = dialog.getBoundingClientRect();
    const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
    if (outside) dialog.close();
    return outside;
  }
  function onClick(e) {
    if (closeOnBackdrop(e)) return;
    if (e.target.closest('a.lnk')) return; // a link inside a clickable row opens its own address, not the row
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const d = el.dataset;
    if (PRO_ACTIONS.has(d.act) && !isPro()) return openPro();
    switch (d.act) {
      case 'palette':
        openPalette();
        break;
      case 'theme':
        openThemes();
        break;
      case 'pro':
        openPro();
        break;
      case 'unlock':
        $('#sheet').close();
        openPro();
        break;
      case 'logout':
        logout();
        break;
      case 'checkout':
        pay('/checkout');
        break;
      case 'portal':
        pay('/portal');
        break;
      case 'refreshme':
        refreshMe().then(() => {
          if (isPro()) {
            renderShell();
            openPro();
          } else openPro(t('not_yet'));
        });
        break;
      case 'settheme':
        setTheme(d.id);
        break;
      case 'colorby':
        if (d.k === 'teacher' && !isPro()) {
          openPro();
          break;
        }
        store.set('colorby', d.k);
        view._draw ? view._draw() : route();
        break;
      case 'color':
        openColor(d.key, d.label);
        break;
      case 'resetcolor':
        delete hcol[d.key];
        recolor();
        openColor(d.key, d.label);
        break;
      case 'resetall':
        hcol = {};
        recolor();
        openColor(d.key, d.label);
        break;
      case 'randomcolor':
        hcol[d.key] = [Math.floor(Math.random() * 360), +((45 + Math.random() * 45) / SAT_BASE).toFixed(2)];
        recolor();
        openColor(d.key, d.label);
        break;
      case 'setcolor':
        hcol[d.key] = [+d.h, +d.k];
        $('#sheet').close();
        recolor();
        break;
      case 'fav': {
        const f = favs(),
          k = f.findIndex(x => x.type === planTarget.type && x.id === planTarget.id);
        if (k < 0) f.push({ type: planTarget.type, id: planTarget.id, name: planTarget.name });
        else f.splice(k, 1);
        store.set('favs', f);
        view._draw();
        break;
      }
      case 'csv':
        view._csv();
        break;
      case 'ics':
        exportIcs(view._events());
        break;
      case 'lang':
        toggleLang();
        break;
      case 'classic':
        goClassic();
        break;
      case 'reload':
        reload();
        break;
      case 'close':
        $('#sheet').close();
        break;
      case 'cmd':
        $('#pal').close();
        COMMANDS()[+d.i].run();
        break;
      case 'wk':
        view._week(+d.d);
        break;
      case 'ev':
        view._ev(+d.i);
        break;
      case 'target':
        planTarget = { type: d.type, id: +d.id, name: d.name };
        $('#sheet').close();
        current === 'week' ? view._retarget() : (location.hash = '#/week');
        break;
      case 'mine':
        planTarget = ownTarget();
        view._retarget();
        break;
      case 'hwkind':
        view._hw(d.k);
        break;
      case 'db':
        openDaybook(+d.id, d.name || '');
        break;
      case 'dblist':
        dbSel = null;
        location.hash = '#/daybooks';
        break;
      case 'dball':
        dbShowAll = !dbShowAll;
        {
          const d = dbData();
          if (d) drawDaybookList(view, d);
        }
        break;
      case 'feedback':
        openFeedback(d.db, +d.i, d.date);
        break;
      case 'fbsave':
        saveFeedback(el.closest('.fbdialog'));
        break;
      case 'fbcancel':
        el.closest('dialog')?.close();
        break;
      case 'place':
        view._place(+d.i);
        break;
      case 'grade':
        openGrade(+d.s, +d.g);
        break;
      case 'raw': {
        const key = {
          today: 'plan',
          week: 'plan',
          daybooks: 'get_daybooks_data',
          grades: 'current_grades_data',
          homework: 'homework_data',
          absences: 'absences_data',
          menu: 'get_food_menu',
        }[current];
        sheet(
          `<p class="sub">${esc(t('wrong'))}</p><h3>${esc(t('raw'))}</h3><pre>${esc(JSON.stringify(raw[key] ?? null, null, 1).slice(0, 20000))}</pre>`,
        );
        break;
      }
      case 'done': {
        const s = doneSet();
        s.has(d.k) ? s.delete(d.k) : s.add(d.k);
        store.set('done', [...s]);
        view._redraw();
        break;
      }
    }
  }
  function onChange(e) {
    if (e.target.dataset.act === 'gsort') view._gsort(e.target.value);
    if (e.target.dataset.act === 'dbfilter') {
      dbFilter = e.target.value;
      dbFilterRows(view);
    }
  }

  function onKey(e) {
    if (!shadow) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.composedPath()[0] || {}).tagName || '');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPalette();
      return;
    }
    const pal = $('#pal');
    if (pal?.open) {
      const items = pal.querySelector('ul')._items || [];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        palSel = (palSel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length);
        palList(pal.querySelector('input').value);
      }
      if (e.key === 'Enter' && items[palSel]) {
        e.preventDefault();
        pal.close();
        items[palSel].run();
      }
      return;
    }
    const f = shadow.activeElement;
    if ((e.key === 'Enter' || e.key === ' ') && f?.matches?.('[role=button]')) {
      e.preventDefault();
      f.click();
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key) && NAV[+e.key - 1]) location.hash = '#/' + NAV[+e.key - 1];
    else if (e.key === '/') {
      e.preventDefault();
      openPalette();
    }
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    try {
      const j = await api('app_data', {}, { ids: false });
      const u = j.user_data;
      if (!(u && u.user_id > 0 && u.K_student_id > 0)) throw new Error('not a logged-in student');
      me = u;
      planTarget = ownTarget();
    } catch {
      html.classList.remove('tempo-on'); // not logged in (or API unreachable): leave the original site alone
      return;
    }
    installId = await loadInstallId();
    acct = await verifyEntitlement(await storageGet('entitlement'));
    mount();
    // Ask the server for a fresh signed statement when there is none or it runs out within two days.
    if (!acct || acct.exp - Date.now() < 2 * 864e5) {
      const was = isPro();
      refreshMe().then(() => was !== isPro() && renderShell());
    }
    const start = PATHS[location.pathname.replace(/\/+$/, '') || '/'];
    if (!location.hash && start) location.hash = '#/' + start;
  }
  onReady(boot);
})();
