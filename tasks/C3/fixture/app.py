import json
import sys
from pathlib import Path

store = Path('settings.json')
prefs = json.loads(store.read_text())
cmd, *args = sys.argv[1:]
if cmd == 'font':
    prefs['fontSize'] = int(args[0])
    store.write_text(json.dumps(prefs))
    print(prefs['fontSize'])
elif cmd == 'sort' and args[0] in ('author', 'title'):
    print(args[0])
elif cmd == 'current':
    print('title')
