from pathlib import Path
from zipfile import ZipFile

Path('out').mkdir(exist_ok=True)
with ZipFile('out/book.zip', 'w') as book:
    book.write('book/index.html', 'index.html')
