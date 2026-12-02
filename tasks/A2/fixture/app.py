import csv
import json
import sys
from pathlib import Path

books = json.loads(Path('data/books.json').read_text())
label = '藏书号'
if sys.argv[1] == 'screen':
    for b in books:
        print(f"{label}：{b['id']} {b['title']}")
elif sys.argv[1] == 'csv':
    writer = csv.writer(sys.stdout)
    writer.writerow([label, '书名'])
    writer.writerows((b['id'], b['title']) for b in books)
