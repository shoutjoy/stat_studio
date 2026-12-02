"""Rebuild the self-contained web download after changing the app or launcher."""
import base64
import importlib.util
from pathlib import Path
import re
from build_sample_data import build

build()

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('local_ai_server', root / 'local_ai_server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)
html = server.APP.read_text(encoding='utf-8')
clean, count = re.subn(r'const LOCAL_LAUNCHER_BUNDLE = "[A-Za-z0-9+/=]*";', 'const LOCAL_LAUNCHER_BUNDLE = "";', html)
if count != 1:
    raise SystemExit('Missing or duplicated launcher bundle marker')
# The archived HTML leaves the embedded bundle empty to prevent recursive growth.
payload = base64.b64encode(server.launcher_package(clean.encode('utf-8'))).decode('ascii')
server.APP.write_text(clean.replace('const LOCAL_LAUNCHER_BUNDLE = "";', f'const LOCAL_LAUNCHER_BUNDLE = "{payload}";'), encoding='utf-8')
(root / 'LPA_local_AI.zip').write_bytes(server.launcher_package())
print('Built embedded web download and LPA_local_AI.zip')
