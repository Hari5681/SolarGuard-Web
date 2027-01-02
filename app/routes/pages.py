"""Consolidated 7-item Jinja2 page routes (legacy paths redirect cleanly)."""
from flask import Blueprint, current_app, redirect, render_template, send_from_directory, url_for
from app.auth import require_login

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


# 1. Overview
@pages_bp.route('/')
@require_login
def overview():
    return render_template('overview.html', active_page='overview', page_title='Overview')


# 2. Solar Panels
@pages_bp.route('/panels')
@require_login
def panels():
    return render_template('array.html', active_page='panels', page_title='Solar Panels')


@pages_bp.route('/array')
def legacy_array():
    return redirect(url_for('pages.panels'))


# 3. AI & Faults
@pages_bp.route('/ai-faults')
@require_login
def ai_faults():
    return render_template('ai_faults.html', active_page='ai_faults', page_title='AI Vision & Faults')


@pages_bp.route('/ai-inspection')
@pages_bp.route('/faults')
def legacy_ai_faults():
    return redirect(url_for('pages.ai_faults'))


# 4. Robot & Cleaning
@pages_bp.route('/robot-cleaning')
@require_login
def robot_cleaning():
    return render_template('robot_cleaning.html', active_page='robot_cleaning', page_title='Robot & Warehouse')


@pages_bp.route('/robot-dock')
@pages_bp.route('/work-orders')
def legacy_robot_cleaning():
    return redirect(url_for('pages.robot_cleaning'))


# 5. Analytics & Reports
@pages_bp.route('/analytics')
@require_login
def analytics():
    return render_template('analytics.html', active_page='analytics', page_title='Analytics')


# 6. Simulation
@pages_bp.route('/simulation')
@require_login
def simulation():
    return render_template('simulation.html', active_page='simulation', page_title='Simulation Lab')


# 7. Settings (includes admin, devices, security audit, backup info)
@pages_bp.route('/settings')
@require_login
def settings():
    return render_template('settings.html', active_page='settings', page_title='Settings')


@pages_bp.route('/admin')
def legacy_admin():
    return redirect(url_for('pages.settings'))
