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

        # Consolidated settings & legacy redirects
        self.assertEqual(self.client.get('/settings').status_code, 200)
        self.assertEqual(self.client.get('/admin').status_code, 302)
        self.assertEqual(self.client.get('/simulation').status_code, 302)
        self.assertEqual(self.client.get('/robot-cleaning').status_code, 302)

        # v0.8 AI diagnostics, thresholds, and cleaning comparison endpoints
        diag = self.client.get('/web-api/ai/diagnostics?origin=device')
        self.assertEqual(diag.status_code, 200)
        self.assertIn('thresholds', diag.get_json())

        thr_get = self.client.get('/web-api/analytics/thresholds')
        self.assertEqual(thr_get.status_code, 200)
        self.assertEqual(thr_get.get_json()['low_perf_ratio'], 0.80)
        thr_bad = self.client.post('/web-api/analytics/thresholds', headers=hdr, json={'low_perf_ratio': 0.92, 'recovery_perf_ratio': 0.80})
        self.assertEqual(thr_bad.status_code, 422)
        thr_ok = self.client.post('/web-api/analytics/thresholds', headers=hdr, json={'low_perf_ratio': 0.78, 'robot_energy_wh': 2.8})
        self.assertEqual(thr_ok.status_code, 200)
        self.assertEqual(thr_ok.get_json()['low_perf_ratio'], 0.78)

        cc_dev = self.client.get('/web-api/analytics/cleaning-comparison?origin=device')
        self.assertEqual(cc_dev.status_code, 200)
        self.assertEqual(cc_dev.get_json()['comparisons'], [])

        # v0.8 AI pipeline, CPU timing probe & statistical predictive endpoints
        pipe = self.client.get('/web-api/ai/pipeline-status')
        self.assertEqual(pipe.status_code, 200)
        self.assertIn('mobilenet_v3_small', pipe.get_json())

        bench_cpu = self.client.get('/web-api/ai/benchmark-cpu')
        self.assertEqual(bench_cpu.status_code, 200)
        self.assertIn('ok', bench_cpu.get_json())

        # v0.8 Interactive Physics Simulation Lab (isolated to simulated origin)
        lab_step = self.client.post('/web-api/simulation/interactive/step', headers=hdr, json={
            'sunlight': 0.9, 'ambient_temp_c': 32, 'dust_pct': 35, 'shading_pct': 0,
            'target_panel': 'SG-P02', 'sensor_fault_panel': 'SG-P03',
            'robot_battery_soc': 72, 'obstacle': True, 'speed': 2,
        })
        self.assertEqual(lab_step.status_code, 200)
        lab_data = lab_step.get_json()
        self.assertEqual(lab_data['data_origin'], 'simulated')
        self.assertIsNone(lab_data['panels']['SG-P03']['power_w'])
        self.assertFalse(lab_data['physical_actuation_enabled'])
        self.assertFalse(any(self.client.get('/web-api/status?origin=device').get_json()['panels'].values()))
        lab_rst = self.client.post('/web-api/simulation/interactive/reset', headers=hdr, json={})
        self.assertEqual(lab_rst.status_code, 200)
        self.assertTrue(lab_rst.get_json()['reset'])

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

    def test_sg_robot_device_telemetry_and_fault_isolation(self):
        csrf = self._login('admin_it', 'AdminPass!2026')
        hdr = {'X-CSRF-Token': csrf}
        # Enroll real SG-ROBOT credential via web proxy
        enr = self.client.post('/web-api/devices/enroll', headers=hdr, json={
            'node_id': 'SG-ROBOT', 'data_origin': 'device', 'device_class': 'esp32',
        })
        self.assertEqual(enr.status_code, 201)
        robot_tok = enr.get_json()['token']

        # Ingest synthetic test frame labeled as device ONLY inside isolated ephemeral test DB
        def post_ingest(payload):
            req = Request(
                f'{self.base_url}/api/v1/ingest',
                data=json.dumps(payload).encode(),
                headers={'Authorization': f'Bearer {robot_tok}', 'Content-Type': 'application/json'},
            )
            with urlopen(req, timeout=4) as resp:
                return resp.status, json.loads(resp.read())

        st, _ = post_ingest({
            'schema_version': '0.1', 'message_type': 'robot.status', 'node_id': 'SG-ROBOT',
            'boot_id': 'web-it-boot', 'seq': 0, 'source_time_utc': None,
            'time_quality': 'unsynced', 'source_uptime_ms': 1200, 'quality': 'valid',
            'reason_codes': ['OBSTACLE_DETECTED', 'MOTORS_DISABLED'], 'data_origin': 'device',
            'state': 'obstacle_hold', 'target_panel': None, 'battery_soc': None,
            'position_valid': False, 'obstacle': True, 'obstacle_warning': True,
            'tilt_warning': False, 'stop_active': True, 'sensor_fault': False,
            'mpu6050_ok': True, 'hcsr04_ok': True, 'distance_cm': 14.2,
            'roll_deg': 2.1, 'pitch_deg': -1.4, 'led_green_on': False,
            'buzzer_active': True, 'motor_control_enabled': False,
        })
        self.assertEqual(st, 200)
        dev_view = self.client.get('/web-api/status?origin=device').get_json()
        self.assertEqual(dev_view['robot']['distance_cm'], 14.2)
        self.assertEqual(dev_view['robot']['roll_deg'], 2.1)
        self.assertTrue(dev_view['robot']['obstacle_warning'])
        self.assertEqual(dev_view['connectivity']['robot']['status'], 'online')

        # Disconnected sensor update keeps unavailable values as None (never 0)
        st2, _ = post_ingest({
            'schema_version': '0.1', 'message_type': 'robot.status', 'node_id': 'SG-ROBOT',
            'boot_id': 'web-it-boot', 'seq': 1, 'source_time_utc': None,
            'time_quality': 'unsynced', 'source_uptime_ms': 3200, 'quality': 'invalid',
            'reason_codes': ['MPU6050_DISCONNECTED', 'HCSR04_TIMEOUT', 'MOTORS_DISABLED'],
            'data_origin': 'device', 'state': 'sensor_fault', 'target_panel': None,
            'battery_soc': None, 'position_valid': False, 'obstacle': None,
            'obstacle_warning': None, 'tilt_warning': None, 'stop_active': True,
            'sensor_fault': True, 'mpu6050_ok': False, 'hcsr04_ok': False,
            'distance_cm': None, 'roll_deg': None, 'pitch_deg': None,
            'led_green_on': False, 'buzzer_active': False, 'motor_control_enabled': False,
        })
        self.assertEqual(st2, 200)
        dev_fault = self.client.get('/web-api/status?origin=device').get_json()
        self.assertIsNone(dev_fault['robot']['distance_cm'])
        self.assertIsNone(dev_fault['robot']['roll_deg'])
        self.assertTrue(dev_fault['robot']['sensor_fault'])

        # Simulated view must NOT contain SG-ROBOT device readings
        sim_view = self.client.get('/web-api/status?origin=simulated').get_json()
        self.assertIsNone((sim_view.get('robot') or {}).get('distance_cm'))

    def test_viewer_role_restrictions(self):
        csrf = self._login('viewer_it', 'ViewerPass!2026')
        hdr = {'X-CSRF-Token': csrf}
        self.assertEqual(self.client.get('/web-api/audit/security').status_code, 403)
        self.assertEqual(self.client.post('/web-api/maintenance', headers=hdr, json={'panel_id': 'SG-P01', 'description': 'nope'}).status_code, 403)
        self.assertEqual(self.client.post('/web-api/simulation/runs', headers=hdr, json={'scenario': 'healthy'}).status_code, 403)
        self.assertEqual(self.client.post('/web-api/simulation/interactive/step', headers=hdr, json={'sunlight': 0.8}).status_code, 403)
        self.assertEqual(self.client.post('/web-api/simulation/interactive/reset', headers=hdr, json={}).status_code, 403)
        self.assertEqual(self.client.post('/web-api/analytics/thresholds', headers=hdr, json={'low_perf_ratio': 0.75}).status_code, 403)


if __name__ == '__main__':
    unittest.main()
