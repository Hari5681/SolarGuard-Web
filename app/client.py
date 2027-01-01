"""Thin pooled HTTP client wrapping the authoritative SolarGuard-Backend REST API."""
import atexit
import ssl

import certifi
import httpx


class BackendUnavailableError(RuntimeError):
    """Raised when SolarGuard-Backend cannot be reached."""


class BackendClient:
    def __init__(self, base_url, timeout=10.0):
        self.base_url = base_url.rstrip('/')
        self.timeout = timeout
        url = httpx.URL(self.base_url)
        # Keep loopback HTTP independent of system proxy and CA discovery.
        self.trust_env = not (url.scheme == 'http' and url.host in ('localhost', '127.0.0.1', '::1'))
        self.verify = True if self.trust_env else ssl.create_default_context(cafile=certifi.where())
        # Reuse persistent TCP keep-alive connections across Flask proxy requests.
        self._limits = httpx.Limits(max_connections=20, max_keepalive_connections=10, keepalive_expiry=30.0)
        self._pool = httpx.Client(
            verify=self.verify,
            trust_env=self.trust_env,
            timeout=self.timeout,
            limits=self._limits,
        )
        atexit.register(self.close)

    def close(self):
        try:
            self._pool.close()
        except Exception:
            pass

    def _headers(self, token=None, extra=None):
        headers = {'Accept': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'
        if extra:
            headers.update(extra)
        return headers

    def request(self, method, path, token=None, params=None, json_body=None, timeout=None):
        url = f'{self.base_url}{path}'
        try:
            return self._pool.request(
                method,
                url,
                headers=self._headers(token),
                params=params,
                json=json_body,
                timeout=timeout or self.timeout,
            )
        except httpx.RequestError as exc:
            raise BackendUnavailableError(f'Backend unreachable: {type(exc).__name__}') from exc

    def stream_sse(self, path, token, params=None):
        """Yield raw SSE chunks from the backend's authenticated continuous stream."""
        url = f'{self.base_url}{path}'
        stream_timeout = httpx.Timeout(connect=5.0, read=25.0, write=5.0, pool=5.0)
        with httpx.Client(verify=self.verify, trust_env=self.trust_env, timeout=stream_timeout) as client:
            with client.stream(
                'GET',
                url,
                headers=self._headers(token, {'Accept': 'text/event-stream'}),
                params=params,
            ) as resp:
                yield resp.status_code, None
                if resp.status_code != 200:
                    return
                for chunk in resp.iter_bytes():
                    if chunk:
                        yield 200, chunk
