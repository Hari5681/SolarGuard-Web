"""Secure same-origin proxy blueprint forwarding /web-api/* to SolarGuard-Backend."""
import base64
from flask import Blueprint, Response, current_app, jsonify, request, stream_with_context
from app.auth import get_server_session, require_csrf, require_login
from app.client import BackendUnavailableError

proxy_bp = Blueprint('proxy', __name__, url_prefix='/web-api')


def _forward(method, backend_path, params=None, json_body=None, timeout=None):
    rec = get_server_session()
    if not rec:
        return jsonify({'error': 'Authentication required'}), 401
    client = current_app.extensions['backend']
    try:
        resp = client.request(method, backend_path, token=rec['token'], params=params, json_body=json_body, timeout=timeout)
    except BackendUnavailableError as exc:
        return jsonify({'error': str(exc), 'offline': True}), 503

    ctype = resp.headers.get('Content-Type', 'application/json')
    out = Response(resp.content, status=resp.status_code, content_type=ctype)
    disp = resp.headers.get('Content-Disposition')
    if disp:
        out.headers['Content-Disposition'] = disp
    out.headers['Cache-Control'] = 'no-store'
    return out


@proxy_bp.route('/health')
def health():
    client = current_app.extensions['backend']
    try:
        resp = client.request('GET', '/api/v1/health', timeout=4.0)
        return Response(resp.content, status=resp.status_code, content_type='application/json')
    except BackendUnavailableError as exc:
        return jsonify({'status': 'offline', 'error': str(exc)}), 503


@proxy_bp.route('/me')
@require_login
def me():
    return _forward('GET', '/api/v1/auth/me')


@proxy_bp.route('/status')
@require_login
def status():
    return _forward('GET', '/api/v1/status', params=request.args.to_dict(flat=True))


@proxy_bp.route('/events/stream')
@require_login
def events_stream():
    rec = get_server_session()
    client = current_app.extensions['backend']
    params = request.args.to_dict(flat=True)

    def generate():
        try:
            for code, chunk in client.stream_sse('/api/v1/events/stream', rec['token'], params=params):
                if code != 200:
                    yield f'event: error\ndata: {{"status": {code}}}\n\n'.encode('utf-8')
                    return
                if chunk:
                    yield chunk
        except Exception:
            yield b'event: offline\ndata: {"offline": true}\n\n'

    return Response(
        stream_with_context(generate()),
        content_type='text/event-stream; charset=utf-8',
        headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no'},
    )


@proxy_bp.route('/history')
@require_login
def history():
    return _forward('GET', '/api/v1/history', params=request.args.to_dict(flat=True))


@proxy_bp.route('/panels')
@require_login
def panels():
    return _forward('GET', '/api/v1/panels')


@proxy_bp.route('/devices')
@require_login
def devices():
    return _forward('GET', '/api/v1/devices', params=request.args.to_dict(flat=True))


