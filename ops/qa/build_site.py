#!/usr/bin/env python3
"""V41: build a disposable static QA site, never deploy or modify source files.
Run from repository: QA_PUBLIC_ORIGIN=https://temporu-booking-router-test.<subdomain>.workers.dev QA_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... python3 ops/qa/build_site.py /tmp/temporu-qa-site
Use the QA project's publishable key only. Verify the project/key pair and QA Auth redirect settings before serving; do not enable media or canonical link flags until real tests pass.
"""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
QA_URL = 'https://rtvtfhdwfemyjfqjpnrm.supabase.co'
PROD_PROJECT = 'akykvhposjgtfuferewp'
PROD_ORIGIN = 'https://temporu.com'
STATIC_DIRS = {'app', 'assets', 'alta', 'precios', 'preguntas', 'privacidad', 'que-incluye', 'demo-barberia', 'demo-salon', 'demo-unas', 'img', 'negocios', 'salud', 'terminos', 'contacto'}
ROOT_FILES = {'index.html', 'styles.css', 'main.js', '404.html', 'reservar.html', 'cita.html', 'precios.html', 'preguntas.html', 'privacidad.html', 'que-incluye.html', '.nojekyll'}
TEXT = {'.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg'}


def build(target):
    origin = os.environ.get('QA_PUBLIC_ORIGIN', '')
    key = os.environ.get('QA_SUPABASE_PUBLISHABLE_KEY', '')
    media_flag = os.environ.get('QA_MEDIA_ENABLED', 'false')
    if media_flag not in ('true', 'false'):
        raise ValueError('QA_MEDIA_ENABLED must be true or false')
    if origin not in ('https://temporu-booking-router-test.memopelayo.workers.dev', 'https://temporu-pro-test.memopelayo.workers.dev'):
        raise ValueError('Expected the named QA Worker hostname, not production')
    if not re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]{16,}', key):
        raise ValueError('QA publishable key required; never use a service or secret key')
    target = Path(target).resolve()
    if target == ROOT or ROOT in target.parents or target.exists() or not target.parent.is_dir():
        raise ValueError('Choose a new output directory outside the repository')
    files = subprocess.check_output(['git', '-C', str(ROOT), 'ls-files', '-z']).decode().split('\0')
    with tempfile.TemporaryDirectory(prefix='temporu-qa-', dir=target.parent) as tmp:
        stage = Path(tmp) / 'site'
        stage.mkdir()
        for item in files:
            path = Path(item)
            if not item or not (item in ROOT_FILES or path.parts[0] in STATIC_DIRS):
                continue
            if any(p.startswith('.') for p in path.parts) and item != '.nojekyll':
                continue
            src = ROOT / path
            if src.is_symlink() or not src.is_file() or ROOT not in src.resolve().parents:
                raise ValueError('Unexpected source entry: ' + item)
            dest = stage / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            if item == 'app/js/data/config.js':
                original = src.read_text()
                if key in original:
                    raise ValueError('Refusing key already in source production configuration')
                dest.write_text('export const supabaseConfig = ' + json.dumps({'businessMediaEnabled': media_flag == 'true', 'passkeysEnabled': origin == 'https://temporu-pro-test.memopelayo.workers.dev', 'url': QA_URL, 'anonKey': key, 'monitorRelease': subprocess.check_output(['git', '-C', str(ROOT), 'rev-parse', 'HEAD']).decode().strip()}, indent=2) + ';\n')
            elif path.suffix.lower() in TEXT:
                value = src.read_text().replace(PROD_ORIGIN, origin)
                if PROD_PROJECT in value:
                    raise ValueError('Production Supabase reference in ' + item)
                dest.write_text(value)
            else:
                shutil.copyfile(src, dest)
        for required in ('index.html', 'styles.css', 'main.js', 'img/temporu-logo.svg', 'negocios/index.html', 'salud/index.html', 'terminos/index.html', 'contacto/index.html', 'privacidad/index.html', 'assets/temporu-info.css', 'reservar.html', 'app/js/data/config.js', 'app/js/paths.js'):
            if not (stage / required).is_file():
                raise ValueError('Missing required entry: ' + required)
        paths = (stage / 'app/js/paths.js').read_text()
        if origin not in paths or not re.search(r'CLEAN_BOOKING_URLS_ENABLED\s*=\s*(?:true|false)\b', paths):
            raise ValueError('Unexpected public origin or canonical link flag')
        (stage / 'app/js/paths.js').write_text(re.sub(r'CLEAN_BOOKING_URLS_ENABLED\s*=\s*(?:true|false)\b', 'CLEAN_BOOKING_URLS_ENABLED=true', paths))
        (stage / 'robots.txt').write_text('User-agent: *\nDisallow: /\n')
        stage.rename(target)
    print('QA static site built; no deployment performed.')


if __name__ == '__main__':
    try:
        if len(sys.argv) != 2:
            raise ValueError('Usage: build_site.py NEW_OUTPUT_DIRECTORY')
        build(sys.argv[1])
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
