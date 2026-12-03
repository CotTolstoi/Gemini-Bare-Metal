
  // ==========================================================================
  // BENCHMARK ENGINE v5.4.0 (Full Telemetry, Cold Start, INP/CV-Unfreeze,
  // Per-Element Profiler & Detailed Resource Timing for Complete CSV Export)
  // ==========================================================================
  let benchRunning = false;

  const TELEMETRY_PATTERNS = [
    'play.google.com/log',
    'ogads-pa.clients6.google.com',
    '/client_204',
    '/gen_204',
    '/_/BardChatUi/browserinfo',
    'google-analytics.com',
    'googletagmanager.com',
    'feedback.googleusercontent.com'
  ];

  const FONT_PATTERNS = [
    'fonts.gstatic.com',
    'googlesans',
    'productsans',
    'roboto',
    '.woff',
    '.woff2',
    '.ttf'
  ];

  const RPC_PATTERNS = [
    'StreamGenerate',
    'batchexecute',
    'waa-pa.clients6.google.com',
    'jnn-pa.googleapis.com',
    'RotateCookies'
  ];

  function matchesAnyPattern(url, patterns) {
    if (!url) return false;
    for (let i = 0; i < patterns.length; i++) {
      if (url.includes(patterns[i])) return true;
    }
    return false;
  }

  function findScrollContainer() {
    const candidates = [
      document.querySelector('infinite-scroller.chat-history'),
      document.querySelector('chat-window infinite-scroller'),
      document.querySelector('main infinite-scroller'),
      document.querySelector('chat-window'),
      document.querySelector('main')
    ];
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el && el.scrollHeight > el.clientHeight + 40) return el;
    }
    const root = document.querySelector('main') || document.body;
    if (root) {
      const all = root.querySelectorAll('div, infinite-scroller, section');
      let best = null;
      let bestOverflow = 40;
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        const overflow = el.scrollHeight - el.clientHeight;
        if (overflow > bestOverflow) {
          const style = getComputedStyle(el);
          if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
            best = el;
            bestOverflow = overflow;
          }
        }
      }
      if (best) return best;
    }
    return document.scrollingElement || document.documentElement;
  }

  function showBenchHud(text) {
    let hud = document.getElementById('gul-bench-hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'gul-bench-hud';
      document.body.appendChild(hud);
    }
    hud.textContent = text;
  }

  function hideBenchHud() {
    const hud = document.getElementById('gul-bench-hud');
    if (hud) hud.remove();
  }

  function getModeLabel() {
    if (!settings.enabled) return 'Stock (OFF)';
    if (settings.preset === 'stealth') return 'Stealth';
    if (settings.preset === 'bare-metal') return 'Bare-Metal';
    return 'Custom';
  }

  function roundNum(v, decimals) {
    if (typeof v !== 'number' || !isFinite(v)) return null;
    const p = Math.pow(10, decimals);
    return Math.round(v * p) / p;
  }

  function percentile(sortedArr, p) {
    if (!sortedArr.length) return 0;
    const idx = Math.min(sortedArr.length - 1, Math.floor(sortedArr.length * p));
    return sortedArr[idx];
  }

  function medianOfNumbers(values) {
    const valid = values.filter((v) => typeof v === 'number' && isFinite(v));
    if (!valid.length) return null;
    valid.sort((a, b) => a - b);
    const mid = Math.floor(valid.length / 2);
    const med = valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
    return Number(med.toFixed(2));
  }

  function collectColdStartMetrics() {
    sampleUiMilestones();
    try {
      const navs = performance.getEntriesByType('navigation');
      if (navs && navs[0]) {
        const nav = navs[0];
        coldStartState.navType = nav.type || 'unknown';
        const reqStart = Number(nav.requestStart) || 0;
        const respStart = Number(nav.responseStart) || 0;
        if (respStart >= reqStart && respStart > 0) {
          coldStartState.ttfbMs = roundNum(respStart - reqStart, 1);
        }
        if (nav.domInteractive > 0) {
          coldStartState.domInteractiveMs = roundNum(nav.domInteractive, 1);
        }
        if (nav.domContentLoadedEventEnd > 0) {
          coldStartState.domContentLoadedMs = roundNum(nav.domContentLoadedEventEnd, 1);
        }
        if (nav.loadEventEnd > 0) {
          coldStartState.loadEventMs = roundNum(nav.loadEventEnd, 1);
        }
        if (nav.duration > 0) {
          coldStartState.navDurationMs = roundNum(nav.duration, 1);
        }
      }
    } catch (_) {}

    // Fallback paint entries lookup if observer missed anything
    try {
      const paints = performance.getEntriesByType('paint') || [];
      for (let i = 0; i < paints.length; i++) {
        if (paints[i].name === 'first-paint' && coldStartState.fpMs === null) {
          coldStartState.fpMs = roundNum(paints[i].startTime, 1);
        }
        if (paints[i].name === 'first-contentful-paint' && coldStartState.fcpMs === null) {
          coldStartState.fcpMs = roundNum(paints[i].startTime, 1);
        }
      }
    } catch (_) {}

    // Calculate boot cache ratio from resources loaded within loadEventEnd (or first 10s)
    let bootResTotal = 0;
    let bootResZeroOrFast = 0;
    const cutoffMs = (coldStartState.loadEventMs || 10000) + 500;
    try {
      const entries = performance.getEntriesByType('resource') || [];
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if ((Number(e.startTime) || 0) <= cutoffMs) {
          bootResTotal++;
          const tSize = Number(e.transferSize) || 0;
          const dSize = Number(e.decodedBodySize) || 0;
          const dur = Number(e.duration) || 0;
          const deliv = typeof e.deliveryType === 'string' ? e.deliveryType : '';
          if (deliv === 'cache' || (tSize === 0 && dSize > 0) || dur <= 20) bootResZeroOrFast++;
        }
      }
    } catch (_) {}

    return Object.assign({}, coldStartState, {
      bootResourceCount: bootResTotal,
      coldCacheRatioPct: bootResTotal > 0 ? Math.round((bootResZeroOrFast / bootResTotal) * 100) : 0,
      pageUptimeSec: roundNum(performance.now() / 1000, 1)
    });
  }

  function classifyResourceUrl(url) {
    if (matchesAnyPattern(url, TELEMETRY_PATTERNS)) return 'telemetry';
    if (matchesAnyPattern(url, FONT_PATTERNS)) return 'webfont';
    if (matchesAnyPattern(url, RPC_PATTERNS)) return 'rpc_or_api';
    if (url.includes('gstatic.com/') && url.toLowerCase().includes('lottie')) return 'decor_lottie';
    if (url.includes('gstatic.com/')) return 'gstatic';
    return 'other';
  }

  // Accurate Chromium ResourceTiming classifier:
  // - Cross-origin no-cors responses (e.g. gstatic.com scripts/CSS, sendBeacon, gtm.js)
  //   always expose responseStatus=0, transferSize=0, decodedBodySize=0, nextHopProtocol=""
  //   even when they SUCCEED over the network in 150-1000ms.
  // - Never label non-blocked categories (gstatic, rpc_or_api, other) as DNR-blocked.
  // - Separate fast DNR blocks (status=0 & dur<=15ms) from slow opaque/queued status=0 entries.
  // - Measure gstatic objectively via median duration (ms) and fast/cached ratio (<=20ms or explicit cache).
  function collectNetworkMetrics(includeDetails) {
    let totalRequests = 0;
    let totalTransferBytes = 0;
    let totalDecodedBytes = 0;
    let cachedDecodedBytes = 0;

    let gstaticTotal = 0;
    let gstaticExplicitCacheHits = 0;
    let gstaticFastOrCachedCount = 0;
    const gstaticDurations = [];

    let fontActiveRequests = 0;
    let fontBlockedCount = 0;

    let telemetryActiveRequests = 0;
    let telemetryBlockedFastCount = 0;
    let telemetryOpaqueSlowCount = 0;

    const detailedResources = [];

    try {
      const entries = performance.getEntriesByType('resource') || [];
      totalRequests = entries.length;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const name = e.name || '';
        const tSize = Number(e.transferSize) || 0;
        const encSize = Number(e.encodedBodySize) || 0;
        const dSize = Number(e.decodedBodySize) || 0;
        const status = typeof e.responseStatus === 'number' ? e.responseStatus : null;
        const proto = typeof e.nextHopProtocol === 'string' ? e.nextHopProtocol : '';
        const deliveryType = typeof e.deliveryType === 'string' ? e.deliveryType : '';
        const dur = Number(e.duration) || 0;

        totalTransferBytes += tSize;
        totalDecodedBytes += dSize;
        const isExplicitCache = deliveryType === 'cache' || (tSize === 0 && dSize > 0);
        if (isExplicitCache && dSize > 0) cachedDecodedBytes += dSize;

        const category = classifyResourceUrl(name);
        const isZeroOpaque = (status === null || status === 0) && tSize === 0 && dSize === 0 && !proto;
        const isConfirmedCompleted = (status !== null && status >= 200) || tSize > 0 || dSize > 0 || Boolean(proto);

        let isDnrBlocked = false;
        let cacheHint = 'network';

        if (isConfirmedCompleted) {
          isDnrBlocked = false;
          if (isExplicitCache) cacheHint = 'explicit_cache';
          else if (dur <= 20) cacheHint = 'network_fast';
          else cacheHint = 'network';
        } else if (isZeroOpaque) {
          if (category === 'webfont') {
            // fonts.gstatic.com always returns CORS headers (status=200, decodedBodySize>0) when allowed,
            // so status=0 with 0B decoded means the font was genuinely blocked or aborted.
            isDnrBlocked = true;
            cacheHint = dur <= 15 ? 'dnr_blocked_fast' : 'dnr_blocked_queued';
          } else if (category === 'telemetry' || category === 'decor_lottie') {
            if (dur <= 15) {
              isDnrBlocked = true;
              cacheHint = 'dnr_blocked_fast';
            } else {
              // Slow status=0 may be opaque no-cors (e.g. sendBeacon/gtm.js) OR boot-queued DNR block
              isDnrBlocked = false;
              cacheHint = 'opaque_or_queued_0b';
            }
          } else {
            // gstatic / rpc_or_api / other: NEVER falsely marked as DNR-blocked!
            isDnrBlocked = false;
            cacheHint = dur <= 20 ? 'opaque_fast' : 'opaque_cross_origin';
          }
        }

        if (category === 'gstatic') {
          gstaticTotal++;
          gstaticDurations.push(dur);
          if (isExplicitCache) gstaticExplicitCacheHits++;
          if (isExplicitCache || dur <= 20) gstaticFastOrCachedCount++;
        } else if (category === 'webfont') {
          if (isDnrBlocked) fontBlockedCount++;
          else fontActiveRequests++;
        } else if (category === 'telemetry') {
          if (isConfirmedCompleted) telemetryActiveRequests++;
          else if (isDnrBlocked) telemetryBlockedFastCount++;
          else telemetryOpaqueSlowCount++;
        }

        if (includeDetails && detailedResources.length < 400) {
          let domain = '';
          let pathShort = name;
          try {
            const u = new URL(name);
            domain = u.hostname;
            pathShort = (u.pathname + (u.search ? u.search.slice(0, 40) : '')).slice(0, 120);
          } catch (_) {
            pathShort = name.slice(0, 120);
          }

          const dnsMs = roundNum(Math.max(0, (e.domainLookupEnd || 0) - (e.domainLookupStart || 0)), 2);
          const connectMs = roundNum(Math.max(0, (e.connectEnd || 0) - (e.connectStart || 0)), 2);
          const ttfbMs = e.responseStart > 0 && e.requestStart > 0
            ? roundNum(Math.max(0, e.responseStart - e.requestStart), 2)
            : null;
          const downloadMs = e.responseEnd > 0 && e.responseStart > 0
            ? roundNum(Math.max(0, e.responseEnd - e.responseStart), 2)
            : null;

          detailedResources.push({
            resourceIndex: i + 1,
            domain,
            pathShort,
            initiatorType: e.initiatorType || 'other',
            category,
            protocol: proto,
            deliveryType,
            responseStatus: status,
            isDnrBlocked,
            cacheHint,
            startTimeMs: roundNum(e.startTime || 0, 1),
            durationMs: roundNum(dur, 2),
            dnsMs,
            connectMs,
            ttfbMs,
            downloadMs,
            transferSizeBytes: tSize,
            encodedBodyBytes: encSize,
            decodedBodyBytes: dSize
          });
        }
      }
    } catch (_) {}

    const gstaticFastPct = gstaticTotal > 0
      ? Math.round((gstaticFastOrCachedCount / gstaticTotal) * 100)
      : 0;
    const gstaticMedianMs = gstaticDurations.length
      ? roundNum(medianOfNumbers(gstaticDurations), 1)
      : null;
    const cacheByteRatioPct = totalDecodedBytes > 0
      ? Math.round((cachedDecodedBytes / totalDecodedBytes) * 100)
      : 0;

    return {
      totalRequests,
      transferKB: Math.round(totalTransferBytes / 1024),
      decodedKB: Math.round(totalDecodedBytes / 1024),
      cacheByteRatioPct,
      gstaticTotal,
      gstaticExplicitCacheHits,
      gstaticFastOrCachedCount,
      gstaticFastPct,
      gstaticMedianMs,
      fontRequests: fontActiveRequests,
      fontBlockedCount,
      telemetryRequests: telemetryActiveRequests,
      telemetryBlockedFastCount,
      telemetryOpaqueSlowCount,
      resources: detailedResources
    };
  }

  // Real Style + Layout invalidation on actual chat/editor elements
  function measureStyleLayoutCost(iterations) {
    const mainEl = document.querySelector('main') || document.body;
    const editor =
      document.querySelector('rich-textarea .ql-editor') ||
      document.querySelector('[contenteditable="true"]') ||
      mainEl;
    const sampleTurns = Array.from(document.querySelectorAll('.conversation-container')).slice(-4);
    const times = [];

    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now();
      mainEl.classList.toggle('gul-bench-measure', (i & 1) === 0);
      void mainEl.offsetHeight;
      if (editor) void editor.getBoundingClientRect();
      for (let j = 0; j < sampleTurns.length; j++) {
        void sampleTurns[j].offsetHeight;
      }
      const dt = performance.now() - t0;
      times.push(dt);
    }

    mainEl.classList.remove('gul-bench-measure');
    void mainEl.offsetHeight;

    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / (times.length || 1);
    const p95 = percentile(times, 0.95) || avg;
    return {
      avgMs: Number(avg.toFixed(2)),
      p95Ms: Number(p95.toFixed(2))
    };
  }

  // Synthetic Input-to-Next-Frame (INP-oriented) micro-probe on prompt editor
  function measureSyntheticInputToFrame(samples) {
    const editor =
      document.querySelector('rich-textarea .ql-editor') ||
      document.querySelector('[contenteditable="true"]') ||
      document.body;
    return new Promise((resolve) => {
      const deltas = [];
      let idx = 0;
      function nextSample() {
        const t0 = performance.now();
        if (editor) {
          editor.classList.toggle('gul-bench-probe', (idx & 1) === 0);
          void editor.getBoundingClientRect();
        }
        requestAnimationFrame(() => {
          deltas.push(performance.now() - t0);
          idx++;
          if (idx < samples) {
            nextSample();
          } else {
            if (editor) editor.classList.remove('gul-bench-probe');
            deltas.sort((a, b) => a - b);
            const avg = deltas.reduce((a, b) => a + b, 0) / (deltas.length || 1);
            resolve({
              avgMs: roundNum(avg, 2),
              p95Ms: roundNum(percentile(deltas, 0.95) || avg, 2)
            });
          }
        });
      }
      nextSample();
    });
  }

  function computeSubtreeDepth(rootEl, maxVisit) {
    let maxDepth = 0;
    let visited = 0;
    const stack = [[rootEl, 0]];
    while (stack.length > 0 && visited < maxVisit) {
      const item = stack.pop();
      const node = item[0];
      const depth = item[1];
      visited++;
      if (depth > maxDepth) maxDepth = depth;
      const children = node.children;
      if (children && children.length) {
        for (let i = children.length - 1; i >= 0; i--) {
          stack.push([children[i], depth + 1]);
        }
      }
    }
    return maxDepth;
  }

  function getTurnStatus(turnEl) {
    if (turnEl.classList.contains('gul-folded-turn')) return 'folded';
    if (turnEl.classList.contains('gul-protected-turn')) return 'protected';
    if (turnEl.classList.contains('gul-recent-turn')) return 'recent';
    if (settings.enabled && settings.contentVisibility) return 'isolated';
    return 'active';
  }

  function classifySlowReason(rec) {
    if (rec.imgIncomplete > 0) return 'media_loading';
    if (rec.katexCount >= 5) return 'katex_heavy';
    if (rec.codeLines >= 40 || rec.codeBlocks >= 2) return 'code_heavy';
    if (rec.tableBlocks >= 1) return 'table_heavy';
    if (rec.subtreeNodes >= 300 || rec.domDensityScore >= 20) return 'dom_heavy';
    return 'normal';
  }

  // Profiles EVERY loaded turn + heavy sub-elements AFTER scroll benchmark finishes
  // so it never perturbs scroll FPS / TBT numbers
  function profileLoadedElements() {
    const turns = getTurnContainers();
    const vpW = window.innerWidth || 0;
    const vpH = window.innerHeight || 0;
    const activeEl = document.activeElement;
    let selAnchor = null;
    try {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.anchorNode) selAnchor = sel.anchorNode;
    } catch (_) {}

    const records = [];
    let elemCounter = 0;
    let totalElemTimeMs = 0;

    function measureSingleElement(el, meta) {
      elemCounter++;
      const t0 = performance.now();
      el.classList.add('gul-bench-probe');
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const computedCv = cs.contentVisibility || 'visible';
      const computedContain = cs.contain || 'none';
      void el.offsetHeight;
      el.classList.remove('gul-bench-probe');
      const elemTimeMs = roundNum(performance.now() - t0, 3);
      totalElemTimeMs += elemTimeMs;

      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      const inViewport = rect.bottom > 0 && rect.top < vpH && rect.right > 0 && rect.left < vpW;
      const aspectRatio = h > 0 ? roundNum(w / h, 2) : 0;

      const subtreeNodes = el.getElementsByTagName('*').length;
      const maxDepth = computeSubtreeDepth(el, 600);
      const rawText = (el.textContent || '');
      const textChars = rawText.length;
      const domDensityScore = textChars > 0 ? roundNum((subtreeNodes / textChars) * 100, 2) : subtreeNodes;

      const katexCount = el.querySelectorAll('.katex, .katex-display').length;
      const codeEls = el.querySelectorAll('pre, code-block');
      const codeBlocks = codeEls.length;
      let codeLines = 0;
      for (let c = 0; c < codeEls.length; c++) {
        const ct = codeEls[c].textContent || '';
        codeLines += ct ? ct.split('\n').length : 0;
      }
      const tableBlocks = el.querySelectorAll('.table-block, table').length;
      const svgCount = el.querySelectorAll('svg').length;

      const imgs = el.querySelectorAll('img');
      let imgComplete = 0;
      let imgIncomplete = 0;
      let imgBrokenZeroW = 0;
      let imgLazyCount = 0;
      for (let k = 0; k < imgs.length; k++) {
        const im = imgs[k];
        if (im.complete) {
          imgComplete++;
          if (im.hasAttribute('src') && im.naturalWidth === 0) imgBrokenZeroW++;
        } else {
          imgIncomplete++;
        }
        if (im.loading === 'lazy') imgLazyCount++;
      }

      const medias = el.querySelectorAll('video, audio');
      let mediaReadyState = '';
      if (medias.length > 0) {
        mediaReadyState = `${medias[0].readyState}/${medias[0].paused ? 'paused' : 'playing'}`;
      }

      const hasFocus = Boolean(activeEl && activeEl !== document.body && el.contains(activeEl));
      const hasSelection = Boolean(selAnchor && el.contains(selAnchor));

      const rec = {
        elementIndex: elemCounter,
        turnIndex: meta.turnIndex,
        elementType: meta.elementType,
        roleOrTag: meta.roleOrTag,
        status: meta.status,
        protectReason: meta.protectReason || '',
        isConnected: Boolean(el.isConnected),
        inViewport,
        rectTop: Math.round(rect.top),
        rectLeft: Math.round(rect.left),
        width: w,
        height: h,
        aspectRatio,
        computedCv,
        computedContain,
        subtreeNodes,
        maxDepth,
        textChars,
        domDensityScore,
        katexCount,
        codeBlocks,
        codeLines,
        tableBlocks,
        svgCount,
        imgTotal: imgs.length,
        imgComplete,
        imgIncomplete,
        imgBrokenZeroW,
        imgLazyCount,
        mediaCount: medias.length,
        mediaReadyState,
        hasFocus,
        hasSelection,
        elemTimeMs,
        shareOfTotalElemMsPct: 0,
        isTopSlowElement: false,
        slowReason: 'normal'
      };
      rec.slowReason = classifySlowReason(rec);
      records.push(rec);
    }

    // 1. Profile every conversation turn + key sub-blocks inside each turn
    const MAX_SUB_ELEMENTS = 220;
    let subCount = 0;

    for (let i = 0; i < turns.length; i++) {
      const turn = turns[i];
      const turnStatus = getTurnStatus(turn);
      const protectReason = turn.getAttribute('data-gul-protect') || '';

      measureSingleElement(turn, {
        turnIndex: i + 1,
        elementType: 'turn',
        roleOrTag: turn.tagName.toLowerCase(),
        status: turnStatus,
        protectReason
      });

      if (subCount < MAX_SUB_ELEMENTS) {
        const subBlocks = turn.querySelectorAll(
          'user-query, model-response, code-block, pre, .table-block, .katex-display, canvas, video, audio, iframe, immersive-entry-chip, artifact-card'
        );
        for (let s = 0; s < subBlocks.length && subCount < MAX_SUB_ELEMENTS; s++) {
          const sub = subBlocks[s];
          // Avoid double-counting <pre> directly inside <code-block>
          if (sub.tagName === 'PRE' && sub.closest('code-block')) continue;
          subCount++;
          const tag = sub.tagName.toLowerCase();
          let eType = 'sub_block';
          if (tag === 'user-query') eType = 'user_query';
          else if (tag === 'model-response') eType = 'model_response';
          else if (tag === 'code-block' || tag === 'pre') eType = 'code_block';
          else if (sub.classList.contains('table-block')) eType = 'table_block';
          else if (sub.classList.contains('katex-display')) eType = 'katex_display';
          else eType = 'media_or_widget';

          measureSingleElement(sub, {
            turnIndex: i + 1,
            elementType: eType,
            roleOrTag: tag,
            status: turnStatus,
            protectReason
          });
        }
      }
    }

    // Also profile key shell components (main, prompt editor)
    const shellTargets = [
      { el: document.querySelector('main'), type: 'shell_main' },
      { el: document.querySelector('rich-textarea .ql-editor') || document.querySelector('[contenteditable="true"]'), type: 'shell_editor' }
    ];
    for (let s = 0; s < shellTargets.length; s++) {
      const el = shellTargets[s].el;
      if (el) {
        measureSingleElement(el, {
          turnIndex: 0,
          elementType: shellTargets[s].type,
          roleOrTag: el.tagName.toLowerCase(),
          status: 'active',
          protectReason: ''
        });
      }
    }

    // Compute share of total time & mark top 5 slowest elements
    const safeTotal = totalElemTimeMs > 0 ? totalElemTimeMs : 1;
    const sortedByTime = records.slice().sort((a, b) => b.elemTimeMs - a.elemTimeMs);
    const topSlowSet = new Set(sortedByTime.slice(0, 5).map((r) => r.elementIndex));

    for (let i = 0; i < records.length; i++) {
      records[i].shareOfTotalElemMsPct = roundNum((records[i].elemTimeMs / safeTotal) * 100, 2);
      records[i].isTopSlowElement = topSlowSet.has(records[i].elementIndex);
    }

    const totalLoadedImgs = records.filter((r) => r.elementType === 'turn').reduce((acc, r) => acc + r.imgComplete, 0);
    const totalPendingImgs = records.filter((r) => r.elementType === 'turn').reduce((acc, r) => acc + r.imgIncomplete, 0);
    const slowest = sortedByTime[0] || null;

    return {
      elements: records,
      summary: {
        profiledElementCount: records.length,
        totalElemTimeMs: roundNum(totalElemTimeMs, 2),
        avgElemTimeMs: records.length ? roundNum(totalElemTimeMs / records.length, 3) : 0,
        maxElemTimeMs: slowest ? slowest.elemTimeMs : 0,
        slowestElementLabel: slowest
          ? `${slowest.elementType}#${slowest.turnIndex || 'shell'} (${slowest.slowReason})`
          : 'none',
        loadedImgCount: totalLoadedImgs,
        pendingImgCount: totalPendingImgs
      }
    };
  }

  function readHeapSnapshot() {
    if (performance && performance.memory) {
      return {
        usedMB: roundNum(performance.memory.usedJSHeapSize / (1024 * 1024), 1),
        totalMB: roundNum(performance.memory.totalJSHeapSize / (1024 * 1024), 1),
        limitMB: roundNum(performance.memory.jsHeapSizeLimit / (1024 * 1024), 1)
      };
    }
    return { usedMB: null, totalMB: null, limitMB: null };
  }

  function runSingleBenchmarkPass(passIndex, totalPasses, mode, isUk) {
    return new Promise((resolve) => {
      const passTag = totalPasses > 1 ? ` [${passIndex}/${totalPasses}]` : '';
      showBenchHud(
        isUk
          ? `Бенчмарк (${mode})${passTag}: підготовка…`
          : `Benchmark (${mode})${passTag}: preparing…`
      );

      const wasStreaming = isActivelyStreaming();
      const heapBefore = readHeapSnapshot();
      const preStats = collectStats();

      let longTaskCount = 0;
      let totalBlockingMs = 0;
      let maxLongTaskMs = 0;
      let perfObs = null;

      if (typeof PerformanceObserver === 'function') {
        try {
          const supported = PerformanceObserver.supportedEntryTypes || [];
          const entryType = supported.includes('long-animation-frame')
            ? 'long-animation-frame'
            : supported.includes('longtask')
              ? 'longtask'
              : null;
          if (entryType) {
            perfObs = new PerformanceObserver((list) => {
              const items = list.getEntries();
              for (let i = 0; i < items.length; i++) {
                const dur = items[i].duration || 0;
                if (dur > 50) {
                  longTaskCount++;
                  totalBlockingMs += (dur - 50);
                  if (dur > maxLongTaskMs) maxLongTaskMs = dur;
                }
              }
            });
            perfObs.observe({ type: entryType, buffered: false });
          }
        } catch (_) {}
      }

      // Listen for content-visibility: auto unfreeze events during scroll
      let cvUnfreezeCount = 0;
      let lastCvUnfreezeTs = 0;
      const cvUnfreezeFrameTimes = [];
      const onCvStateChange = (e) => {
        if (e && e.skipped === false) {
          cvUnfreezeCount++;
          lastCvUnfreezeTs = performance.now();
        }
      };
      document.addEventListener('contentvisibilityautostatechange', onCvStateChange, true);

      const styleLayout = measureStyleLayoutCost(16);

      const scroller = findScrollContainer();
      const origScrollTop = scroller ? scroller.scrollTop : 0;
      const initialMax = scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0;
      // Stay safely below Gemini's top infinite-scroller sentinel (topFloor) so the sweep
      // covers all loaded turns without triggering server batchexecute history fetches mid-test
      const topFloor = initialMax > 1200 ? Math.min(280, Math.round(initialMax * 0.03)) : 0;

      if (scroller) scroller.scrollTop = topFloor;

      const frameDeltas = [];
      let framesOver16ms = 0;
      let framesOver33ms = 0;
      let droppedFrames = 0;
      let jankFrames = 0;
      let prevTs = 0;
      const durationMs = 3600;
      let startTs = 0;
      let scrollMinReachedPx = Infinity;
      let scrollMaxReachedPx = 0;
      let maxScrollObservedPx = initialMax;

      function startFullChatSweep() {
        // Reset observers/counters right at sweep start so the pre-positioning jump is excluded
        longTaskCount = 0;
        totalBlockingMs = 0;
        maxLongTaskMs = 0;
        cvUnfreezeCount = 0;
        lastCvUnfreezeTs = 0;
        cvUnfreezeFrameTimes.length = 0;
        startTs = performance.now();
        requestAnimationFrame(step);
      }

      function step(ts) {
        const elapsed = ts - startTs;
        if (prevTs > 0) {
          const dt = ts - prevTs;
          frameDeltas.push(dt);
          if (dt > 16.67) framesOver16ms++;
          if (dt > 33.33) framesOver33ms++;
          if (dt > 20) droppedFrames++;
          if (dt > 50) jankFrames++;
          if (lastCvUnfreezeTs > 0 && ts - lastCvUnfreezeTs <= 120) {
            cvUnfreezeFrameTimes.push(dt);
          }
        }
        prevTs = ts;

        const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
        showBenchHud(
          isUk
            ? `Бенчмарк (${mode})${passTag}: повний скрол ${pct}%…`
            : `Benchmark (${mode})${passTag}: full scroll ${pct}%…`
        );

        if (scroller) {
          const curMax = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
          if (curMax > maxScrollObservedPx) maxScrollObservedPx = curMax;
          const sweepSpan = Math.max(0, curMax - topFloor);
          if (sweepSpan > 0) {
            // Full loaded-chat sweep: topFloor -> bottom (curMax) -> topFloor
            const phase = (elapsed / durationMs) * Math.PI * 2;
            const norm = 0.5 - 0.5 * Math.cos(phase);
            const targetTop = Math.round(topFloor + norm * sweepSpan);
            scroller.scrollTop = targetTop;
            const actualTop = scroller.scrollTop;
            if (actualTop < scrollMinReachedPx) scrollMinReachedPx = actualTop;
            if (actualTop > scrollMaxReachedPx) scrollMaxReachedPx = actualTop;
          }
        }

        if (elapsed < durationMs) {
          requestAnimationFrame(step);
          return;
        }

        const finalMaxScroll = scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0;
        const effectiveRangePx = Math.max(0, Math.max(maxScrollObservedPx, finalMaxScroll) - topFloor);
        const minVisited = isFinite(scrollMinReachedPx) ? scrollMinReachedPx : topFloor;
        const scrollCoveragePct = effectiveRangePx > 0
          ? Math.min(100, Math.round(((scrollMaxReachedPx - minVisited) / effectiveRangePx) * 100))
          : 100;

        if (scroller) scroller.scrollTop = origScrollTop;
        document.removeEventListener('contentvisibilityautostatechange', onCvStateChange, true);
        if (perfObs) {
          try { perfObs.disconnect(); } catch (_) {}
        }

        const sorted = frameDeltas.slice().sort((a, b) => a - b);
        const totalFrames = frameDeltas.length;
        const avgFrameMs = totalFrames
          ? frameDeltas.reduce((a, b) => a + b, 0) / totalFrames
          : 16.67;
        const p95FrameMs = percentile(sorted, 0.95) || avgFrameMs;
        const p99FrameMs = percentile(sorted, 0.99) || p95FrameMs;
        const maxFrameMs = sorted.length ? sorted[sorted.length - 1] : avgFrameMs;
        const avgFps = avgFrameMs > 0 ? Math.min(240, 1000 / avgFrameMs) : 0;
        const onePctLowFps = p99FrameMs > 0 ? Math.min(240, 1000 / p99FrameMs) : 0;
        const framesOver16msPct = totalFrames ? roundNum((framesOver16ms / totalFrames) * 100, 1) : 0;
        const framesOver33msPct = totalFrames ? roundNum((framesOver33ms / totalFrames) * 100, 1) : 0;

        const cvUnfreezeAvgFrameMs = cvUnfreezeFrameTimes.length
          ? roundNum(cvUnfreezeFrameTimes.reduce((a, b) => a + b, 0) / cvUnfreezeFrameTimes.length, 2)
          : 0;
        const cvUnfreezeMaxFrameMs = cvUnfreezeFrameTimes.length
          ? roundNum(Math.max.apply(null, cvUnfreezeFrameTimes), 1)
          : 0;

        const postStats = collectStats();
        const codeBlocks = document.querySelectorAll('pre, code-block').length;
        const heapAfter = readHeapSnapshot();
        const heapDeltaMB = (heapBefore.usedMB !== null && heapAfter.usedMB !== null)
          ? roundNum(heapAfter.usedMB - heapBefore.usedMB, 2)
          : null;

        measureSyntheticInputToFrame(6).then((inpProbe) => {
          const userSorted = userInputLatencies.slice().sort((a, b) => a - b);
          const userInputP95Ms = userSorted.length ? roundNum(percentile(userSorted, 0.95), 2) : null;

          resolve({
            passIndex,
            timestamp: new Date().toISOString(),
            mode,
            enabled: Boolean(settings.enabled),
            preset: settings.enabled ? settings.preset : 'off',
            chatPath: location.pathname,
            wasStreaming: wasStreaming || isActivelyStreaming(),
            turns: postStats.totalTurns,
            deltaTurns: postStats.totalTurns - preStats.totalTurns,
            foldedTurns: postStats.foldedTurns,
            isolatedTurns: postStats.isolatedTurns,
            protectedTurns: postStats.protectedTurns,
            domNodes: postStats.domNodes,
            deltaDomNodes: postStats.domNodes - preStats.domNodes,
            katexNodes: postStats.katexNodes,
            codeBlocks,
            heapBeforeMB: heapBefore.usedMB,
            heapAfterMB: heapAfter.usedMB,
            heapDeltaMB,
            usedHeapMB: heapAfter.usedMB,
            totalHeapMB: heapAfter.totalMB,
            heapLimitMB: heapAfter.limitMB,
            styleLayoutAvgMs: styleLayout.avgMs,
            styleLayoutP95Ms: styleLayout.p95Ms,
            inputToFrameAvgMs: inpProbe.avgMs,
            inputToFrameP95Ms: inpProbe.p95Ms,
            userInputP95Ms,
            avgFps: roundNum(avgFps, 1),
            onePctLowFps: roundNum(onePctLowFps, 1),
            avgFrameMs: roundNum(avgFrameMs, 2),
            p95FrameMs: roundNum(p95FrameMs, 2),
            p99FrameMs: roundNum(p99FrameMs, 2),
            maxFrameMs: roundNum(maxFrameMs, 1),
            totalFrames,
            framesOver16msPct,
            framesOver33msPct,
            droppedFrames,
            jankFrames,
            cvUnfreezeCount,
            cvUnfreezeAvgFrameMs,
            cvUnfreezeMaxFrameMs,
            scrollRangePx: Math.round(effectiveRangePx),
            scrollCoveragePct,
            longTaskCount,
            tbtMs: Math.round(totalBlockingMs),
            maxLongTaskMs: Math.round(maxLongTaskMs)
          });
        });
      }

      requestAnimationFrame(() => {
        requestAnimationFrame(startFullChatSweep);
      });
    });
  }

  function cleanMetricForOutput(num, isInt) {
    if (num === null || typeof num === 'undefined') return null;
    if (isInt) return Math.round(num);
    return Number(num.toFixed(2));
  }

  function aggregatePasses(passes, mode, coldStart, netMetrics, elemProfile) {
    const numericKeys = [
      'turns', 'deltaTurns', 'foldedTurns', 'isolatedTurns', 'protectedTurns',
      'domNodes', 'deltaDomNodes', 'katexNodes', 'codeBlocks',
      'heapBeforeMB', 'heapAfterMB', 'heapDeltaMB', 'usedHeapMB', 'totalHeapMB', 'heapLimitMB',
      'styleLayoutAvgMs', 'styleLayoutP95Ms',
      'inputToFrameAvgMs', 'inputToFrameP95Ms', 'userInputP95Ms',
      'avgFps', 'onePctLowFps', 'avgFrameMs', 'p95FrameMs', 'p99FrameMs', 'maxFrameMs',
      'totalFrames', 'framesOver16msPct', 'framesOver33msPct',
      'droppedFrames', 'jankFrames',
      'cvUnfreezeCount', 'cvUnfreezeAvgFrameMs', 'cvUnfreezeMaxFrameMs',
      'scrollRangePx', 'scrollCoveragePct',
      'longTaskCount', 'tbtMs', 'maxLongTaskMs'
    ];

    const intKeys = new Set([
      'turns', 'deltaTurns', 'foldedTurns', 'isolatedTurns', 'protectedTurns',
      'domNodes', 'deltaDomNodes', 'katexNodes', 'codeBlocks',
      'totalFrames', 'droppedFrames', 'jankFrames',
      'cvUnfreezeCount', 'scrollRangePx', 'scrollCoveragePct', 'longTaskCount', 'tbtMs', 'maxLongTaskMs'
    ]);

    const lastPass = passes[passes.length - 1];
    const agg = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      mode,
      passCount: passes.length,
      enabled: lastPass.enabled,
      preset: lastPass.preset,
      chatPath: lastPass.chatPath,
      wasStreaming: passes.some((p) => p.wasStreaming),
      viewportWidth: window.innerWidth || 0,
      viewportHeight: window.innerHeight || 0,
      devicePixelRatio: roundNum(window.devicePixelRatio || 1, 2),
      keepTurnsConfig: Number(settings.keepTurns) || 6,
      cvEnabledConfig: Boolean(settings.enabled && settings.contentVisibility),
      foldEnabledConfig: Boolean(settings.enabled && settings.foldOldTurns),
      protectRichConfig: Boolean(settings.enabled && settings.protectRichTurns),
      // Cold Start metrics embedded in summary
      navType: coldStart.navType,
      isColdSession: coldStart.isColdSession,
      coldTtfbMs: coldStart.ttfbMs,
      coldFpMs: coldStart.fpMs,
      coldFcpMs: coldStart.fcpMs,
      coldLcpMs: coldStart.lcpMs,
      coldDclMs: coldStart.domContentLoadedMs,
      coldLoadMs: coldStart.loadEventMs,
      coldMainReadyMs: coldStart.mainReadyMs,
      coldEditorReadyMs: coldStart.editorReadyMs,
      coldFirstTurnReadyMs: coldStart.firstTurnReadyMs,
      coldFirstDomPassMs: coldStart.firstDomPassMs,
      coldCacheRatioPct: coldStart.coldCacheRatioPct,
      pageUptimeSec: coldStart.pageUptimeSec,
      coldStart,
      // Network summary
      netRequests: netMetrics.totalRequests,
      netTransferKB: netMetrics.transferKB,
      netDecodedKB: netMetrics.decodedKB,
      cacheByteRatioPct: netMetrics.cacheByteRatioPct,
      gstaticFastPct: netMetrics.gstaticFastPct,
      gstaticMedianMs: netMetrics.gstaticMedianMs,
      gstaticTotal: netMetrics.gstaticTotal,
      fontRequests: netMetrics.fontRequests,
      fontBlockedCount: netMetrics.fontBlockedCount,
      telemetryRequests: netMetrics.telemetryRequests,
      telemetryBlockedFastCount: netMetrics.telemetryBlockedFastCount,
      telemetryOpaqueSlowCount: netMetrics.telemetryOpaqueSlowCount,
      // Element profile summary
      profiledElementCount: elemProfile ? elemProfile.summary.profiledElementCount : 0,
      totalElemTimeMs: elemProfile ? elemProfile.summary.totalElemTimeMs : null,
      avgElemTimeMs: elemProfile ? elemProfile.summary.avgElemTimeMs : null,
      maxElemTimeMs: elemProfile ? elemProfile.summary.maxElemTimeMs : null,
      slowestElementLabel: elemProfile ? elemProfile.summary.slowestElementLabel : '',
      loadedImgCount: elemProfile ? elemProfile.summary.loadedImgCount : 0,
      pendingImgCount: elemProfile ? elemProfile.summary.pendingImgCount : 0,
      // Detailed arrays for full CSV / separate CSVs
      rawPasses: passes,
      elements: elemProfile ? elemProfile.elements : [],
      resources: netMetrics.resources || []
    };

    for (let i = 0; i < numericKeys.length; i++) {
      const k = numericKeys[i];
      if (passes.length === 1) {
        agg[k] = passes[0][k];
      } else {
        const med = medianOfNumbers(passes.map((p) => p[k]));
        agg[k] = cleanMetricForOutput(med, intKeys.has(k));
      }
    }

    // Keep FPS to 1 decimal for cleaner display
    if (agg.avgFps !== null) agg.avgFps = roundNum(agg.avgFps, 1);
    if (agg.onePctLowFps !== null) agg.onePctLowFps = roundNum(agg.onePctLowFps, 1);
    if (agg.usedHeapMB !== null) agg.usedHeapMB = roundNum(agg.usedHeapMB, 1);

    return agg;
  }

  async function runBenchmarkSuite(passCount, includeDetails) {
    if (benchRunning) {
      return { error: 'Benchmark already running' };
    }
    benchRunning = true;
    const count = passCount === 3 ? 3 : 1;
    const wantDetails = includeDetails !== false;
    const isUk = settings.language === 'uk';
    const mode = getModeLabel();
    const passes = [];

    try {
      for (let i = 1; i <= count; i++) {
        const res = await runSingleBenchmarkPass(i, count, mode, isUk);
        passes.push(res);
        if (i < count) {
          await new Promise((r) => setTimeout(r, 450));
        }
      }

      // Collect Cold Start, Network Resources, and Per-Element timings STRICTLY AFTER scroll passes
      showBenchHud(
        isUk
          ? `Бенчмарк (${mode}): аналіз елементів і ресурсів…`
          : `Benchmark (${mode}): profiling elements & resources…`
      );
      const coldStart = collectColdStartMetrics();
      const netMetrics = collectNetworkMetrics(wantDetails);
      const elemProfile = wantDetails ? profileLoadedElements() : null;

      return aggregatePasses(passes, mode, coldStart, netMetrics, elemProfile);
    } finally {
      hideBenchHud();
      benchRunning = false;
    }
  }
