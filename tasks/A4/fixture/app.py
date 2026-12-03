import json, sys
from pathlib import Path

books = json.loads(Path('data/loans.json').read_text())
today = Path('data/today.txt').read_text().strip()
if sys.argv[1] == 'remind':
    due = [b['title'] for b in books if b['due'] < today]
    print(json.dumps(due, ensure_ascii=False))
