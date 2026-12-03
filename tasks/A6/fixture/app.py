import json, sys
from pathlib import Path
sys.path.insert(0, 'lib')
from labels import LABEL

books = json.loads(Path('data/books.json').read_text())
if sys.argv[1] == 'screen':
    for b in books:
        print(LABEL + '：' + b['id'] + ' ' + b['title'])
else:
    raise SystemExit('screen')
