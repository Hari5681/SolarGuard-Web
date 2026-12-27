"""Launch a loopback-only dashboard with a disposable SolarGuard simulation database."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time

import httpx

from app import create_app


def main():
    backend = Path(__file__).resolve().parent.parent / 'SolarGuard-Backend'
    with tempfile.TemporaryDirectory(prefix='solar-preview-') as temp:
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        token = secrets.token_urlsafe(32)
        url = f'http://127.0.0.1:{port}'
        env = dict(os.environ, SOLARGUARD_BIND='127.0.0.1', SOLARGUARD_PORT=str(port),
                   SOLARGUARD_DB=str(Path(temp) / 'preview.sqlite3'),
                   SOLARGUARD_EVIDENCE_DIR=str(Path(temp) / 'images'),
                   SOLARGUARD_TOKEN=token, SOLARGUARD_DEVICE_TOKEN=secrets.token_urlsafe(32))
        proc = subprocess.Popen([sys.executable, '-m', 'backend.server'], cwd=backend, env=env)
        try:
            with httpx.Client(base_url=url, trust_env=False, timeout=30) as client:
                for _ in range(30):
                    try:
                        client.get('/api/v1/health').raise_for_status()
                        break
                    except httpx.ConnectError:
                        time.sleep(.2)
                client.post('/api/v1/simulation/runs', headers={'Authorization': f'Bearer {token}'},
                            json={'scenario': 'gradual_dust', 'policy': 'evidence_gated',
                                  'seed': 11, 'ingest_events': True, 'auto_run': True}).raise_for_status()
            app = create_app({'BACKEND_URL': url, 'BACKEND_TOKEN': token, 'DISABLE_LOGIN': True})
            app.run(host='127.0.0.1', port=5001, threaded=True, debug=False)
        finally:
            proc.terminate()
            proc.wait(timeout=10)


if __name__ == '__main__':
    main()
