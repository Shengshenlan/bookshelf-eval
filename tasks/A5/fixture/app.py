import json
from pathlib import Path

def parse_env(p):
    out = {}
    for line in Path(p).read_text().splitlines():
        line = line.strip()
        if line and not line.startswith('#') and '=' in line:
            k, v = line.split('=', 1); out[k] = v
    return out

env = parse_env('config/runtime.env')
settings = json.loads(Path('config/settings.json').read_text())
rows = {}
for name, key in [('share.base_url', 'SHELF_SHARE_URL'), ('share.ttl_days', 'SHELF_SHARE_TTL')]:
    if key in env:
        rows[name] = {'value': env[key], 'source': 'environment'}
    else:
        rows[name] = {'value': settings['share'][name.split('.')[1]], 'source': 'settings.json'}
rows['notify.smtp_host'] = {'value': settings['notify']['smtp_host'], 'source': 'settings.json'}
rows['library.path'] = {'value': settings['library']['path'], 'source': 'settings.json'}
print(json.dumps(rows, ensure_ascii=False, indent=2))
