/* Authenticated live status feed using fetch-based SSE with graceful polling fallback & offline detection */
window.SGLive = (function () {
  let controller = null;
  let pollTimer = null;
  const listeners = new Set();

  function setConnBadge(state, detail) {
    const badge = document.getElementById('conn-badge');
    if (!badge) return;
    badge.className = 'pill ' + (
      state === 'live' ? 'pill-healthy' :
      state === 'stale' ? 'pill-warning' : 'pill-critical'
    );
    const label = state === 'live' ? 'Live' : state === 'stale' ? 'Stale' : 'Offline';
    badge.innerHTML = `<span class="beacon ${state === 'live' ? 'beacon-pulse' : ''}"></span><span>${label}${detail ? ' · ' + detail : ''}</span>`;
  }

  function emit(status) {
    listeners.forEach((fn) => fn(status));
  }

  async function fetchOnce(origin) {
    const res = await SG.api(`/web-api/status?origin=${encodeURIComponent(origin)}`);
    if (!res.ok) {
      setConnBadge('offline');
      return null;
    }
    setConnBadge('live', origin);
    emit(res.data);
    return res.data;
  }

  function stop() {
    if (controller) {
      controller.abort();
      controller = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function startSSE(origin) {
    stop();
    await fetchOnce(origin);
    controller = new AbortController();
    try {
      const resp = await fetch(`/web-api/events/stream?interval=2&max_events=30&origin=${encodeURIComponent(origin)}`, {
        signal: controller.signal,
        credentials: 'same-origin',
      });
      if (!resp.ok || !resp.body) throw new Error('SSE unavailable');
      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        for (const chunk of parts) {
          const dataLine = chunk.split('\n').find((l) => l.startsWith('data: '));
          if (dataLine) {
            try {
              const payload = JSON.parse(dataLine.slice(6));
              if (payload.offline) {
                setConnBadge('offline');
              } else {
                setConnBadge('live', origin);
                emit(payload);
              }
            } catch { /* ignore malformed chunk */ }
          }
        }
      }
      // Reconnect loop cleanly after bounded SSE window completes
      if (!controller.signal.aborted) {
        pollTimer = setTimeout(() => startSSE(SG.getOrigin()), 2500);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setConnBadge('offline');
      pollTimer = setInterval(() => fetchOnce(SG.getOrigin()), 4000);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  window.addEventListener('sg:origin-change', (e) => {
    startSSE(e.detail.origin);
  });
  window.addEventListener('beforeunload', () => {
    stop();
  });

  return { startSSE, fetchOnce, subscribe, stop, setConnBadge };
})();
