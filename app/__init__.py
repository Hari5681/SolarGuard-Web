"""Flask application factory for SolarGuard Web (thin same-origin layer over SolarGuard-Backend)."""
from flask import Flask, jsonify, render_template
from app.auth import get_server_session
from app.client import BackendClient
from app.config import Config
from app.routes.auth import auth_bp
from app.routes.pages import pages_bp
from app.routes.proxy import proxy_bp


def create_app(config_override=None):
    app = Flask(__name__, static_folder='static', template_folder='templates')
    app.config.from_object(Config)
    if config_override:
        app.config.update(config_override)

    app.extensions['backend'] = BackendClient(
        base_url=app.config['BACKEND_URL'],
        timeout=app.config['BACKEND_TIMEOUT'],
    )

    app.register_blueprint(auth_bp)
    app.register_blueprint(pages_bp)
    app.register_blueprint(proxy_bp)

    @app.context_processor
    def inject_globals():
        rec = get_server_session()
        return {
            'current_user': (
                {'user_id': rec['user_id'], 'username': rec['username'], 'role': rec['role']}
                if rec else None
            ),
            'csrf_token': rec['csrf'] if rec else '',
            'app_version': app.config['APP_VERSION'],
            'backend_url': app.config['BACKEND_URL'],
        }

    @app.after_request
    def apply_security_headers(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['Referrer-Policy'] = 'no-referrer'
        response.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
        response.headers['Content-Security-Policy'] = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data: blob:; "
            "connect-src 'self'; "
            "frame-ancestors 'none';"
        )
        # Never cache private authenticated API or HTML responses
        if not response.headers.get('Cache-Control'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    @app.errorhandler(403)
    def forbidden(_err):
        return render_template('error.html', code=403, title='Access restricted',
                               message='Your account role does not have permission for this view.'), 403

    @app.errorhandler(404)
    def not_found(_err):
        return render_template('error.html', code=404, title='Page not found',
                               message='The requested view does not exist in SolarGuard Web.'), 404

    @app.errorhandler(413)
    def too_large(_err):
        return jsonify({'error': 'Upload exceeds maximum allowed size (7 MB)'}), 413

    return app
