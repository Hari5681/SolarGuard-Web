"""Local entry point for SolarGuard Web (Python Flask + Jinja2)."""
import os
from app import create_app

app = create_app()

if __name__ == '__main__':
    host = os.getenv('SOLARGUARD_WEB_HOST', '127.0.0.1')
    port = int(os.getenv('SOLARGUARD_WEB_PORT', '5000'))
    backend = app.config['BACKEND_URL']
    print(f'SolarGuard Web listening on http://{host}:{port} -> backend {backend}', flush=True)
    app.run(host=host, port=port, debug=False, threaded=True)
