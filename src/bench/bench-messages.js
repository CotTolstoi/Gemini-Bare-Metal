      if (msg.type === 'GUL_RUN_BENCHMARK') {
        const passCount = msg.passes === 3 ? 3 : 1;
        const includeDetails = msg.includeDetails !== false;
        runBenchmarkSuite(passCount, includeDetails).then((res) => {
          sendResponse(res);
        });
        return true;
      }
      if (msg.type === 'GUL_GET_COLD_START') {
        sendResponse({
          mode: getModeLabel(),
          coldStart: collectColdStartMetrics()
        });
        return true;
      }
