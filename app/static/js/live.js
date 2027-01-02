/* Authenticated live status feed using fetch-based SSE with graceful polling fallback & offline detection */
window.SGLive = (function () {
  let lastSnapshot;
  let controller = null;
  let pollTimer = null;
  const listeners = new Set();

  function setConnBadge(state, detail) {
    const tag = document.getElementById('conn-stale-tag');
    if (tag) {
      if (state === 'stale') {
        tag.textContent = '· stale';
        tag.dataset.state = 'stale';
        tag.hidden = false;
      } else if (state === 'offline') {
        tag.textContent = '· offline';
        tag.dataset.state = 'offline';
        tag.hidden = false;
      } else {
        tag.hidden = true;
      }
    }
    const badge = document.getElementById('conn-badge');
    if (!badge) return;
    badge.className = 'pill ' + (
      state === 'live' ? 'pill-healthy' :
      state === 'stale' ? 'pill-warning' : 'pill-critical'
    );
    const label = state === 'live' ? 'Feed' : state === 'stale' ? 'Stale' : 'Offline';
    badge.innerHTML = `<span class="beacon ${state === 'live' ? 'beacon-pulse' : ''}"></span><span>${label}${detail ? ' · ' + detail : ''}</span>`;
  }

  function emit(status) {
    if (status.origin_filter !== SG.getOrigin()) return;
    const readings = [...Object.values(status.panels || {}), status.robot, status.dock].filter(Boolean);
    const ids = new Set(readings.map(r => r.sim_run_id).filter(Boolean));
    const run = status.origin_filter === 'simulated' && ids.size === 1 ? [...ids][0] : null;
    status.activeRun = run;
    const sim = status.simulation || {};
    status.simulation = {
      jobs: (sim.jobs || []).filter(j => run && j.run_id === run && j.data_origin === 'simulated'),
      audit: (sim.audit || []).filter(a => run && a.run_id === run)
    };
    status.atDock = (status.origin_filter !== 'simulated' || Boolean(run)) && status.robot?.state === 'docked' && status.dock?.contact_confirmed === true &&
      status.connectivity?.robot?.status === 'online' && status.connectivity?.dock?.status === 'online';
    const links = Object.values(status.connectivity?.panels || {});
    if (links.length && links.every(link => link.status !== 'online')) setConnBadge('stale', 'last readings');
    const key = JSON.stringify([status.panels, status.robot, status.dock, status.vision, status.simulation, status.faults,
      links.map(link => link.status),status.connectivity?.robot?.status,status.connectivity?.dock?.status]);
    if (key === lastSnapshot) return;
    lastSnapshot = key;
    listeners.forEach((fn) => fn(status));
  }

  async function fetchOnce(origin) {
    const res = await SG.api(`/web-api/status?origin=${encodeURIComponent(origin)}`);
    if (!res.ok) {
      setConnBadge('offline');
      return null;
    }
    setConnBadge('live');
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
    if (!listeners.size) return;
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
            let payload;
            try { payload = JSON.parse(dataLine.slice(6)); }
            catch { continue; }
            if (payload.offline || payload.status >= 400) throw new Error('Stream unavailable');
            setConnBadge('live');
            emit(payload);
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
      await fetchOnce(SG.getOrigin());
      pollTimer = setInterval(() => fetchOnce(SG.getOrigin()), 4000);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  window.addEventListener('storage', event => {
    if (event.key === 'sg_origin') window.location.reload();
  });
  window.addEventListener('beforeunload', () => {
    stop();
  });

  return { startSSE, fetchOnce, subscribe, stop, setConnBadge };
})();
