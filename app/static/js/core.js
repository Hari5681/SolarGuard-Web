/* Core utilities: theme (light/dark/system), CSRF-aware fetch, sidebar, drawer, tabs, toasts, origin switcher */
window.SG = (function () {
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';

  function getOrigin() {
    return localStorage.getItem('sg_origin') || 'simulated';
  }
  function setOrigin(origin) {
    if (!['device', 'simulated', 'replay'].includes(origin)) return;
    if (origin === getOrigin()) return;
    localStorage.setItem('sg_origin', origin);
    // Retire all source-specific requests and visible data together.
    document.querySelector('main')?.replaceChildren();
    window.location.reload();
  }

  function applyTheme(mode) {
    const chosen = mode || localStorage.getItem('sg_theme') || 'light';
    localStorage.setItem('sg_theme', chosen);
    const resolved = chosen === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : chosen;
    document.documentElement.setAttribute('data-theme', resolved);
    document.querySelectorAll('[data-theme-btn]').forEach((b) => {
      b.classList.toggle('active', b.dataset.themeBtn === chosen);
    });
  }

  function applyMotion(mode) {
    const chosen = mode || localStorage.getItem('sg_motion') || 'full';
    localStorage.setItem('sg_motion', chosen);
    document.documentElement.setAttribute('data-motion', chosen);
  }

  async function api(path, options = {}) {
    const headers = Object.assign({ Accept: 'application/json' }, options.headers || {});
    const method = (options.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      headers['X-CSRF-Token'] = csrf;
      if (options.json !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
    }
    const fetchOpts = {
      method,
      headers,
      signal: options.signal,
      credentials: 'same-origin',
    };
    if (options.json !== undefined) fetchOpts.body = JSON.stringify(options.json);
    else if (options.body !== undefined) fetchOpts.body = options.body;

    const resp = await fetch(path, fetchOpts);
    const ctype = resp.headers.get('Content-Type') || '';
    const data = ctype.includes('application/json') ? await resp.json() : await resp.text();
    const loginDisabled = document.querySelector('meta[name="login-disabled"]')?.content === '1';
    if (resp.status === 401 && !loginDisabled && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    return { ok: resp.ok, status: resp.status, data };
  }

  function toast(message, kind = 'accent') {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(24px)';
      el.style.transition = 'opacity 0.25s, transform 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function openDrawer(title, htmlContent) {
    const drawer = document.getElementById('app-drawer');
    const scrim = document.getElementById('drawer-scrim');
    const titleEl = document.getElementById('drawer-title');
    const bodyEl = document.getElementById('drawer-body');
    if (!drawer || !scrim) return;
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    drawer.classList.add('open');
    scrim.classList.add('open');
  }
  function closeDrawer() {
    document.getElementById('app-drawer')?.classList.remove('open');
    document.getElementById('drawer-scrim')?.classList.remove('open');
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtNum(val, digits = 2, fallback = '—') {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return fallback;
    return Number(val).toFixed(digits);
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      const tz = localStorage.getItem('sg_tz') || undefined;
      return new Intl.DateTimeFormat(undefined, {
        month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
        timeZone: tz,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function initShell() {
    applyTheme();
    applyMotion();
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if ((localStorage.getItem('sg_theme') || 'system') === 'system') applyTheme('system');
    });

    // Origin switcher (Settings buttons + compact topbar provenance pill)
    const curOrigin = getOrigin();
    document.querySelectorAll('[data-origin-btn]').forEach((b) => {
      b.classList.toggle('active', b.dataset.originBtn === curOrigin);
      b.addEventListener('click', () => setOrigin(b.dataset.originBtn));
    });
    const topSel = document.getElementById('topbar-origin-select');
    const topDot = document.getElementById('topbar-origin-dot');
    if (topSel) {
      topSel.value = curOrigin;
      if (topDot) topDot.dataset.origin = curOrigin;
      topSel.addEventListener('change', (e) => setOrigin(e.target.value));
    }

    // Quick theme toggle in topbar
    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    // Sidebar collapse (desktop)
    const sidebar = document.getElementById('sidebar');
    if (sidebar && localStorage.getItem('sg_sidebar_collapsed') === '1') {
      sidebar.classList.add('collapsed');
    }
    document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => {
      sidebar?.classList.toggle('collapsed');
      localStorage.setItem('sg_sidebar_collapsed', sidebar?.classList.contains('collapsed') ? '1' : '0');
    });

    // Mobile sidebar drawer
    const scrim = document.getElementById('sidebar-scrim');
    document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
      sidebar?.classList.add('open');
      scrim?.classList.add('open');
    });
    scrim?.addEventListener('click', () => {
      sidebar?.classList.remove('open');
      scrim.classList.remove('open');
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 820) {
        sidebar?.classList.remove('open');
        scrim?.classList.remove('open');
      }
    });

    // Detail drawer close
    document.getElementById('drawer-close-btn')?.addEventListener('click', closeDrawer);
    document.getElementById('drawer-scrim')?.addEventListener('click', closeDrawer);

    // Tabs
    document.querySelectorAll('[data-tabs]').forEach((group) => {
      group.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.tab;
          group.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
          const scope = group.parentElement;
          scope.querySelectorAll('.tab-panel').forEach((p) => {
            p.classList.toggle('active', p.dataset.tabPanel === target);
          });
        });
      });
    });

    // Register static-only PWA service worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', initShell);
  return { api, toast, openDrawer, closeDrawer, esc, fmtNum, fmtTime, getOrigin, setOrigin, applyTheme, applyMotion };
})();
