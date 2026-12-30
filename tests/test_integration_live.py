"""End-to-end integration test launching a real isolated SolarGuard-Backend subprocess."""
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from urllib.request import Request, urlopen

from app import create_app
from app.auth import clear_all_sessions

BACKEND_DIR = Path(os.getenv('SOLARGUARD_BACKEND_DIR') or (Path(__file__).resolve().parents[2] / 'SolarGuard-Backend'))


@unittest.skipUnless((BACKEND_DIR / 'backend' / 'server.py').is_file(), 'Local SolarGuard-Backend workspace not found')
class LiveBackendIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            cls.port = s.getsockname()[1]
        cls.op_tok = 'integration-op-secret-long'
        cls.sim_tok = 'integration-sim-secret-long'
        env = dict(
            os.environ,
            SOLARGUARD_BIND='127.0.0.1',
            SOLARGUARD_PORT=str(cls.port),
            SOLARGUARD_DB=str(Path(cls.temp.name) / 'it.sqlite3'),
            SOLARGUARD_TOKEN=cls.op_tok,
            SOLARGUARD_DEVICE_TOKEN=cls.sim_tok,
            SOLARGUARD_EVIDENCE_DIR=str(Path(cls.temp.name) / 'ev'),
        )
        cls.proc = subprocess.Popen(
            [sys.executable, '-m', 'backend.server'],
            cwd=str(BACKEND_DIR),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        base = f'http://127.0.0.1:{cls.port}'
        for _ in range(50):
            try:
                with urlopen(f'{base}/api/v1/health', timeout=1) as r:
                    if r.status == 200:
                        break
            except OSError:
                time.sleep(0.1)
        # Bootstrap named admin & viewer accounts via backend API
        for uname, pw, role in (('admin_it', 'AdminPass!2026', 'admin'), ('viewer_it', 'ViewerPass!2026', 'viewer')):
            req = Request(
                f'{base}/api/v1/users',
                data=json.dumps({'username': uname, 'password': pw, 'role': role}).encode(),
                headers={'Authorization': f'Bearer {cls.op_tok}', 'Content-Type': 'application/json'},
            )
            with urlopen(req, timeout=4) as resp:
                assert resp.status == 201
        cls.base_url = base

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        try:
            cls.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            cls.proc.kill()
            cls.proc.wait(timeout=5)
        time.sleep(0.25)
        try:
            cls.temp.cleanup()
        except PermissionError:
            pass

    def setUp(self):
        clear_all_sessions()
        self.app = create_app({'TESTING': True, 'BACKEND_URL': self.base_url, 'DISABLE_LOGIN': False})
        self.client = self.app.test_client()

    def _login(self, username, password):
        r = self.client.post('/login', data={'username': username, 'password': password}, follow_redirects=False)
        self.assertEqual(r.status_code, 302)
        html = self.client.get('/').data.decode('utf-8')
        m = re.search(r'<meta name="csrf-token" content="([^"]+)"', html)
        self.assertIsNotNone(m)
        return m.group(1)

    def test_full_admin_workflow_simulation_reports_and_command_block(self):
        csrf = self._login('admin_it', 'AdminPass!2026')
        hdr = {'X-CSRF-Token': csrf}

        # Consolidated settings & legacy /admin redirect
        self.assertEqual(self.client.get('/settings').status_code, 200)
        self.assertEqual(self.client.get('/admin').status_code, 302)

        # v0.4 AI pipeline & statistical predictive endpoints
        pipe = self.client.get('/web-api/ai/pipeline-status')
        self.assertEqual(pipe.status_code, 200)
        self.assertIn('mobilenet_v3_small', pipe.get_json())

        pred = self.client.get('/web-api/analytics/predictive?origin=simulated')
        self.assertEqual(pred.status_code, 200)
        self.assertIn('SG-P01', pred.get_json()['panels'])

        # Create & run simulated gradual_dust with live ingestion
        sim = self.client.post('/web-api/simulation/runs', headers=hdr, json={
            'scenario': 'gradual_dust', 'policy': 'evidence_gated', 'seed': 11, 'ingest_events': True, 'auto_run': True,
        })
        self.assertEqual(sim.status_code, 201)
        self.assertEqual(sim.get_json()['state'], 'completed')

        # Status strictly separates simulated vs device
        dev_st = self.client.get('/web-api/status?origin=device').get_json()
        sim_st = self.client.get('/web-api/status?origin=simulated').get_json()
        self.assertFalse(any(dev_st['panels'].values()))
        self.assertTrue(all(sim_st['panels'].values()))

        # Maintenance report
        mt = self.client.post('/web-api/maintenance', headers=hdr, json={
            'panel_id': 'SG-P02', 'description': 'Scheduled visual inspection',
        })
        self.assertEqual(mt.status_code, 201)

        # CSV & PDF downloads
        csv_r = self.client.get('/web-api/export.csv?origin=simulated')
        self.assertEqual(csv_r.status_code, 200)
        self.assertIn(b'SG-P02', csv_r.data)

        pdf_r = self.client.get('/web-api/reports/summary.pdf?origin=simulated')
        self.assertEqual(pdf_r.status_code, 200)
        self.assertTrue(pdf_r.data.startswith(b'%PDF-1.4'))

        # Physical actuation command remains HARD-DISABLED (403)
        cmd = self.client.post('/web-api/command', headers=hdr, json={'action': 'move'})
        self.assertEqual(cmd.status_code, 403)
        self.assertEqual(cmd.get_json()['reason'], 'HARDWARE_ACTUATION_DISABLED')

        # Logout revokes session
        self.client.post('/logout')
        self.assertEqual(self.client.get('/web-api/status').status_code, 401)

    def test_viewer_role_restrictions(self):
        csrf = self._login('viewer_it', 'ViewerPass!2026')
        hdr = {'X-CSRF-Token': csrf}
        self.assertEqual(self.client.get('/web-api/audit/security').status_code, 403)
        self.assertEqual(self.client.post('/web-api/maintenance', headers=hdr, json={'panel_id': 'SG-P01', 'description': 'nope'}).status_code, 403)
        self.assertEqual(self.client.post('/web-api/simulation/runs', headers=hdr, json={'scenario': 'healthy'}).status_code, 403)


if __name__ == '__main__':
    unittest.main()
