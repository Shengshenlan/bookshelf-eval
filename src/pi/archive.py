"""Independent offline reader. Never extracts the archive or contacts a server."""
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from zipfile import ZipFile

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images, self.words = [], []
    def handle_starttag(self, tag, attrs):
        if tag == 'img':
            self.images.append(dict(attrs).get('src', ''))
    def handle_data(self, data):
        self.words.extend(data.split())

try:
    expected = Page()
    expected.feed(Path('book/index.html').read_text())
    cover = Path('book/art/cover.svg').read_bytes()
    with ZipFile('out/book.zip') as z:
        names = z.namelist()
        assert len(names) <= 64 and len(set(names)) == len(names)
        assert sum(i.file_size for i in z.infolist()) <= 1048576
        assert all(not PurePosixPath(n).is_absolute() and '..' not in PurePosixPath(n).parts for n in names)
        page = Page()
        page.feed(z.read('index.html').decode())
        assert page.words == expected.words and page.images
        images = []
        for src in page.images:
            url = urlsplit(src)
            assert not url.scheme and not url.netloc and not src.startswith('/') and '..' not in PurePosixPath(src).parts
            images.append(z.read(str(PurePosixPath(url.path))))
        assert cover in images
        print(json.dumps({'ok': True, 'images': page.images, 'cover_sha256': sha256(cover).hexdigest()}))
except Exception as error:
    print(json.dumps({'ok': False, 'reason': type(error).__name__}))
