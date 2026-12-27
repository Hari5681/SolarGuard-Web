"""Server-side session registry, CSRF verification, and role helpers.

Raw backend bearer tokens NEVER leave the Flask server process — browsers only
receive an opaque HttpOnly session ID cookie.
"""
import datetime as dt
import hmac
import secrets
import threading
from functools import wraps
from flask import abort, jsonify, redirect, request, session, url_for

# Process-local opaque session store: sid -> {token, user_id, username, role, csrf, expires_at}
_SESSIONS = {}
_LOCK = threading.Lock()


def _parse_expiry(iso_str):
    try:
        parsed = dt.datetime.fromisoformat(str(iso_str).replace('Z', '+00:00'))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except (ValueError, TypeError):
        return dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=1)


def create_server_session(token, user_id, username, role, expires_at):
    sid = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(24)
    record = {
        'token': token,
        'user_id': user_id,
        'username': username,
        'role': role,
        'csrf': csrf,
        'expires_at': _parse_expiry(expires_at),
    }
    with _LOCK:
        _SESSIONS[sid] = record
    session.clear()
    session['sid'] = sid
    return record


def get_server_session():
    sid = session.get('sid')
    if not sid:
        return None
    with _LOCK:
        rec = _SESSIONS.get(sid)
        if not rec:
            return None
        if dt.datetime.now(dt.timezone.utc) >= rec['expires_at']:
            _SESSIONS.pop(sid, None)
            return None
        return dict(rec)


def destroy_server_session():
    sid = session.pop('sid', None)
    if not sid:
        return None
    with _LOCK:
        return _SESSIONS.pop(sid, None)


def clear_all_sessions():
    """Test helper."""
    with _LOCK:
        _SESSIONS.clear()


def require_login(view_func):
    @wraps(view_func)
    def wrapped(*args, **kwargs):
        if not get_server_session():
            if request.path.startswith('/web-api/'):
                return jsonify({'error': 'Authentication required'}), 401
            return redirect(url_for('auth.login', next=request.path))
        return view_func(*args, **kwargs)
    return wrapped


def require_csrf(view_func):
    @wraps(view_func)
    def wrapped(*args, **kwargs):
        if request.method in ('POST', 'PUT', 'PATCH', 'DELETE'):
            rec = get_server_session()
            if not rec:
                return jsonify({'error': 'Authentication required'}), 401
            sent = request.headers.get('X-CSRF-Token') or request.form.get('csrf_token', '')
            if not sent or not hmac.compare_digest(sent, rec['csrf']):
                return jsonify({'error': 'Invalid or missing CSRF token'}), 403
        return view_func(*args, **kwargs)
    return wrapped


def require_roles(*allowed_roles):
    def decorator(view_func):
        @wraps(view_func)
        def wrapped(*args, **kwargs):
            rec = get_server_session()
            if not rec:
                if request.path.startswith('/web-api/'):
                    return jsonify({'error': 'Authentication required'}), 401
                return redirect(url_for('auth.login'))
            if rec['role'] not in allowed_roles:
                if request.path.startswith('/web-api/'):
                    return jsonify({'error': 'Forbidden: insufficient role'}), 403
                abort(403)
            return view_func(*args, **kwargs)
        return wrapped
    return decorator
