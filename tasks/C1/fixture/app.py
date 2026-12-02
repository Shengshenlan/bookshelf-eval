import json
import sys
from pathlib import Path

books = json.loads(Path('data/books.json').read_text())
if sys.argv[1] == 'list':
    print(json.dumps(books, ensure_ascii=False))
else:
    sys.exit('unknown command')