@proxy_bp.route('/devices/enroll', methods=['POST'])
@require_login
@require_csrf
def devices_enroll():
    return _forward('POST', '/api/v1/devices/enroll', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/devices/rotate', methods=['POST'])
@require_login
@require_csrf
def devices_rotate():
    return _forward('POST', '/api/v1/devices/rotate', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/devices/revoke', methods=['POST'])
@require_login
@require_csrf
def devices_revoke():
    return _forward('POST', '/api/v1/devices/revoke', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/users', methods=['POST'])
@require_login
@require_csrf
def users_create():
    return _forward('POST', '/api/v1/users', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/energy/summary')
@require_login
def energy_summary():
    return _forward('GET', '/api/v1/energy/summary', params=request.args.to_dict(flat=True))


@proxy_bp.route('/analytics/predictive')
@require_login
def analytics_predictive():
    return _forward('GET', '/api/v1/analytics/predictive', params=request.args.to_dict(flat=True))


@proxy_bp.route('/analytics/thresholds', methods=['GET', 'POST'])
@require_login
@require_csrf
def analytics_thresholds():
    if request.method == 'POST':
        return _forward('POST', '/api/v1/analytics/thresholds', json_body=request.get_json(silent=True) or {})
    return _forward('GET', '/api/v1/analytics/thresholds')


@proxy_bp.route('/analytics/cleaning-comparison')
@require_login
def analytics_cleaning_comparison():
    return _forward('GET', '/api/v1/analytics/cleaning-comparison', params=request.args.to_dict(flat=True))


@proxy_bp.route('/analytics/lab-summary')
@require_login
def analytics_lab_summary():
    return _forward('GET', '/api/v1/analytics/lab-summary', params=request.args.to_dict(flat=True))


@proxy_bp.route('/physics/model')
@require_login
def physics_model():
    return _forward('GET', '/api/v1/physics/model')


@proxy_bp.route('/physics/estimate', methods=['POST'])
@require_login
@require_csrf
def physics_estimate():
    return _forward('POST', '/api/v1/physics/estimate', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/communication/mqtt-status')
@require_login
def mqtt_status():
    return _forward('GET', '/api/v1/communication/mqtt-status')


@proxy_bp.route('/alerts')
@require_login
def alerts_list():
    return _forward('GET', '/api/v1/alerts', params=request.args.to_dict(flat=True))


@proxy_bp.route('/warehouse/alert-state')
@require_login
def warehouse_alert_state():
    return _forward('GET', '/api/v1/warehouse/alert-state', params=request.args.to_dict(flat=True))


@proxy_bp.route('/alerts/<action>', methods=['POST'])
@require_login
@require_csrf
def alerts_action(action):
    if action not in ('emit', 'ack', 'voice'):
        return jsonify({'error': 'Not found'}), 404
    return _forward('POST', f'/api/v1/alerts/{action}', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/ai/<path:subpath>')
@require_login
def ai_get(subpath):
    allowed = {'classes', 'roi-config', 'candidates', 'models', 'decisions', 'pipeline-status', 'cameras', 'dataset/summary', 'inferences', 'diagnostics', 'benchmark-cpu', 'ml-candidates'}
    if subpath not in allowed:
        return jsonify({'error': 'Not found'}), 404
    return _forward('GET', f'/api/v1/ai/{subpath}', params=request.args.to_dict(flat=True))


@proxy_bp.route('/ai/<path:subpath>', methods=['POST'])
@require_login
@require_csrf
def ai_post(subpath):
    allowed = {'fuse', 'infer', 'evaluate', 'dataset/validate', 'dataset/label', 'dataset/split', 'camera/capture'}
    if subpath not in allowed:
        return jsonify({'error': 'Not found'}), 404
    return _forward('POST', f'/api/v1/ai/{subpath}', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/evidence')
@require_login
def evidence_list():
    return _forward('GET', '/api/v1/evidence', params=request.args.to_dict(flat=True))


@proxy_bp.route('/evidence/<evidence_id>/image')
@require_login
def evidence_image(evidence_id):
    return _forward('GET', f'/api/v1/evidence/{evidence_id}/image')


@proxy_bp.route('/evidence/upload', methods=['POST'])
@require_login
@require_csrf
def evidence_upload():
    if request.files and 'file' in request.files:
        f = request.files['file']
        raw = f.read()
        body = {
            'panel_id': request.form.get('panel_id', ''),
            'filename': f.filename or 'upload.png',
            'event_id': request.form.get('event_id') or None,
            'roi_id': request.form.get('roi_id') or None,
            'config_rev': request.form.get('config_rev') or None,
            'data_origin': request.form.get('data_origin', 'device'),
            'data_base64': base64.b64encode(raw).decode('ascii'),
        }
    else:
        body = request.get_json(silent=True) or {}
    return _forward('POST', '/api/v1/evidence/upload', json_body=body, timeout=20.0)


@proxy_bp.route('/evidence/review', methods=['POST'])
@require_login
@require_csrf
def evidence_review():
    return _forward('POST', '/api/v1/evidence/review', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/fault/state', methods=['POST'])
@require_login
@require_csrf
def fault_state():
    return _forward('POST', '/api/v1/fault/state', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/maintenance', methods=['POST'])
@require_login
@require_csrf
def maintenance():
    return _forward('POST', '/api/v1/maintenance', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/notifications')
@require_login
def notifications():
    return _forward('GET', '/api/v1/notifications', params=request.args.to_dict(flat=True))


@proxy_bp.route('/notifications/ack', methods=['POST'])
@require_login
@require_csrf
def notifications_ack():
    return _forward('POST', '/api/v1/notifications/ack', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/audit/<kind>')
@require_login
def audit(kind):
    if kind not in ('security', 'faults'):
        return jsonify({'error': 'Not found'}), 404
    return _forward('GET', f'/api/v1/audit/{kind}', params=request.args.to_dict(flat=True))


@proxy_bp.route('/simulation/scenarios')
@require_login
def sim_scenarios():
    return _forward('GET', '/api/v1/simulation/scenarios')


@proxy_bp.route('/simulation/runs', methods=['GET', 'POST'])
@require_login
@require_csrf
def sim_runs():
    if request.method == 'POST':
        return _forward('POST', '/api/v1/simulation/runs', json_body=request.get_json(silent=True) or {}, timeout=30.0)
    return _forward('GET', '/api/v1/simulation/runs')


@proxy_bp.route('/simulation/runs/<run_id>')
@require_login
def sim_run_detail(run_id):
    return _forward('GET', f'/api/v1/simulation/runs/{run_id}')


@proxy_bp.route('/simulation/runs/<run_id>/control', methods=['POST'])
@require_login
@require_csrf
def sim_run_control(run_id):
    return _forward('POST', f'/api/v1/simulation/runs/{run_id}/control', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/simulation/benchmarks', methods=['GET', 'POST'])
@require_login
@require_csrf
def sim_benchmarks():
    if request.method == 'POST':
        return _forward('POST', '/api/v1/simulation/benchmarks', json_body=request.get_json(silent=True) or {}, timeout=60.0)
    return _forward('GET', '/api/v1/simulation/benchmarks')


@proxy_bp.route('/simulation/benchmarks/<bench_id>')
@require_login
def sim_benchmark_detail(bench_id):
    return _forward('GET', f'/api/v1/simulation/benchmarks/{bench_id}')


@proxy_bp.route('/simulation/benchmarks/<bench_id>/export.csv')
@require_login
def sim_benchmark_csv(bench_id):
    return _forward('GET', f'/api/v1/simulation/benchmarks/{bench_id}/export.csv')


@proxy_bp.route('/simulation/interactive/step', methods=['POST'])
@require_login
@require_csrf
def sim_interactive_step():
    return _forward('POST', '/api/v1/simulation/interactive/step', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/simulation/interactive/reset', methods=['POST'])
@require_login
@require_csrf
def sim_interactive_reset():
    return _forward('POST', '/api/v1/simulation/interactive/reset', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/simulation/demo/status')
@require_login
def sim_demo_status():
    return _forward('GET', '/api/v1/simulation/demo/status')


@proxy_bp.route('/simulation/demo/start', methods=['POST'])
@require_login
@require_csrf
def sim_demo_start():
    return _forward('POST', '/api/v1/simulation/demo/start', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/simulation/demo/stop', methods=['POST'])
@require_login
@require_csrf
def sim_demo_stop():
    return _forward('POST', '/api/v1/simulation/demo/stop', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/simulation/demo/pause', methods=['POST'])
@require_login
@require_csrf
def sim_demo_pause():
    return _forward('POST', '/api/v1/simulation/demo/pause', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/simulation/demo/resume', methods=['POST'])
@require_login
@require_csrf
def sim_demo_resume():
    return _forward('POST', '/api/v1/simulation/demo/resume', json_body=request.get_json(silent=True) or {})


@proxy_bp.route('/export.csv')
@require_login
def export_csv():
    return _forward('GET', '/api/v1/export.csv', params=request.args.to_dict(flat=True))


@proxy_bp.route('/reports/summary.pdf')
@require_login
def summary_pdf():
    return _forward('GET', '/api/v1/reports/summary.pdf', params=request.args.to_dict(flat=True))


@proxy_bp.route('/command', methods=['POST'])
@require_login
@require_csrf
def command_blocked():
    """Forwards to backend which strictly enforces 403 HARDWARE_ACTUATION_DISABLED."""
    return _forward('POST', '/api/v1/command', json_body=request.get_json(silent=True) or {})
