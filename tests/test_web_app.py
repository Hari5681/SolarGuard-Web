"""Unit tests for SolarGuard Web (Flask shell, auth guard, CSRF, RBAC, headers, PWA)."""
import unittest
from app import create_app
from app.auth import clear_all_sessions, create_server_session


class SolarGuardWebUnitTests(unittest.TestCase):
    def setUp(self):
        clear_all_sessions()
        self.app = create_app({'TESTING': True, 'BACKEND_URL': 'http://127.0.0.1:1'})
        self.client = self.app.test_client()

    def test_unauthenticated_redirects_and_api_returns_401(self):
        resp = self.client.get('/')
        self.assertEqual(resp.status_code, 302)
        self.assertIn('/login', resp.headers['Location'])

        api = self.client.get('/web-api/status')
        self.assertEqual(api.status_code, 401)

    def test_security_headers_and_login_page(self):
        resp = self.client.get('/login')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.headers['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(resp.headers['X-Frame-Options'], 'DENY')
        self.assertIn("script-src 'self'", resp.headers['Content-Security-Policy'])
        self.assertEqual(resp.headers['Cache-Control'], 'no-store')

    def test_csrf_required_and_raw_token_not_leaked_in_html(self):
        with self.client.session_transaction() as sess:
            sess.clear()
        with self.app.test_request_context():
            # Create an opaque server-side session directly
            from flask import session
            rec = create_server_session('secret-backend-bearer-12345', 'USR-1', 'viewer1', 'viewer', '2099-01-01T00:00:00Z')
            sid = session['sid']
        with self.client.session_transaction() as sess:
            sess['sid'] = sid

        # All standard pages render and NEVER leak backend bearer token
        for route in ('/', '/array', '/ai-inspection', '/robot-dock', '/work-orders', '/faults', '/simulation', '/analytics', '/settings'):
            r = self.client.get(route)
            self.assertEqual(r.status_code, 200, route)
            self.assertNotIn(b'secret-backend-bearer-12345', r.data)

        # Viewer is blocked from /admin
        self.assertEqual(self.client.get('/admin').status_code, 403)

        # Missing CSRF token on POST is denied (403)
        post = self.client.post('/web-api/maintenance', json={'panel_id': 'SG-P01', 'description': 'test'})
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


if __name__ == '__main__':
    unittest.main()
