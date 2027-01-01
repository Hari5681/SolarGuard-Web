"""Unit tests for SolarGuard Web (Flask shell, auth guard, CSRF, RBAC, headers, PWA)."""
import unittest
from app import create_app
from app.auth import clear_all_sessions, create_server_session


class SolarGuardWebUnitTests(unittest.TestCase):
    def setUp(self):
        clear_all_sessions()
        self.app = create_app({'TESTING': True, 'BACKEND_URL': 'http://127.0.0.1:1'})
        self.client = self.app.test_client()

    def test_direct_dashboard_without_login_and_auth_opt_in(self):
        # Default local mode opens Overview directly without redirecting to /login
        r_direct = self.client.get('/')
        self.assertEqual(r_direct.status_code, 200)
        self.assertEqual(self.client.get('/login').status_code, 302)

        # Opt-in login mode (DISABLE_LOGIN=False) still protects routes
        locked = create_app({'TESTING': True, 'BACKEND_URL': 'http://127.0.0.1:1', 'DISABLE_LOGIN': False}).test_client()
        resp = locked.get('/')
        self.assertEqual(resp.status_code, 302)
        self.assertIn('/login', resp.headers['Location'])

        api = locked.get('/web-api/status')
        self.assertEqual(api.status_code, 401)

    def test_site_views_start_without_an_assumed_location(self):
        for route, marker in [('/', 'ov-robot-sprite'), ('/robot-cleaning', 'topo-robot')]:
            with self.subTest(route=route):
                html = self.client.get(route).get_data(as_text=True)
                self.assertIn(f'id="{marker}" visibility="hidden"', html)
                self.assertEqual(html.count('id="rover"'), 1)
                self.assertIn('class="rover-key"', html)
                self.assertNotIn('test-cmd-block-btn', html)

    def test_security_headers_and_login_page(self):
        resp = self.client.get('/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.headers['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(resp.headers['X-Frame-Options'], 'DENY')
        self.assertIn("script-src 'self'", resp.headers['Content-Security-Policy'])
        self.assertEqual(resp.headers['Cache-Control'], 'no-store')

    def test_csrf_required_and_raw_token_not_leaked_in_html(self):
        locked_app = create_app({'TESTING': True, 'BACKEND_URL': 'http://127.0.0.1:1', 'DISABLE_LOGIN': False})
        locked_client = locked_app.test_client()
        with locked_client.session_transaction() as sess:
            sess.clear()
        with locked_app.test_request_context():
            from flask import session
            create_server_session('secret-backend-bearer-12345', 'USR-1', 'viewer1', 'viewer', '2099-01-01T00:00:00Z')
            sid = session['sid']
        with locked_client.session_transaction() as sess:
            sess['sid'] = sid

        for route in ('/', '/panels', '/ai-faults', '/robot-cleaning', '/analytics', '/simulation', '/settings'):
            r = locked_client.get(route)
            self.assertEqual(r.status_code, 200, route)
            self.assertNotIn(b'secret-backend-bearer-12345', r.data)
            self.assertEqual(r.data.count(b'class="nav-item'), 7, f'Expected 7 nav items on {route}')

        for old_route in ('/array', '/ai-inspection', '/faults', '/robot-dock', '/work-orders', '/admin'):
            r_old = locked_client.get(old_route)
            self.assertEqual(r_old.status_code, 302, old_route)

        post = locked_client.post('/web-api/maintenance', json={'panel_id': 'SG-P01', 'description': 'test'})
        self.assertEqual(post.status_code, 403)
        self.assertIn(b'CSRF', post.data)

    def test_pwa_manifest_and_safe_sw(self):
        m = self.client.get('/manifest.webmanifest')
        self.assertEqual(m.status_code, 200)
        m.close()
        sw = self.client.get('/sw.js')
        sw_data = sw.data
        self.assertEqual(sw.status_code, 200)
        sw.close()
        self.assertIn(b'/static/', sw_data)
        self.assertNotIn(b'web-api', sw_data.split(b'STATIC_ASSETS')[1].split(b']')[0])

    def test_robot_page_exposes_phase02_sensor_fields_and_disabled_controls(self):
        html = self.client.get('/robot-cleaning').get_data(as_text=True)
        for field_id in (
            'rb-origin-pill', 'rb-conn-pill', 'rb-conn-text', 'rb-last-update',
            'rb-distance', 'rb-roll', 'rb-pitch',
            'rb-obstacle-warn', 'rb-tilt-warn', 'rb-sensor-faults', 'rb-quality-pill',
            'ctrl-move-disabled', 'ctrl-clean-disabled', 'ctrl-charge-disabled',
        ):
            self.assertIn(f'id="{field_id}"', html)
        self.assertIn('id="ctrl-move-disabled" disabled', html)
        self.assertIn('id="ctrl-clean-disabled" disabled', html)
        self.assertIn('id="ctrl-charge-disabled" disabled', html)
        ov_html = self.client.get('/').get_data(as_text=True)
        self.assertIn('id="ov-r-conn"', ov_html)
        self.assertIn('id="ov-r-sensors"', ov_html)


if __name__ == '__main__':
    unittest.main()
