  // Lightweight cold-start milestone tracker (runs once on boot, zero scroll overhead)
  const coldStartState = {
    scriptStartMs: Number(performance.now().toFixed(2)),
    isColdSession: true,
    navType: 'unknown',
    ttfbMs: null,
    fpMs: null,
    fcpMs: null,
    lcpMs: null,
    domInteractiveMs: null,
    domContentLoadedMs: null,
    loadEventMs: null,
    navDurationMs: null,
    mainReadyMs: null,
    editorReadyMs: null,
    firstTurnReadyMs: null,
    firstDomPassMs: null,
    capturedAt: new Date().toISOString()
  };

  try {
    if (sessionStorage.getItem('gul_bench_session_seen_v1') === '1') {
      coldStartState.isColdSession = false;
    } else {
      sessionStorage.setItem('gul_bench_session_seen_v1', '1');
      coldStartState.isColdSession = true;
    }
  } catch (_) {}

  // Buffered Paint & LCP observers (passive, zero layout cost)
  if (typeof PerformanceObserver === 'function') {
    try {
      const supportedTypes = PerformanceObserver.supportedEntryTypes || [];
      if (supportedTypes.includes('paint')) {
        const paintObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (e.name === 'first-paint' && coldStartState.fpMs === null) {
              coldStartState.fpMs = Number(e.startTime.toFixed(1));
            } else if (e.name === 'first-contentful-paint' && coldStartState.fcpMs === null) {
              coldStartState.fcpMs = Number(e.startTime.toFixed(1));
            }
          }
        });
        paintObs.observe({ type: 'paint', buffered: true });
      }
      if (supportedTypes.includes('largest-contentful-paint')) {
        const lcpObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length > 0) {
            const last = entries[entries.length - 1];
            coldStartState.lcpMs = Number(last.startTime.toFixed(1));
          }
        });
        lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
      }
    } catch (_) {}
  }

  // Track first appearance of <main>, prompt editor, and first conversation turn
  function sampleUiMilestones() {
    const now = Number(performance.now().toFixed(1));
    if (coldStartState.mainReadyMs === null && document.querySelector('main')) {
      coldStartState.mainReadyMs = now;
    }
    if (
      coldStartState.editorReadyMs === null &&
      (document.querySelector('rich-textarea .ql-editor') || document.querySelector('[contenteditable="true"]'))
    ) {
      coldStartState.editorReadyMs = now;
    }
    if (
      coldStartState.firstTurnReadyMs === null &&
      document.querySelector('.conversation-container, conversation-container, [data-test-id="conversation-turn"]')
    ) {
      coldStartState.firstTurnReadyMs = now;
    }
    return (
      coldStartState.mainReadyMs !== null &&
      coldStartState.editorReadyMs !== null &&
      coldStartState.firstTurnReadyMs !== null
    );
  }

  (function watchBootMilestones() {
    let checks = 0;
    const timer = setInterval(() => {
      checks++;
      if (sampleUiMilestones() || checks >= 80) {
        clearInterval(timer);
      }
    }, 100);
  })();

  // Passive real-user Input-to-Next-Frame (INP-oriented) ring buffer
  const userInputLatencies = [];
  function recordInputLatency(ev) {
    const t0 = typeof ev.timeStamp === 'number' && ev.timeStamp > 0 ? ev.timeStamp : performance.now();
    requestAnimationFrame((rafTs) => {
      const dt = Math.max(0, rafTs - t0);
      if (dt < 5000) {
        userInputLatencies.push(Number(dt.toFixed(2)));
        if (userInputLatencies.length > 40) userInputLatencies.shift();
      }
    });
  }
  window.addEventListener('pointerdown', recordInputLatency, { passive: true, capture: true });
  window.addEventListener('keydown', recordInputLatency, { passive: true, capture: true });
