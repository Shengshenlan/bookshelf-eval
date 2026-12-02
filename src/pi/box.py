"""Trusted transport into a disposable, networkless container. No host mount."""
import base64
import json
import os
from pathlib import Path
import resource
import signal
import stat
import subprocess
import sys
import tempfile

request = json.load(sys.stdin)
for name, payload in request['files'].items():
    p = Path(name)
    if p.is_absolute() or '..' in p.parts:
        raise ValueError('invalid path')
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(base64.b64decode(payload, validate=True))

def limits():
    resource.setrlimit(resource.RLIMIT_FSIZE, (2**20, 2**20))
    resource.setrlimit(resource.RLIMIT_CPU, (8, 9))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))

with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
    proc = subprocess.Popen(request['argv'], stdin=subprocess.DEVNULL, stdout=out, stderr=err,
                            start_new_session=True, preexec_fn=limits)
    try:
        code = proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGKILL)
        proc.wait()
        code = 124
    finally:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    out.seek(0)
    err.seek(0)
    result = {'code': code, 'stdout': out.read(65536).decode(errors='replace'),
              'stderr': err.read(4096).decode(errors='replace')}
files = {}
size = count = 0
for parent, dirs, names in os.walk('.'):
    for name in dirs + names:
        p = Path(parent) / name
        st = p.lstat()
        count += 1
        if count > 256 or not (stat.S_ISDIR(st.st_mode) or stat.S_ISREG(st.st_mode)):
            raise ValueError('unsupported output tree')
        if stat.S_ISDIR(st.st_mode):
            continue
        size += st.st_size
        if st.st_size > 524288 or size > 2097152 or st.st_nlink != 1:
            raise ValueError('output quota exceeded or linked file')
        files[str(p)] = base64.b64encode(p.read_bytes()).decode()
print(json.dumps({**result, 'files': files}))
