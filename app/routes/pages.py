"""Clean Jinja2 page routes for all SolarGuard Web engineering sections."""
from flask import Blueprint, current_app, render_template, send_from_directory
from app.auth import require_login, require_roles

pages_bp = Blueprint('pages', __name__)


@pages_bp.route('/manifest.webmanifest')
def manifest():
    return send_from_directory(current_app.static_folder, 'manifest.webmanifest', mimetype='application/manifest+json')


@pages_bp.route('/sw.js')
def service_worker():
    resp = send_from_directory(current_app.static_folder, 'sw.js', mimetype='application/javascript')
    resp.headers['Service-Worker-Allowed'] = '/'
    resp.headers['Cache-Control'] = 'no-cache'
    return resp


@pages_bp.route('/')
@require_login
def overview():
    return render_template('overview.html', active_page='overview', page_title='Overview')


@pages_bp.route('/array')
@require_login
def solar_array():
    return render_template('array.html', active_page='array', page_title='Solar Array')


@pages_bp.route('/ai-inspection')
@require_login
def ai_inspection():
    return render_template('ai_inspection.html', active_page='ai', page_title='AI Inspection')


@pages_bp.route('/robot-dock')
@require_login
def robot_dock():
    return render_template('robot_dock.html', active_page='robot', page_title='Robot & Dock')


@pages_bp.route('/work-orders')
@require_login
def work_orders():
    return render_template('work_orders.html', active_page='orders', page_title='Work Orders')


@pages_bp.route('/faults')
@require_login
def faults():
    return render_template('faults.html', active_page='faults', page_title='Faults & Maintenance')


@pages_bp.route('/simulation')
@require_login
def simulation():
    return render_template('simulation.html', active_page='simulation', page_title='Simulation Lab')


@pages_bp.route('/analytics')
@require_login
def analytics():
    return render_template('analytics.html', active_page='analytics', page_title='Analytics & Reports')


@pages_bp.route('/admin')
@require_login
@require_roles('admin')
def admin():
    return render_template('admin.html', active_page='admin', page_title='Administration')


@pages_bp.route('/settings')
@require_login
def settings():
    return render_template('settings.html', active_page='settings', page_title='Settings')
