(() => {
  'use strict';

  const RULESET_TELEMETRY = 'gemini_telemetry_blocker';
  const RULESET_WEBFONTS = 'gemini_webfont_blocker';
  const RULESET_DECOR = 'gemini_decor_blocker';
  const DEFAULT_KEEP_TURNS = {{DEFAULT_KEEP_TURNS}};
  const BENCH_STORAGE_KEY = 'gul_bench_runs_v542';

  const PRESETS = {
    stealth: {
      blockTelemetry: true,
      noFx: false,
      flatUi: false,
      compactInput: false,
      wideChat: false,
      sysFonts: false,
      contentVisibility: true,
      hideDecor: false,
      foldOldTurns: false
    },
    'bare-metal': {
      blockTelemetry: true,
      noFx: true,
      flatUi: true,
      compactInput: true,
      wideChat: false,
      sysFonts: true,
      contentVisibility: true,
      hideDecor: true,
      foldOldTurns: false
    }
  };

  const I18N = {
    en: {
      tabControls: 'Settings',
      tabBench: 'Benchmark & CSV',
      masterEnable: 'Enable optimization',
      presetTitle: 'Mode (preset)',
      presetStealthBtn: 'Stealth',
      presetBareBtn: 'Bare-Metal',
      presetLabels: { stealth: 'Stealth', 'bare-metal': 'Bare-Metal', custom: 'Custom' },
      presetDescs: {
        stealth: '100% native Gemini look: blocks telemetry only and isolates off-screen rendering.',
        'bare-metal': 'Maximum speed: clean flat UI, system fonts, and targeted FX kill (history folding is optional, off by default).',
        custom: 'Custom combination of toggles. Click a preset button above to restore a built-in profile.'
      },
      sectionInvisible: 'Invisible acceleration (zero visual changes)',
      optTelemetry: 'Block telemetry via C++ DNR (BotGuard/WAA safe)',
      optCv: 'Off-screen content-visibility: auto (last 4 turns protected)',
      optProtectRich: 'Protect turns with Canvas, video, audio & interactive widgets',
      sectionVisual: 'Visual stripping & Bare-Metal UI',
      optNoFx: 'Instant UI: no shadows, blur, gradients, or ripples (Angular-safe)',
      optFlatUi: 'Clean flat UI (6px corners, crisp 1px borders)',
      optCompact: 'Compact bottom input bar (hide footer disclaimer)',
      optWide: 'Wide chat layout (better for code blocks & tables)',
      optSysFonts: 'System fonts + block web fonts (icons & KaTeX intact)',
      optHideDecor: 'Hide decorative avatars, illustrations & Lottie animations',
      optFoldOld: 'Fold older turns into compact bars (content-visibility: hidden)',
      optKeepOpen: 'Keep expanded:',
      keep3: 'Last 3',
      keep6: 'Last 6',
      keep10: 'Last 10',
      keep15: 'Last 15',
      optUnfoldFind: 'Auto-expand folded turns on Ctrl+F search',
      btnRescan: 'Rescan',
      rescanTitle: 'Rescan active chat',
      reloadHint: 'Font/Lottie network rules changed — reload the tab (F5) to fully restore native assets.',
      footer: 'Alt+Shift+E — toggle history folding · 0 background processes.',
      openGeminiHint: 'Open gemini.google.com for live stats',
      benchGuide: 'Clean A/B/C: Switch mode BEFORE pressing Reload F5 (scroll up once to pre-load 30-40 turns if needed, wait 2s) → Run 3-Pass Median for Stock, Stealth, Bare-Metal → Export Full CSV.',
      btnReloadTab: 'Reload F5',
      btnRunBench3: '3-Pass Median (Best)',
      btnRunBench1: 'Single Pass',
      btnRunningBench: (n) => `Running ${n > 1 ? '3-pass median' : '1-pass'} + element profiler…`,
      optCollectDetails: 'Profile every loaded element & network resource (for Full CSV)',
      benchEmpty: 'No benchmark runs recorded yet. Open a long Gemini chat and click Run Benchmark.',
      btnExportFullCsv: 'Full CSV (All)',
      btnExportSummaryCsv: 'Summary CSV',
      btnExportElementsCsv: 'Elements CSV',
      btnExportColdCsv: 'Cold Start CSV',
      btnExportResourcesCsv: 'Resources CSV',
      btnCopyMd: 'Copy MD',
      btnExportJson: 'JSON',
      btnClearBench: 'Clear Runs',
      coldWaiting: 'Cold start: open gemini.google.com',
      coldReloading: 'Reloading tab… wait ~2s then run benchmark.',
      coldLine: (cs) => {
        const fcp = cs.fcpMs !== null ? `${cs.fcpMs}ms` : '—';
        const lcp = cs.lcpMs !== null ? `${cs.lcpMs}ms` : '—';
        const load = cs.loadEventMs !== null ? `${cs.loadEventMs}ms` : '—';
        const ed = cs.editorReadyMs !== null ? `${cs.editorReadyMs}ms` : '—';
        return `Cold (${cs.navType}): FCP ${fcp} · LCP ${lcp} · Load ${load} · UI ${ed}`;
      },
      statusDone: (m, n, elCnt, resCnt) => `Saved ${n > 1 ? 'med×3' : '1-pass'} (${m}) · ${elCnt} elems, ${resCnt} res`,
      statusCopied: 'Markdown comparison table copied to clipboard!',
      statusExported: (name) => `Downloaded ${name}`,
      statusCleared: 'Benchmark history cleared.',
      statusErrTab: 'Open a gemini.google.com tab first (and reload it if just installed).',
      colMetric: 'Metric',
      dnrLine: (t, f, d) => `C++ DNR: Telemetry ${t ? 'ON' : 'OFF'} · Fonts ${f ? 'BLOCK' : 'NATIVE'} · Lottie ${d ? 'BLOCK' : 'ON'}`,
      liveStats: (s) => {
        const modeDetail = s.foldedTurns > 0
          ? `folded ${s.foldedTurns}`
          : `isolated ${s.isolatedTurns || 0}`;
        const guardPart = s.protectedTurns > 0 ? ` · guarded ${s.protectedTurns}` : '';
        return `Turns: ${s.totalTurns} (${modeDetail}${guardPart}) · DOM: ${s.domNodes}`;
      }
    },
    uk: {
      tabControls: 'Налаштування',
      tabBench: 'Бенчмарк і CSV',
      masterEnable: 'Увімкнути оптимізацію',
      presetTitle: 'Режим роботи (пресет)',
      presetStealthBtn: 'Непомітний',
      presetBareBtn: 'Bare-Metal',
      presetLabels: { stealth: 'Непомітний', 'bare-metal': 'Bare-Metal', custom: 'Власний' },
      presetDescs: {
        stealth: '100% рідний вигляд Gemini: блокує лише телеметрію та ізолює позаекранний рендеринг.',
        'bare-metal': 'Максимальна швидкість: плоский UI, системні шрифти й таргетоване вимкнення ефектів (згортання історії — опційно, вимкнено за замовчуванням).',
        custom: 'Індивідуальна комбінація параметрів. Натисніть кнопку вище, щоб повернутися до готового пресету.'
      },
      sectionInvisible: 'Невидиме прискорення (без зміни вигляду)',
      optTelemetry: 'Блокувати телеметрію в C++ DNR (BotGuard/WAA захищено)',
      optCv: 'Ізоляція content-visibility: auto (4 останні ходи захищені)',
      optProtectRich: 'Захищати ходи з Canvas, відео, аудіо та інтерактивними елементами',
      sectionVisual: 'Візуальне спрощення та Bare-Metal UI',
      optNoFx: 'Миттєвий UI без тіней, блюру, градієнтів і риплів (Angular-safe)',
      optFlatUi: 'Охайний плоский UI (6px скруглень, тонкі рамки 1px)',
      optCompact: 'Компактна нижня панель вводу (без підпису внизу)',
      optWide: 'Широкий режим чату (зручніше для коду й таблиць)',
      optSysFonts: 'Системні шрифти + блок веб-шрифтів (іконки й KaTeX цілі)',
      optHideDecor: 'Приховати декоративні аватари, ілюстрації та Lottie',
      optFoldOld: 'Згортати старі повідомлення у плашки (content-visibility: hidden)',
      optKeepOpen: 'Залишати відкритими:',
      keep3: 'Останні 3',
      keep6: 'Останні 6',
      keep10: 'Останні 10',
      keep15: 'Останні 15',
      optUnfoldFind: 'Авто-розгортати при пошуку Ctrl+F',
      btnRescan: 'Оновити',
      rescanTitle: 'Пересканувати активний чат',
      reloadHint: 'Мережеві правила шрифтів/Lottie змінено — оновіть вкладку (F5), щоб повністю повернути рідні ресурси.',
      footer: 'Alt+Shift+E — розгорнути/згорнути історію · 0 фонових процесів.',
      openGeminiHint: 'Відкрийте gemini.google.com для метрик',
      benchGuide: 'Чистий A/B/C: перемикайте режим ДО Reload F5 (за потреби прокрутіть раз угору для 30–40 ходів і зачекайте 2 с) → Медіана 3 прогонів для Stock, Stealth, Bare-Metal → Повний CSV.',
      btnReloadTab: 'Оновити F5',
      btnRunBench3: 'Медіана 3 прогонів',
      btnRunBench1: '1 прогін',
      btnRunningBench: (n) => `Виконується ${n > 1 ? 'медіана×3' : '1 прогін'} + профілінг елементів…`,
      optCollectDetails: 'Профілювати кожен прогружений елемент і ресурс (для Повного CSV)',
      benchEmpty: 'Замірів ще немає. Відкрийте довгий чат Gemini і натисніть «Медіана 3 прогонів».',
      btnExportFullCsv: 'Повний CSV (усе)',
      btnExportSummaryCsv: 'Зведений CSV',
      btnExportElementsCsv: 'Елементи CSV',
      btnExportColdCsv: 'Холод. старт CSV',
      btnExportResourcesCsv: 'Ресурси CSV',
      btnCopyMd: 'Копіювати MD',
      btnExportJson: 'JSON',
      btnClearBench: 'Очистити',
      coldWaiting: 'Холодний старт: відкрийте gemini.google.com',
      coldReloading: 'Перезавантаження вкладки… зачекайте ~2 с і запускайте тест.',
      coldLine: (cs) => {
        const fcp = cs.fcpMs !== null ? `${cs.fcpMs}мс` : '—';
        const lcp = cs.lcpMs !== null ? `${cs.lcpMs}мс` : '—';
        const load = cs.loadEventMs !== null ? `${cs.loadEventMs}мс` : '—';
        const ed = cs.editorReadyMs !== null ? `${cs.editorReadyMs}мс` : '—';
        return `Старт (${cs.navType}): FCP ${fcp} · LCP ${lcp} · Load ${load} · UI ${ed}`;
      },
      statusDone: (m, n, elCnt, resCnt) => `Збережено ${n > 1 ? 'мед×3' : '1 прогін'} (${m}) · ${elCnt} ел., ${resCnt} рес.`,
      statusCopied: 'Порівняльну Markdown-таблицю скопійовано!',
      statusExported: (name) => `Завантажено ${name}`,
      statusCleared: 'Історію бенчмарків очищено.',
      statusErrTab: 'Спершу відкрийте вкладку gemini.google.com (і оновіть її після встановлення).',
      colMetric: 'Метрика',
      dnrLine: (t, f, d) => `C++ DNR: Телеметрія ${t ? 'ON' : 'OFF'} · Шрифти ${f ? 'БЛОК' : 'РІДНІ'} · Lottie ${d ? 'БЛОК' : 'ON'}`,
      liveStats: (s) => {
        const modeDetail = s.foldedTurns > 0
          ? `згорн. ${s.foldedTurns}`
          : `ізол. ${s.isolatedTurns || 0}`;
        const guardPart = s.protectedTurns > 0 ? ` · зах. ${s.protectedTurns}` : '';
        return `Ходів: ${s.totalTurns} (${modeDetail}${guardPart}) · DOM: ${s.domNodes}`;
      }
    }
  };

  // Summary table metrics (includes Cold Start, Scroll, INP/CV-Unfreeze, Memory, Network & Element totals)
  const METRIC_ROWS = [
    { key: 'coldTtfbMs', labelEn: 'Cold Start TTFB', labelUk: 'Холод. старт TTFB', unit: ' ms', higherIsBetter: false },
    { key: 'coldFcpMs', labelEn: 'Cold Start FCP', labelUk: 'Холод. старт FCP', unit: ' ms', higherIsBetter: false },
    { key: 'coldLcpMs', labelEn: 'Cold Start LCP', labelUk: 'Холод. старт LCP', unit: ' ms', higherIsBetter: false },
    { key: 'coldDclMs', labelEn: 'Cold Start DCL', labelUk: 'Холод. старт DCL', unit: ' ms', higherIsBetter: false },
    { key: 'coldLoadMs', labelEn: 'Cold Start Load', labelUk: 'Холод. старт Load', unit: ' ms', higherIsBetter: false },
    { key: 'coldEditorReadyMs', labelEn: 'UI Editor Ready', labelUk: 'Готовність інпуту', unit: ' ms', higherIsBetter: false },
    { key: 'coldFirstTurnReadyMs', labelEn: 'First Turn Ready', labelUk: 'Перший хід чату', unit: ' ms', higherIsBetter: false },
    { key: 'coldFirstDomPassMs', labelEn: 'First Ext Pass', labelUk: 'Перший прохід розш.', unit: ' ms', higherIsBetter: false },
    { key: 'avgFps', labelEn: 'Scroll Avg FPS', labelUk: 'Скрол Avg FPS', unit: '', higherIsBetter: true },
    { key: 'onePctLowFps', labelEn: '1% Low FPS', labelUk: '1% Low FPS', unit: '', higherIsBetter: true },
    { key: 'p95FrameMs', labelEn: 'P95 Frame Time', labelUk: 'P95 час кадру', unit: ' ms', higherIsBetter: false },
    { key: 'p99FrameMs', labelEn: 'P99 Frame Time', labelUk: 'P99 час кадру', unit: ' ms', higherIsBetter: false },
    { key: 'maxFrameMs', labelEn: 'Worst Frame', labelUk: 'Найгірший кадр', unit: ' ms', higherIsBetter: false },
    { key: 'framesOver16msPct', labelEn: 'Frames >16.7ms', labelUk: 'Кадри >16.7мс', unit: '%', higherIsBetter: false },
    { key: 'framesOver33msPct', labelEn: 'Frames >33.3ms', labelUk: 'Кадри >33.3мс', unit: '%', higherIsBetter: false },
    { key: 'jankFrames', labelEn: 'Jank Frames (>50ms)', labelUk: 'Лаги кадрів (>50мс)', unit: '', higherIsBetter: false },
    { key: 'tbtMs', labelEn: 'Total Blocking Time', labelUk: 'Блокування (TBT)', unit: ' ms', higherIsBetter: false },
    { key: 'inputToFrameP95Ms', labelEn: 'Input→Frame P95', labelUk: 'Інпут→Кадр P95', unit: ' ms', higherIsBetter: false },
    { key: 'scrollRangePx', labelEn: 'Scroll Range (Full)', labelUk: 'Повний скрол (px)', unit: ' px', higherIsBetter: null },
    { key: 'scrollCoveragePct', labelEn: 'Scroll Coverage', labelUk: 'Охоплення чату', unit: '%', higherIsBetter: null },
    { key: 'cvUnfreezeCount', labelEn: 'CV Unfreeze Events', labelUk: 'Розморож. CV (к-сть)', unit: '', higherIsBetter: null },
    { key: 'cvUnfreezeMaxFrameMs', labelEn: 'CV Unfreeze Max Frame', labelUk: 'Розморож. CV макс.', unit: ' ms', higherIsBetter: false },
    { key: 'styleLayoutAvgMs', labelEn: 'Style+Layout (Main/Ed)', labelUk: 'Style+Layout (Чат/Інп)', unit: ' ms', higherIsBetter: false },
    { key: 'totalElemTimeMs', labelEn: 'All Elements Time', labelUk: 'Сума часу елементів', unit: ' ms', higherIsBetter: false },
    { key: 'maxElemTimeMs', labelEn: 'Slowest Element Time', labelUk: 'Найповільніший ел.', unit: ' ms', higherIsBetter: false },
    { key: 'usedHeapMB', labelEn: 'JS Heap RAM', labelUk: 'JS Heap RAM', unit: ' MB', higherIsBetter: false },
    { key: 'heapDeltaMB', labelEn: 'Heap Delta (Scroll)', labelUk: 'Зміна Heap (скрол)', unit: ' MB', higherIsBetter: false },
    { key: 'netTransferKB', labelEn: 'Net Transfer', labelUk: 'Мережа (трафік)', unit: ' KB', higherIsBetter: false },
    { key: 'cacheByteRatioPct', labelEn: 'Cached Bytes Ratio', labelUk: 'Частка байтів з кешу', unit: '%', higherIsBetter: true },
    { key: 'gstaticMedianMs', labelEn: 'gstatic Median Time', labelUk: 'gstatic медіана', unit: ' ms', higherIsBetter: false },
    { key: 'gstaticFastPct', labelEn: 'gstatic Fast/Cache (<=20ms)', labelUk: 'gstatic швидкі/кеш (<=20мс)', unit: '%', higherIsBetter: true },
    { key: 'telemetryRequests', labelEn: 'Telemetry Active (2xx)', labelUk: 'Телеметрія активна (2xx)', unit: '', higherIsBetter: false },
    { key: 'telemetryBlockedFastCount', labelEn: 'Telemetry Blocked (<=15ms)', labelUk: 'Телеметрія заблок. (<=15мс)', unit: '', higherIsBetter: true },
    { key: 'telemetryOpaqueSlowCount', labelEn: 'Telemetry Opaque/Queued', labelUk: 'Телеметрія opaque/черги', unit: '', higherIsBetter: null },
    { key: 'fontRequests', labelEn: 'Active Font Reqs', labelUk: 'Активні шрифти', unit: '', higherIsBetter: false },
    { key: 'fontBlockedCount', labelEn: 'Blocked Font Reqs', labelUk: 'Заблоковані шрифти', unit: '', higherIsBetter: true },
    { key: 'profiledElementCount', labelEn: 'Profiled Elements', labelUk: 'Профільов. елементів', unit: '', higherIsBetter: null },
    { key: 'domNodes', labelEn: 'DOM Nodes', labelUk: 'Вузлів DOM', unit: '', higherIsBetter: false },
    { key: 'katexNodes', labelEn: 'KaTeX Nodes', labelUk: 'Вузлів KaTeX', unit: '', higherIsBetter: null },
    { key: 'foldedTurns', labelEn: 'Folded Turns', labelUk: 'Згорнуто ходів', unit: '', higherIsBetter: null },
    { key: 'turns', labelEn: 'Total Turns', labelUk: 'Усього ходів', unit: '', higherIsBetter: null },
    { key: 'deltaTurns', labelEn: 'Delta Turns (Mid-Run)', labelUk: 'Довантажено ходів', unit: '', higherIsBetter: false }
  ];

  const DEFAULTS = Object.assign(
    {
      enabled: true,
      language: 'en',
      preset: 'bare-metal',
      protectRichTurns: true,
      unfoldOnFind: true,
      keepTurns: DEFAULT_KEEP_TURNS
    },
    PRESETS['bare-metal']
  );

  const checkboxes = [
    'enabled', 'blockTelemetry', 'contentVisibility',
    'protectRichTurns', 'noFx', 'flatUi', 'compactInput', 'wideChat',
    'sysFonts', 'hideDecor', 'foldOldTurns', 'unfoldOnFind'
  ];

  const tabControlsBtn = document.getElementById('tabControlsBtn');
  const tabBenchBtn = document.getElementById('tabBenchBtn');
  const paneControls = document.getElementById('paneControls');
  const paneBench = document.getElementById('paneBench');

  const optionsGroup = document.getElementById('options-group');
  const keepTurnsEl = document.getElementById('keepTurns');
  const foldSubGroup = document.getElementById('foldSubGroup');
  const dnrStatEl = document.getElementById('dnr-stat');
  const liveStatEl = document.getElementById('live-stat');
  const rescanBtn = document.getElementById('rescanBtn');
  const btnStealth = document.getElementById('btnStealth');
  const btnBareMetal = document.getElementById('btnBareMetal');
  const presetBadge = document.getElementById('presetBadge');
  const presetDesc = document.getElementById('presetDesc');
  const reloadHint = document.getElementById('reloadHint');
  const langEnBtn = document.getElementById('langEn');
  const langUkBtn = document.getElementById('langUk');

  const coldPreview = document.getElementById('coldPreview');
  const reloadTabBtn = document.getElementById('reloadTabBtn');
  const runBench3Btn = document.getElementById('runBench3Btn');
  const runBench1Btn = document.getElementById('runBench1Btn');
  const collectDetailsChk = document.getElementById('collectDetailsChk');
  const benchStatus = document.getElementById('benchStatus');
  const benchTableWrap = document.getElementById('benchTableWrap');

  const exportFullCsvBtn = document.getElementById('exportFullCsvBtn');
  const exportSummaryCsvBtn = document.getElementById('exportSummaryCsvBtn');
  const exportElementsCsvBtn = document.getElementById('exportElementsCsvBtn');
  const exportColdCsvBtn = document.getElementById('exportColdCsvBtn');
  const exportResourcesCsvBtn = document.getElementById('exportResourcesCsvBtn');
  const copyMdBtn = document.getElementById('copyMdBtn');
  const exportJsonBtn = document.getElementById('exportJsonBtn');
  const clearBenchBtn = document.getElementById('clearBenchBtn');

  let currentLang = 'en';
  let lastNetVisualState = null;
  let lastStats = null;
  let lastColdStart = null;
  let lastDnrFlags = { t: true, f: true, d: true };
  let benchRuns = [];

  function normalizeLanguage(lang) {
    return lang === 'uk' ? 'uk' : 'en';
  }

  function getPack() {
    return currentLang === 'uk' ? I18N.uk : I18N.en;
  }

  function detectPreset(s) {
    const names = Object.keys(PRESETS);
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      const tpl = PRESETS[name];
      const keys = Object.keys(tpl);
      let match = true;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (Boolean(s[k]) !== Boolean(tpl[k])) {
          match = false;
          break;
        }
      }
      if (match) return name;
    }
    return 'custom';
  }

  function migrateStored(raw) {
    const merged = Object.assign({}, DEFAULTS, raw || {});
    if (raw && typeof raw.blockNetwork === 'boolean' && typeof raw.blockTelemetry !== 'boolean') {
      merged.blockTelemetry = raw.blockNetwork;
    }
    merged.language = normalizeLanguage(merged.language);
    merged.preset = detectPreset(merged);
    return merged;
  }

  function setActiveTab(tabName) {
    const isBench = tabName === 'bench';
    tabControlsBtn.classList.toggle('active', !isBench);
    tabBenchBtn.classList.toggle('active', isBench);
    paneControls.classList.toggle('active', !isBench);
    paneBench.classList.toggle('active', isBench);
    if (isBench) refreshColdStartPreview();
  }

  tabControlsBtn.addEventListener('click', () => setActiveTab('controls'));
  tabBenchBtn.addEventListener('click', () => setActiveTab('bench'));

  function renderColdPreview(data) {
    lastColdStart = data;
    if (!coldPreview) return;
    const pack = getPack();
    if (!data || !data.coldStart) {
      coldPreview.textContent = pack.coldWaiting;
      return;
    }
    coldPreview.textContent = pack.coldLine(data.coldStart);
  }

  function refreshColdStartPreview() {
    queryActiveTab({ type: 'GUL_GET_COLD_START' }, (resp) => {
      renderColdPreview(resp);
    });
  }

  function applyTranslations(lang) {
    currentLang = normalizeLanguage(lang);
    document.documentElement.lang = currentLang;
    const pack = getPack();

    const nodes = document.querySelectorAll('[data-i18n]');
    for (let i = 0; i < nodes.length; i++) {
      const key = nodes[i].getAttribute('data-i18n');
      if (key && typeof pack[key] === 'string') {
        nodes[i].textContent = pack[key];
      }
    }

    if (rescanBtn) rescanBtn.title = pack.rescanTitle;
    if (langEnBtn) langEnBtn.classList.toggle('active', currentLang === 'en');
    if (langUkBtn) langUkBtn.classList.toggle('active', currentLang === 'uk');

    if (dnrStatEl) {
      dnrStatEl.textContent = pack.dnrLine(lastDnrFlags.t, lastDnrFlags.f, lastDnrFlags.d);
    }
    renderLiveStats(lastStats);
    renderColdPreview(lastColdStart);
    renderBenchTable();
  }

  function syncDnrRulesets(state, isUserChange) {
    if (!chrome.declarativeNetRequest || !chrome.declarativeNetRequest.updateEnabledRulesets) return;
    const enableRulesetIds = [];
    const disableRulesetIds = [];

    const masterOn = Boolean(state.enabled);
    const wantTelemetry = Boolean(masterOn && state.blockTelemetry);
    const wantWebfonts = Boolean(masterOn && state.sysFonts);
    const wantDecor = Boolean(masterOn && state.hideDecor);

    (wantTelemetry ? enableRulesetIds : disableRulesetIds).push(RULESET_TELEMETRY);
    (wantWebfonts ? enableRulesetIds : disableRulesetIds).push(RULESET_WEBFONTS);
    (wantDecor ? enableRulesetIds : disableRulesetIds).push(RULESET_DECOR);

    lastDnrFlags = { t: wantTelemetry, f: wantWebfonts, d: wantDecor };

    const netVisualSig = `${wantWebfonts}:${wantDecor}`;
    if (isUserChange && lastNetVisualState !== null && lastNetVisualState !== netVisualSig) {
      if (reloadHint) reloadHint.classList.add('visible');
    }
    lastNetVisualState = netVisualSig;

    chrome.declarativeNetRequest.updateEnabledRulesets(
      { enableRulesetIds, disableRulesetIds },
      () => {
        if (dnrStatEl) {
          dnrStatEl.textContent = getPack().dnrLine(wantTelemetry, wantWebfonts, wantDecor);
        }
      }
    );
  }

  function updatePresetUi(presetName) {
    const pack = getPack();
    const key = presetName === 'stealth' || presetName === 'bare-metal' ? presetName : 'custom';
    if (presetBadge) {
      presetBadge.textContent = pack.presetLabels[key];
      presetBadge.className = 'preset-pill' + (key === 'stealth' ? ' stealth' : key === 'bare-metal' ? ' bare-metal' : '');
    }
    if (presetDesc) presetDesc.textContent = pack.presetDescs[key];
    if (btnStealth) btnStealth.classList.toggle('active-stealth', key === 'stealth');
    if (btnBareMetal) btnBareMetal.classList.toggle('active-bare', key === 'bare-metal');
  }

  function readStateFromUi() {
    const state = {
      language: currentLang,
      keepTurns: Number(keepTurnsEl.value) || DEFAULT_KEEP_TURNS
    };
    checkboxes.forEach((id) => {
      const el = document.getElementById(id);
      state[id] = el ? Boolean(el.checked) : Boolean(DEFAULTS[id]);
    });
    state.preset = detectPreset(state);
    return state;
  }

  function syncUiState(state, isUserChange) {
    applyTranslations(state.language);
    checkboxes.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(state[id]);
    });
    keepTurnsEl.value = String(state.keepTurns || DEFAULT_KEEP_TURNS);
    optionsGroup.classList.toggle('disabled-group', !state.enabled);
    foldSubGroup.classList.toggle('disabled-group', !state.foldOldTurns);
    updatePresetUi(detectPreset(state));
    syncDnrRulesets(state, isUserChange);
  }

  function applyPreset(presetName) {
    const tpl = PRESETS[presetName];
    if (!tpl) return;
    const current = readStateFromUi();
    const next = Object.assign({}, current, tpl, {
      enabled: true,
      preset: presetName
    });
    chrome.storage.local.set(next, () => {
      syncUiState(next, true);
      setTimeout(() => queryActiveTab({ type: 'GUL_GET_STATS' }), 150);
    });
  }

  function setLanguage(lang) {
    const normalized = normalizeLanguage(lang);
    if (normalized === currentLang) return;
    applyTranslations(normalized);
    updatePresetUi(detectPreset(readStateFromUi()));
    chrome.storage.local.set({ language: normalized });
  }

  function renderLiveStats(stats) {
    lastStats = stats;
    if (!liveStatEl) return;
    const pack = getPack();
    if (!stats || typeof stats.totalTurns !== 'number') {
      liveStatEl.textContent = pack.openGeminiHint;
      return;
    }
    liveStatEl.textContent = pack.liveStats(stats);
  }

  function queryActiveTab(msgObj, cb) {
    if (!chrome.tabs || !chrome.tabs.query) {
      if (cb) cb(null);
      return;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || typeof tab.id !== 'number') {
        if (cb) cb(null);
        else renderLiveStats(null);
        return;
      }
      chrome.tabs.sendMessage(tab.id, msgObj, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          if (cb) cb(null);
          else renderLiveStats(null);
          return;
        }
        if (cb) cb(resp);
        else renderLiveStats(resp);
      });
    });
  }

  // ==========================================================================
  // BENCHMARK TABLE & RFC 4180 CSV EXPORT BUILDERS (Trusted Types Safe)
  // ==========================================================================
  function csvCell(val) {
    if (val === null || typeof val === 'undefined') return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function csvLine(arr) {
    return arr.map(csvCell).join(',');
  }

  function setBenchStatus(msg, isErr) {
    if (!benchStatus) return;
    benchStatus.textContent = msg || '';
    benchStatus.classList.toggle('err', Boolean(isErr));
  }

  function getLatestByMode(runs) {
    const map = {};
    for (let i = 0; i < runs.length; i++) {
      map[runs[i].mode] = runs[i];
    }
    const order = ['Stock (OFF)', 'Stealth', 'Bare-Metal', 'Custom'];
    const ordered = [];
    for (let i = 0; i < order.length; i++) {
      if (map[order[i]]) ordered.push(map[order[i]]);
    }
    Object.keys(map).forEach((m) => {
      if (!order.includes(m)) ordered.push(map[m]);
    });
    return ordered;
  }

  function formatVal(val, unit) {
    if (val === null || typeof val === 'undefined') return '—';
    return `${val}${unit}`;
  }

  function computeDelta(baseVal, curVal) {
    if (
      typeof baseVal !== 'number' ||
      typeof curVal !== 'number' ||
      baseVal === 0 ||
      !isFinite(baseVal) ||
      !isFinite(curVal)
    ) {
      return null;
    }
    return Math.round(((curVal - baseVal) / baseVal) * 100);
  }

  function renderBenchTable() {
    if (!benchTableWrap) return;
    while (benchTableWrap.firstChild) benchTableWrap.removeChild(benchTableWrap.firstChild);

    const hasRuns = benchRuns.length > 0;
    const latestCols = getLatestByMode(benchRuns);
    const hasElements = latestCols.some((r) => Array.isArray(r.elements) && r.elements.length > 0);
    const hasResources = latestCols.some((r) => Array.isArray(r.resources) && r.resources.length > 0);

    exportFullCsvBtn.disabled = !hasRuns;
    exportSummaryCsvBtn.disabled = !hasRuns;
    exportElementsCsvBtn.disabled = !hasElements;
    exportColdCsvBtn.disabled = !hasRuns;
    exportResourcesCsvBtn.disabled = !hasResources;
    copyMdBtn.disabled = !hasRuns;
    exportJsonBtn.disabled = !hasRuns;
    clearBenchBtn.disabled = !hasRuns;

    const pack = getPack();
    if (!hasRuns) {
      const empty = document.createElement('div');
      empty.className = 'empty-msg';
      empty.textContent = pack.benchEmpty;
      benchTableWrap.appendChild(empty);
      return;
    }

    const baseline = latestCols.find((c) => c.mode === 'Stock (OFF)') || latestCols[0];

    const table = document.createElement('table');
    table.className = 'bench-table';

    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    const thMetric = document.createElement('th');
    thMetric.textContent = pack.colMetric;
    htr.appendChild(thMetric);

    latestCols.forEach((run) => {
      const th = document.createElement('th');
      th.textContent = run.passCount > 1 ? `${run.mode} (med×${run.passCount})` : run.mode;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    METRIC_ROWS.forEach((row) => {
      const tr = document.createElement('tr');
      const tdName = document.createElement('td');
      tdName.textContent = currentLang === 'uk' ? row.labelUk : row.labelEn;
      tr.appendChild(tdName);

      latestCols.forEach((run) => {
        const td = document.createElement('td');
        const val = run[row.key];
        td.textContent = formatVal(val, row.unit);

        if (baseline && run.id !== baseline.id && row.higherIsBetter !== null) {
          const delta = computeDelta(baseline[row.key], val);
          if (delta !== null && delta !== 0) {
            const span = document.createElement('span');
            const isGood = row.higherIsBetter ? delta > 0 : delta < 0;
            span.className = isGood ? 'delta-good' : 'delta-bad';
            span.textContent = ` (${delta > 0 ? '+' : ''}${delta}%)`;
            td.appendChild(span);
          }
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    benchTableWrap.appendChild(table);
  }

  function buildMarkdownTable() {
    const cols = getLatestByMode(benchRuns);
    if (!cols.length) return '';
    const baseline = cols.find((c) => c.mode === 'Stock (OFF)') || cols[0];
    const isUk = currentLang === 'uk';

    const headers = [isUk ? 'Метрика' : 'Metric'].concat(
      cols.map((c) => (c.passCount > 1 ? `${c.mode} (med×${c.passCount})` : c.mode))
    );
    const sep = [':---'].concat(cols.map(() => '---:'));

    const lines = [
      `| ${headers.join(' | ')} |`,
      `| ${sep.join(' | ')} |`
    ];

    METRIC_ROWS.forEach((row) => {
      const cells = [isUk ? row.labelUk : row.labelEn];
      cols.forEach((run) => {
        const valStr = formatVal(run[row.key], row.unit);
        if (baseline && run.id !== baseline.id && row.higherIsBetter !== null) {
          const delta = computeDelta(baseline[row.key], run[row.key]);
          if (delta !== null && delta !== 0) {
            cells.push(`${valStr} (${delta > 0 ? '+' : ''}${delta}%)`);
            return;
          }
        }
        cells.push(valStr);
      });
      lines.push(`| ${cells.join(' | ')} |`);
    });

    return lines.join('\n');
  }

  // 1. Summary CSV (Clean comparison table across modes + environment metadata)
  function buildSummaryCsv() {
    const cols = getLatestByMode(benchRuns);
    if (!cols.length) return '';
    const isUk = currentLang === 'uk';
    const header = ['Metric', 'Unit'].concat(
      cols.map((c) => (c.passCount > 1 ? `${c.mode} (medx${c.passCount})` : c.mode))
    );
    const lines = [csvLine(header)];

    METRIC_ROWS.forEach((row) => {
      const label = isUk ? row.labelUk : row.labelEn;
      const vals = cols.map((run) => run[row.key]);
      lines.push(csvLine([label, row.unit.trim()].concat(vals)));
    });

    // Append environment context rows at bottom
    const envRows = [
      ['Chat Path', '', (r) => r.chatPath],
      ['Nav Type', '', (r) => r.navType],
      ['Cold Session', '', (r) => r.isColdSession],
      ['Was Streaming', '', (r) => r.wasStreaming],
      ['Viewport (WxH@DPR)', '', (r) => `${r.viewportWidth}x${r.viewportHeight}@${r.devicePixelRatio}`],
      ['Heap Limit (MB)', 'MB', (r) => r.heapLimitMB],
      ['Slowest Element', '', (r) => r.slowestElementLabel],
      ['Loaded / Pending Images', '', (r) => `${r.loadedImgCount}/${r.pendingImgCount}`],
      ['Timestamp', '', (r) => r.timestamp]
    ];
    envRows.forEach((er) => {
      lines.push(csvLine([er[0], er[1]].concat(cols.map((r) => er[2](r)))));
    });

    return '\uFEFF' + lines.join('\n') + '\n';
  }

  // 2. Cold Start CSV (Dedicated table for post-reload startup timings)
  function buildColdStartCsv() {
    const cols = getLatestByMode(benchRuns);
    if (!cols.length) return '';
    const header = [
      'run_id', 'timestamp', 'mode', 'preset', 'chat_path', 'nav_type', 'is_cold_session',
      'script_start_ms', 'ttfb_ms', 'fp_ms', 'fcp_ms', 'lcp_ms',
      'dom_interactive_ms', 'dom_content_loaded_ms', 'load_event_ms', 'nav_duration_ms',
      'main_ready_ms', 'editor_ready_ms', 'first_turn_ready_ms', 'first_dom_pass_ms',
      'boot_resource_count', 'cold_cache_ratio_pct', 'page_uptime_sec'
    ];
    const lines = [csvLine(header)];
    cols.forEach((r) => {
      const cs = r.coldStart || {};
      lines.push(csvLine([
        r.id, r.timestamp, r.mode, r.preset, r.chatPath,
        cs.navType || r.navType, cs.isColdSession,
        cs.scriptStartMs, cs.ttfbMs, cs.fpMs, cs.fcpMs, cs.lcpMs,
        cs.domInteractiveMs, cs.domContentLoadedMs, cs.loadEventMs, cs.navDurationMs,
        cs.mainReadyMs, cs.editorReadyMs, cs.firstTurnReadyMs, cs.firstDomPassMs,
        cs.bootResourceCount, cs.coldCacheRatioPct, cs.pageUptimeSec
      ]));
    });
    return '\uFEFF' + lines.join('\n') + '\n';
  }

  // 3. Elements CSV (Every loaded turn/sub-block and its individual timing & complexity)
  function buildElementsCsv() {
    const cols = getLatestByMode(benchRuns);
    const header = [
      'run_id', 'mode', 'chat_path', 'element_index', 'turn_index', 'element_type', 'role_or_tag',
      'status', 'protect_reason', 'is_connected', 'in_viewport',
      'rect_top', 'rect_left', 'width', 'height', 'aspect_ratio',
      'computed_cv', 'computed_contain',
      'subtree_nodes', 'max_depth', 'text_chars', 'dom_density_score',
      'katex_count', 'code_blocks', 'code_lines', 'table_blocks', 'svg_count',
      'img_total', 'img_complete', 'img_incomplete', 'img_broken_zero_w', 'img_lazy_count',
      'media_count', 'media_ready_state', 'has_focus', 'has_selection',
      'elem_time_ms', 'share_of_total_elem_ms_pct', 'is_top_slow_element', 'slow_reason'
    ];
    const lines = [csvLine(header)];
    cols.forEach((r) => {
      const elems = Array.isArray(r.elements) ? r.elements : [];
      elems.forEach((el) => {
        lines.push(csvLine([
          r.id, r.mode, r.chatPath, el.elementIndex, el.turnIndex, el.elementType, el.roleOrTag,
          el.status, el.protectReason, el.isConnected, el.inViewport,
          el.rectTop, el.rectLeft, el.width, el.height, el.aspectRatio,
          el.computedCv, el.computedContain,
          el.subtreeNodes, el.maxDepth, el.textChars, el.domDensityScore,
          el.katexCount, el.codeBlocks, el.codeLines, el.tableBlocks, el.svgCount,
          el.imgTotal, el.imgComplete, el.imgIncomplete, el.imgBrokenZeroW, el.imgLazyCount,
          el.mediaCount, el.mediaReadyState, el.hasFocus, el.hasSelection,
          el.elemTimeMs, el.shareOfTotalElemMsPct, el.isTopSlowElement, el.slowReason
        ]));
      });
    });
    return '\uFEFF' + lines.join('\n') + '\n';
  }

  // 4. Resources CSV (Every PerformanceResourceTiming entry and its timing)
  function buildResourcesCsv() {
    const cols = getLatestByMode(benchRuns);
    const header = [
      'run_id', 'mode', 'resource_index', 'domain', 'path_short', 'initiator_type', 'category',
      'protocol', 'delivery_type', 'response_status', 'is_dnr_blocked', 'cache_hint',
      'start_time_ms', 'duration_ms', 'dns_ms', 'connect_ms', 'ttfb_ms', 'download_ms',
      'transfer_size_bytes', 'encoded_body_bytes', 'decoded_body_bytes'
    ];
    const lines = [csvLine(header)];
    cols.forEach((r) => {
      const resList = Array.isArray(r.resources) ? r.resources : [];
      resList.forEach((rs) => {
        lines.push(csvLine([
          r.id, r.mode, rs.resourceIndex, rs.domain, rs.pathShort, rs.initiatorType, rs.category,
          rs.protocol, rs.deliveryType, rs.responseStatus, rs.isDnrBlocked, rs.cacheHint,
          rs.startTimeMs, rs.durationMs, rs.dnsMs, rs.connectMs, rs.ttfbMs, rs.downloadMs,
          rs.transferSizeBytes, rs.encodedBodyBytes, rs.decodedBodyBytes
        ]));
      });
    });
    return '\uFEFF' + lines.join('\n') + '\n';
  }

  // 5. Unified Full Report CSV (record_type = summary | cold_start | pass | element | resource)
  function buildFullReportCsv() {
    const cols = getLatestByMode(benchRuns);
    if (!cols.length) return '';
    const header = [
      'record_type', 'run_id', 'timestamp', 'mode', 'pass_index', 'item_name_or_metric',
      'category_or_status', 'value_or_time_ms', 'unit', 'extra_1', 'extra_2', 'extra_3', 'details'
    ];
    const lines = [csvLine(header)];

    cols.forEach((r) => {
      // A. Summary metrics
      METRIC_ROWS.forEach((mr) => {
        lines.push(csvLine([
          'summary', r.id, r.timestamp, r.mode, `medx${r.passCount}`,
          mr.labelEn, mr.key, r[mr.key], mr.unit.trim(),
          r.chatPath, `${r.viewportWidth}x${r.viewportHeight}@${r.devicePixelRatio}`,
          r.wasStreaming ? 'streaming' : 'idle', ''
        ]));
      });

      // B. Cold Start record
      const cs = r.coldStart || {};
      const coldFields = [
        ['cold_ttfb_ms', cs.ttfbMs], ['cold_fp_ms', cs.fpMs], ['cold_fcp_ms', cs.fcpMs],
        ['cold_lcp_ms', cs.lcpMs], ['cold_dom_interactive_ms', cs.domInteractiveMs],
        ['cold_dcl_ms', cs.domContentLoadedMs], ['cold_load_ms', cs.loadEventMs],
        ['cold_main_ready_ms', cs.mainReadyMs], ['cold_editor_ready_ms', cs.editorReadyMs],
        ['cold_first_turn_ready_ms', cs.firstTurnReadyMs], ['cold_first_dom_pass_ms', cs.firstDomPassMs],
        ['cold_cache_ratio_pct', cs.coldCacheRatioPct]
      ];
      coldFields.forEach((cf) => {
        lines.push(csvLine([
          'cold_start', r.id, r.timestamp, r.mode, 0,
          cf[0], cs.navType || r.navType, cf[1], cf[0].endsWith('_pct') ? '%' : 'ms',
          cs.isColdSession ? 'cold_session' : 'warm_session',
          `boot_res=${cs.bootResourceCount || 0}`, `uptime=${cs.pageUptimeSec || 0}s`, ''
        ]));
      });

      // C. Per-pass raw metrics
      const passes = Array.isArray(r.rawPasses) ? r.rawPasses : [];
      passes.forEach((p) => {
        lines.push(csvLine([
          'pass', r.id, p.timestamp, r.mode, p.passIndex,
          'pass_metrics', p.wasStreaming ? 'streaming' : 'idle', p.avgFps, 'fps',
          `1pctLow=${p.onePctLowFps}`, `p95=${p.p95FrameMs}ms`, `tbt=${p.tbtMs}ms`,
          `scroll=${p.scrollRangePx}px(${p.scrollCoveragePct}%);styleLayout=${p.styleLayoutAvgMs}ms;heap=${p.heapBeforeMB}->${p.heapAfterMB}MB;cvUnfreeze=${p.cvUnfreezeCount}(max ${p.cvUnfreezeMaxFrameMs}ms);inpP95=${p.inputToFrameP95Ms}ms`
        ]));
      });

      // D. Every loaded element and its individual timing
      const elems = Array.isArray(r.elements) ? r.elements : [];
      elems.forEach((el) => {
        lines.push(csvLine([
          'element', r.id, r.timestamp, r.mode, el.turnIndex,
          `${el.elementType}#${el.elementIndex}(${el.roleOrTag})`,
          `${el.status}${el.protectReason ? ':' + el.protectReason : ''}`,
          el.elemTimeMs, 'ms',
          `nodes=${el.subtreeNodes};depth=${el.maxDepth};density=${el.domDensityScore}`,
          `katex=${el.katexCount};code=${el.codeBlocks}(${el.codeLines}L);tables=${el.tableBlocks}`,
          `imgs=${el.imgComplete}/${el.imgTotal};inVP=${el.inViewport};${el.width}x${el.height}`,
          `cv=${el.computedCv};contain=${el.computedContain};share=${el.shareOfTotalElemMsPct}%;topSlow=${el.isTopSlowElement};reason=${el.slowReason}`
        ]));
      });

      // E. Every network resource and its timing
      const resList = Array.isArray(r.resources) ? r.resources : [];
      resList.forEach((rs) => {
        lines.push(csvLine([
          'resource', r.id, r.timestamp, r.mode, rs.resourceIndex,
          `${rs.domain}${rs.pathShort}`, `${rs.category}:${rs.initiatorType}`,
          rs.durationMs, 'ms',
          `transfer=${rs.transferSizeBytes}B;decoded=${rs.decodedBodyBytes}B`,
          `status=${rs.responseStatus};proto=${rs.protocol};deliv=${rs.deliveryType || ''}`,
          `cache=${rs.cacheHint};blocked=${rs.isDnrBlocked}`,
          `start=${rs.startTimeMs}ms;dns=${rs.dnsMs}ms;conn=${rs.connectMs}ms;ttfb=${rs.ttfbMs}ms;dl=${rs.downloadMs}ms`
        ]));
      });
    });

    return '\uFEFF' + lines.join('\n') + '\n';
  }

  function triggerDownload(filename, mimeType, content) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Keep storage compact: store latest full snapshot per mode + up to 6 lightweight archived runs
  function saveBenchRun(newRun, cb) {
    // Strip heavy elements/resources from older runs of the SAME mode to stay well under storage quota
    for (let i = 0; i < benchRuns.length; i++) {
      if (benchRuns[i].mode === newRun.mode) {
        benchRuns[i].elements = [];
        benchRuns[i].resources = [];
      }
    }
    benchRuns.push(newRun);
    if (benchRuns.length > 12) {
      benchRuns = benchRuns.slice(-12);
    }
    const payload = {};
    payload[BENCH_STORAGE_KEY] = benchRuns;
    chrome.storage.local.set(payload, () => {
      if (cb) cb();
    });
  }

  function startBenchmark(passCount) {
    const pack = getPack();
    const total = passCount === 3 ? 3 : 1;
    const includeDetails = collectDetailsChk ? Boolean(collectDetailsChk.checked) : true;
    runBench3Btn.disabled = true;
    runBench1Btn.disabled = true;
    const activeBtn = total === 3 ? runBench3Btn : runBench1Btn;
    activeBtn.textContent = pack.btnRunningBench(total);
    setBenchStatus('', false);

    queryActiveTab({ type: 'GUL_RUN_BENCHMARK', passes: total, includeDetails }, (res) => {
      runBench3Btn.disabled = false;
      runBench1Btn.disabled = false;
      runBench3Btn.textContent = getPack().btnRunBench3;
      runBench1Btn.textContent = getPack().btnRunBench1;

      if (!res || res.error) {
        setBenchStatus((res && res.error) || getPack().statusErrTab, true);
        return;
      }

      saveBenchRun(res, () => {
        renderBenchTable();
        if (res.coldStart) renderColdPreview({ mode: res.mode, coldStart: res.coldStart });
        const elCnt = Array.isArray(res.elements) ? res.elements.length : 0;
        const resCnt = Array.isArray(res.resources) ? res.resources.length : 0;
        setBenchStatus(getPack().statusDone(res.mode, res.passCount || total, elCnt, resCnt), false);
      });
    });
  }

  if (reloadTabBtn) {
    reloadTabBtn.addEventListener('click', () => {
      if (!chrome.tabs || !chrome.tabs.query || !chrome.tabs.reload) return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || typeof tab.id !== 'number') return;
        chrome.tabs.reload(tab.id, {}, () => {
          setBenchStatus(getPack().coldReloading, false);
        });
      });
    });
  }

  if (runBench3Btn) runBench3Btn.addEventListener('click', () => startBenchmark(3));
  if (runBench1Btn) runBench1Btn.addEventListener('click', () => startBenchmark(1));

  exportFullCsvBtn.addEventListener('click', () => {
    const csv = buildFullReportCsv();
    if (!csv) return;
    triggerDownload('gemini-benchmark-full-report.csv', 'text/csv;charset=utf-8', csv);
    setBenchStatus(getPack().statusExported('gemini-benchmark-full-report.csv'), false);
  });

  exportSummaryCsvBtn.addEventListener('click', () => {
    const csv = buildSummaryCsv();
    if (!csv) return;
    triggerDownload('gemini-benchmark-summary.csv', 'text/csv;charset=utf-8', csv);
    setBenchStatus(getPack().statusExported('gemini-benchmark-summary.csv'), false);
  });

  exportElementsCsvBtn.addEventListener('click', () => {
    const csv = buildElementsCsv();
    if (!csv) return;
    triggerDownload('gemini-benchmark-elements.csv', 'text/csv;charset=utf-8', csv);
    setBenchStatus(getPack().statusExported('gemini-benchmark-elements.csv'), false);
  });

  exportColdCsvBtn.addEventListener('click', () => {
    const csv = buildColdStartCsv();
    if (!csv) return;
    triggerDownload('gemini-benchmark-cold-start.csv', 'text/csv;charset=utf-8', csv);
    setBenchStatus(getPack().statusExported('gemini-benchmark-cold-start.csv'), false);
  });

  exportResourcesCsvBtn.addEventListener('click', () => {
    const csv = buildResourcesCsv();
    if (!csv) return;
    triggerDownload('gemini-benchmark-resources.csv', 'text/csv;charset=utf-8', csv);
    setBenchStatus(getPack().statusExported('gemini-benchmark-resources.csv'), false);
  });

  copyMdBtn.addEventListener('click', () => {
    const md = buildMarkdownTable();
    if (!md) return;
    navigator.clipboard.writeText(md).then(() => {
      setBenchStatus(getPack().statusCopied, false);
    }).catch(() => {
      triggerDownload('gemini-benchmark-table.md', 'text/markdown;charset=utf-8', md);
      setBenchStatus(getPack().statusExported('gemini-benchmark-table.md'), false);
    });
  });

  exportJsonBtn.addEventListener('click', () => {
    if (!benchRuns.length) return;
    const json = JSON.stringify(benchRuns, null, 2);
    triggerDownload('gemini-benchmark-raw.json', 'application/json;charset=utf-8', json);
    setBenchStatus(getPack().statusExported('gemini-benchmark-raw.json'), false);
  });

  clearBenchBtn.addEventListener('click', () => {
    benchRuns = [];
    const payload = {};
    payload[BENCH_STORAGE_KEY] = [];
    chrome.storage.local.set(payload, () => {
      renderBenchTable();
      setBenchStatus(getPack().statusCleared, false);
    });
  });

  chrome.storage.local.get(null, (stored) => {
    const state = migrateStored(stored);
    benchRuns = Array.isArray(stored && stored[BENCH_STORAGE_KEY]) ? stored[BENCH_STORAGE_KEY] : [];
    syncUiState(state, false);
    renderBenchTable();
  });

  if (langEnBtn) langEnBtn.addEventListener('click', () => setLanguage('en'));
  if (langUkBtn) langUkBtn.addEventListener('click', () => setLanguage('uk'));
  if (btnStealth) btnStealth.addEventListener('click', () => applyPreset('stealth'));
  if (btnBareMetal) btnBareMetal.addEventListener('click', () => applyPreset('bare-metal'));

  checkboxes.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => {
      const next = readStateFromUi();
      const payload = { preset: next.preset };
      payload[id] = el.checked;
      chrome.storage.local.set(payload, () => {
        optionsGroup.classList.toggle('disabled-group', !next.enabled);
        foldSubGroup.classList.toggle('disabled-group', !next.foldOldTurns);
        updatePresetUi(next.preset);
        syncDnrRulesets(next, true);
        setTimeout(() => queryActiveTab({ type: 'GUL_GET_STATS' }), 150);
      });
    });
  });

  keepTurnsEl.addEventListener('change', () => {
    chrome.storage.local.set({ keepTurns: Number(keepTurnsEl.value) || DEFAULT_KEEP_TURNS }, () => {
      setTimeout(() => queryActiveTab({ type: 'GUL_GET_STATS' }), 150);
    });
  });

  if (rescanBtn) {
    rescanBtn.addEventListener('click', () => {
      queryActiveTab({ type: 'GUL_RESCAN' });
    });
  }

  queryActiveTab({ type: 'GUL_GET_STATS' });
})();
