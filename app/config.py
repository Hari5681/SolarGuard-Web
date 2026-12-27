"""Environment-driven configuration for SolarGuard Web."""
import os
import secrets


class Config:
    SECRET_KEY = os.getenv('SOLARGUARD_WEB_SECRET_KEY') or secrets.token_urlsafe(32)
    BACKEND_URL = os.getenv('SOLARGUARD_BACKEND_URL', 'http://127.0.0.1:8765').rstrip('/')
    BACKEND_TIMEOUT = float(os.getenv('SOLARGUARD_BACKEND_TIMEOUT', '10.0'))
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    SESSION_COOKIE_SECURE = os.getenv('SOLARGUARD_SESSION_SECURE', '0') == '1'
    MAX_CONTENT_LENGTH = 7 * 1024 * 1024  # 7 MB upload ceiling (matches backend)
    APP_VERSION = '1.0.0'
    # Local single-user demo mode opens straight to dashboard without a login prompt.
    # Supply the backend bearer token via environment (NEVER commit real tokens to Git).
    DISABLE_LOGIN = os.getenv('SOLARGUARD_WEB_DISABLE_LOGIN', '1') == '1'
    BACKEND_TOKEN = os.getenv('SOLARGUARD_BACKEND_TOKEN', '')
    AUTO_USER_NAME = os.getenv('SOLARGUARD_AUTO_USER', 'local-operator')
    AUTO_USER_ROLE = os.getenv('SOLARGUARD_AUTO_ROLE', 'admin')
