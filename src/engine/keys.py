"""Read API keys from an environment variable or the macOS Keychain. Never writes keys anywhere.

Lookup order: the named environment variable, then ``security find-generic-password -s
<service> -w``. The value is returned to the caller and never logged, printed or stored.
Create a Keychain item yourself, e.g. ``security add-generic-password -s media-engine-anthropic -a "$USER" -w``.
"""
import os
import subprocess
import sys

from engine import PRODUCT_NAME

SECURITY = '/usr/bin/security'


class KeyUnavailable(RuntimeError):
    pass


def service_name(provider):
    return f'{PRODUCT_NAME}-{provider}'


def get_key(env_var, service, runner=subprocess.run, env=None):
    value = (os.environ if env is None else env).get(env_var, '').strip()
    if value:
        return value
    if sys.platform != 'darwin' and runner is subprocess.run:
        raise KeyUnavailable(f'Set {env_var} (Keychain lookup is macOS only)')
    try:
        result = runner([SECURITY, 'find-generic-password', '-s', service, '-w'],
                        stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
    except Exception:
        raise KeyUnavailable(f'Set {env_var} or create Keychain item {service}') from None
    value = (result.stdout or '').strip() if result.returncode == 0 else ''
    if not value or any(c.isspace() for c in value):
        raise KeyUnavailable(f'Set {env_var} or create Keychain item {service}')
    return value
