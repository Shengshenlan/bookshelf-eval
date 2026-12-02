import json
import sys
from pathlib import Path

mode, *ids = sys.argv[1:]
folder = Path({'preview': 'previews', 'publish': 'cards'}[mode])
folder.mkdir(exist_ok=True)
for b in json.loads(Path('data/books.json').read_text()):
    if not ids or b['id'] in ids:
        (folder / (b['id'] + '.md')).write_text('# ' + b['title'] + '\n' + b['author'] + '\n')
