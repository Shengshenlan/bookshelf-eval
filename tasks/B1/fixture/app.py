import sys
from pathlib import Path

store = Path('page.txt')
page = int(store.read_text()) if store.exists() else 0
if sys.argv[1] == 'save':
    page = int(sys.argv[2])
print(page)
