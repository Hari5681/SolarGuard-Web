"""Named-account authentication routes (delegates verification strictly to SolarGuard-Backend)."""
from flask import Blueprint, current_app, redirect, render_template, request, url_for
from app.auth import create_server_session, destroy_server_session, get_server_session
from app.client import BackendUnavailableError

auth_bp = Blueprint('auth', __name__)


def _safe_next(target):
    if target and target.startswith('/') and not target.startswith('//'):
        return target
    return url_for('pages.overview')


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if current_app.config.get('DISABLE_LOGIN') or get_server_session():
        return redirect(url_for('pages.overview'))

    error = None
    backend_offline = False
    if request.method == 'POST':
        username = (request.form.get('username') or '').strip()
        password = request.form.get('password') or ''
        if not username or not password:
            error = 'Enter both your username and password.'
        else:
            client = current_app.extensions['backend']
            try:
                resp = client.request(
                    'POST',
                    '/api/v1/auth/login',
                    json_body={'username': username, 'password': password},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    create_server_session(
                        token=data['token'],
                        user_id=data['user_id'],
                        username=data['username'],
                        role=data['role'],
                        expires_at=data.get('expires_at'),
                    )
                    return redirect(_safe_next(request.args.get('next')))
                if resp.status_code == 429:
                    error = 'Too many login attempts. Please wait a moment and try again.'
                else:
                    error = 'Invalid username or password.'
            except BackendUnavailableError:
                backend_offline = True
                error = 'Cannot reach SolarGuard Backend. Start the backend server and retry.'

    return render_template('login.html', error=error, backend_offline=backend_offline)


@auth_bp.route('/logout', methods=['POST', 'GET'])
def logout():
    rec = destroy_server_session()
    if rec and rec.get('token'):
        client = current_app.extensions['backend']
        try:
            client.request('POST', '/api/v1/auth/logout', token=rec['token'])
        except BackendUnavailableError:
            pass
    if current_app.config.get('DISABLE_LOGIN'):
        return redirect(url_for('pages.overview'))
    return redirect(url_for('auth.login'))
