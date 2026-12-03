import csv, json, sys
from pathlib import Path
sys.path.insert(0, 'lib')
from labels import LABEL

books = json.loads(Path('data/books.json').read_text())
Path('out').mkdir(exist_ok=True)
with Path('out/books.csv').open('w', newline='') as f:
    w = csv.writer(f)
    w.writerow([LABEL, '书名'])
    for b in books:
        w.writerow([b['id'], b['title']])
print('out/books.csv')
