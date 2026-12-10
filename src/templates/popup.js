(() => {
  'use strict';

  const RULESET_TELEMETRY = 'gemini_telemetry_blocker';
  const RULESET_WEBFONTS = 'gemini_webfont_blocker';
  const RULESET_DECOR = 'gemini_decor_blocker';
  const DEFAULT_KEEP_TURNS = {{DEFAULT_KEEP_TURNS}};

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
      optTelemetry: 'Block telemetry via {{DNR_LABEL_EN}} (BotGuard/WAA safe)',
      optCv: '{{OPT_CV_EN}}',
      optProtectRich: 'Protect turns with Canvas, video, audio & interactive widgets',
      sectionVisual: 'Visual stripping & Bare-Metal UI',
      optNoFx: 'Instant UI: no shadows, blur, gradients, or ripples (targeted)',
      optFlatUi: 'Clean flat UI (6px corners, crisp 1px borders)',
      optCompact: 'Compact bottom input bar (hide footer disclaimer)',
      optWide: 'Wide chat layout (better for code blocks & tables)',
      optSysFonts: 'System fonts + block web fonts (icons & KaTeX intact)',
      optHideDecor: 'Hide decorative avatars, illustrations & Lottie animations',
      optFoldOld: 'Fold older turns into compact bars (content-visibility: hidden)',
      optKeepOpen: 'Keep expanded:',
/* @IF:X86 */
      keep2: 'Last 2 (Low-RAM)',
      keep3: 'Last 3 (32-bit)',
      keep4: 'Last 4',
      keep6: 'Last 6',
      keep10: 'Last 10',
/* @ELSE */
      keep3: 'Last 3',
      keep6: 'Last 6',
      keep10: 'Last 10',
      keep15: 'Last 15',
/* @ENDIF */
      optUnfoldFind: 'Auto-expand folded turns on Ctrl+F search',
/* @IF:FIREFOX */
      ffPermText: 'Firefox MV3 requires granting host access for gemini.google.com.',
      ffPermBtn: 'Grant Gemini permission',
/* @ENDIF */
      btnRescan: 'Rescan',
      rescanTitle: 'Rescan active chat',
      reloadHint: 'Font/Lottie network rules changed — reload the tab (F5) to fully restore native assets.',
      footer: 'Alt+Shift+E — toggle history folding · 0 background processes.',
      openGeminiHint: 'Open gemini.google.com for live stats',
      dnrLine: (t, f, d) => `{{DNR_LABEL_EN}}: Telemetry ${t ? 'ON' : 'OFF'} · Fonts ${f ? 'BLOCK' : 'NATIVE'} · Lottie ${d ? 'BLOCK' : 'ON'}`,
      liveStats: (s) => {
        const modeDetail = s.foldedTurns > 0
          ? `folded ${s.foldedTurns}`
          : `isolated ${s.isolatedTurns || 0}`;
        const guardPart = s.protectedTurns > 0 ? ` · guarded ${s.protectedTurns}` : '';
        return `Turns: ${s.totalTurns} (${modeDetail}${guardPart}) · DOM: ${s.domNodes}`;
      }
    },
    uk: {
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
      optTelemetry: 'Блокувати телеметрію в {{DNR_LABEL_UK}} (BotGuard/WAA захищено)',
      optCv: '{{OPT_CV_UK}}',
      optProtectRich: 'Захищати ходи з Canvas, відео, аудіо та інтерактивними елементами',
      sectionVisual: 'Візуальне спрощення та Bare-Metal UI',
      optNoFx: 'Миттєвий UI без тіней, блюру, градієнтів і риплів (таргетовано)',
      optFlatUi: 'Охайний плоский UI (6px скруглень, тонкі рамки 1px)',
      optCompact: 'Компактна нижня панель вводу (без підпису внизу)',
      optWide: 'Широкий режим чату (зручніше для коду й таблиць)',
      optSysFonts: 'Системні шрифти + блок веб-шрифтів (іконки й KaTeX цілі)',
      optHideDecor: 'Приховати декоративні аватари, ілюстрації та Lottie',
      optFoldOld: 'Згортати старі повідомлення у плашки (content-visibility: hidden)',
      optKeepOpen: 'Залишати відкритими:',
/* @IF:X86 */
      keep2: 'Останні 2 (Low-RAM)',
      keep3: 'Останні 3 (32-біт)',
      keep4: 'Останні 4',
      keep6: 'Останні 6',
      keep10: 'Останні 10',
/* @ELSE */
      keep3: 'Останні 3',
      keep6: 'Останні 6',
      keep10: 'Останні 10',
      keep15: 'Останні 15',
/* @ENDIF */
      optUnfoldFind: 'Авто-розгортати при пошуку Ctrl+F',
/* @IF:FIREFOX */
      ffPermText: 'Firefox MV3 потребує дозволу на доступ до gemini.google.com.',
      ffPermBtn: 'Надати дозвіл для Gemini',
/* @ENDIF */
      btnRescan: 'Оновити',
      rescanTitle: 'Пересканувати активний чат',
      reloadHint: 'Мережеві правила шрифтів/Lottie змінено — оновіть вкладку (F5), щоб повністю повернути рідні ресурси.',
      footer: 'Alt+Shift+E — розгорнути/згорнути історію · 0 фонових процесів.',
      openGeminiHint: 'Відкрийте gemini.google.com для метрик',
      dnrLine: (t, f, d) => `{{DNR_LABEL_UK}}: Телеметрія ${t ? 'ON' : 'OFF'} · Шрифти ${f ? 'БЛОК' : 'РІДНІ'} · Lottie ${d ? 'БЛОК' : 'ON'}`,
      liveStats: (s) => {
        const modeDetail = s.foldedTurns > 0
          ? `згорн. ${s.foldedTurns}`
          : `ізол. ${s.isolatedTurns || 0}`;
        const guardPart = s.protectedTurns > 0 ? ` · зах. ${s.protectedTurns}` : '';
        return `Ходів: ${s.totalTurns} (${modeDetail}${guardPart}) · DOM: ${s.domNodes}`;
      }
    }
  };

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

  let currentLang = 'en';
  let lastNetVisualState = null;
  let lastStats = null;
  let lastDnrFlags = { t: true, f: true, d: true };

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
    if (presetDesc) {
      presetDesc.textContent = pack.presetDescs[key];
    }
    if (btnStealth) {
      btnStealth.classList.toggle('active-stealth', key === 'stealth');
    }
    if (btnBareMetal) {
      btnBareMetal.classList.toggle('active-bare', key === 'bare-metal');
    }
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
      setTimeout(() => queryActiveTab('GUL_GET_STATS'), 150);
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

  function queryActiveTab(messageType) {
    if (!chrome.tabs || !chrome.tabs.query) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || typeof tab.id !== 'number') {
        renderLiveStats(null);
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: messageType }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          renderLiveStats(null);
          return;
        }
        renderLiveStats(resp);
      });
    });
  }

  chrome.storage.local.get(null, (stored) => {
    const state = migrateStored(stored);
    syncUiState(state, false);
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
        setTimeout(() => queryActiveTab('GUL_GET_STATS'), 150);
      });
    });
  });

  keepTurnsEl.addEventListener('change', () => {
    chrome.storage.local.set({ keepTurns: Number(keepTurnsEl.value) || DEFAULT_KEEP_TURNS }, () => {
      setTimeout(() => queryActiveTab('GUL_GET_STATS'), 150);
    });
  });

  if (rescanBtn) {
    rescanBtn.addEventListener('click', () => {
      queryActiveTab('GUL_RESCAN');
    });
  }
/* @IF:FIREFOX */

  // Firefox MV3 host permission helper (only gemini.google.com — no gstatic origins needed!)
  const REQUIRED_ORIGINS = ['https://gemini.google.com/*'];
  const permBanner = document.getElementById('permBanner');
  const grantPermBtn = document.getElementById('grantPermBtn');

  function checkFirefoxPermissions() {
    if (!permBanner || !chrome.permissions || !chrome.permissions.contains) return;
    chrome.permissions.contains({ origins: REQUIRED_ORIGINS }, (hasAll) => {
      permBanner.classList.toggle('visible', !hasAll);
    });
  }

  if (grantPermBtn && chrome.permissions && chrome.permissions.request) {
    grantPermBtn.addEventListener('click', () => {
      chrome.permissions.request({ origins: REQUIRED_ORIGINS }, (granted) => {
        if (permBanner) permBanner.classList.toggle('visible', !granted);
        if (granted) {
          setTimeout(() => queryActiveTab('GUL_GET_STATS'), 200);
        }
      });
    });
  }

  checkFirefoxPermissions();
/* @ENDIF */

  queryActiveTab('GUL_GET_STATS');
})();
