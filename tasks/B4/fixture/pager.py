import json, sys
from pathlib import Path

PER = 6
books = json.loads(Path('data/books.json').read_text())
total = len(books) // PER
if sys.argv[1] == 'pages':
    print(total)
else:
    p = int(sys.argv[2])
    if p < 1 or p > total:
        raise SystemExit('没有这一页：' + str(p))
    print(json.dumps(books[(p - 1) * PER:p * PER], ensure_ascii=False))
