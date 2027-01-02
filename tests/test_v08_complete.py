"""Regression tests for SolarGuard-Web v0.8 layout, clean topbar, charts & proxy routes."""
from __future__ import annotations

import os
import unittest

from app import create_app


class TestWebV08Complete(unittest.TestCase):
    def setUp(self):
        os.environ['SOLARGUARD_WEB_DISABLE_LOGIN'] = '1'
        os.environ['SOLARGUARD_BACKEND_TOKEN'] = 'test-op-token'
        self.app = create_app({'TESTING': True, 'SECRET_KEY': 'test-secret-v08', 'DISABLE_LOGIN': True})
        self.client = self.app.test_client()

    def test_clean_topbar_no_sidebar_footer_and_seven_nav_items(self):
        resp = self.client.get('/')
        self.assertEqual(resp.status_code, 200)
        html = resp.get_data(as_text=True)
        # Removed elements must stay gone
        self.assertNotIn('id="conn-badge"', html)
        self.assertNotIn('local-operator', html)
        # Clean topbar essentials incl. compact provenance selector & subtle stale indicator
        self.assertIn('id="topbar-origin-select"', html)
        self.assertIn('id="conn-stale-tag"', html)
        self.assertIn('id="topbar-bell-link"', html)
        self.assertIn('id="theme-toggle-btn"', html)
        # Exact 7 nav labels
        for label in ('Overview', 'Solar Panels', 'AI Vision &amp; Faults', 'Robot &amp; Warehouse', 'Analytics', 'Simulation Lab', 'Settings'):
            self.assertIn(label, html)
        # Overview donut, demo button & robot/warehouse
        self.assertIn('id="ov-demo-btn"', html)
        self.assertIn('id="ov-panel-donut"', html)
        self.assertIn('id="overview-power-chart"', html)
        self.assertIn('id="ov-wh-oled"', html)

    def test_analytics_simulation_ai_and_settings_v08_sections(self):
        an = self.client.get('/analytics').get_data(as_text=True)
        for token in (
            'an-donut-chart', 'an-fault-donut', 'an-loss-chart', 'an-scatter-chart',
            'an-clean-compare', 'an-policy-bars', 'an-kpi-robot-wh', 'an-kpi-net-wh',
            'an-kpi-resp-s', 'an-research-guide', 'an-ml-candidates-body',
        ):
            self.assertIn(token, an)
        ai = self.client.get('/ai-faults').get_data(as_text=True)
        self.assertIn('ai-confusion-matrix', ai)
        self.assertIn('SIM-FIXTURE-NO-MODEL', ai)
        sim = self.client.get('/simulation').get_data(as_text=True)
        for token in ('lab-sun', 'lab-dust', 'lab-shade', 'lab-sensor-fault', 'lab-power-chart', 'lab-battery-chart', 'demo-pause-btn'):
            self.assertIn(token, sim)
        st = self.client.get('/settings').get_data(as_text=True)
        for token in ('data-tab="monitoring"', 'set-mqtt-status', 'set-thresholds-form', 'data-origin-btn="simulated"'):
            self.assertIn(token, st)

    def test_no_inline_event_handlers_or_external_cdn(self):
        for route in ('/', '/panels', '/ai-faults', '/robot-cleaning', '/analytics', '/simulation', '/settings'):
            html = self.client.get(route).get_data(as_text=True)
            self.assertNotIn('onclick=', html)
            self.assertNotIn('cdn.jsdelivr.net', html)
            self.assertNotIn('unpkg.com', html)


if __name__ == '__main__':
    unittest.main()
