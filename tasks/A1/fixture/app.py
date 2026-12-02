import json
from pathlib import Path

volumes = json.loads(Path('data/volumes.json').read_text())
print(json.dumps(sorted(volumes, key=str)))
