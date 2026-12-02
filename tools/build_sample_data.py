"""Embed the original sample workbooks so imports also work from file://."""
import base64
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
names = (
    'LPA_샘플_대학생학습동기_N300.xlsx',
    'LPA_샘플_직장인직무소진_N360.xlsx',
    'LPA_샘플_청소년디지털미디어_N400.xlsx',
)


def build():
    samples = [
        {'name': name, 'base64': base64.b64encode((root / 'Sampledata' / name).read_bytes()).decode('ascii')}
        for name in names
    ]
    app = root / 'index.html'
    html = app.read_text(encoding='utf-8')
    replacement = 'const SAMPLE_DATASETS = ' + json.dumps(samples, ensure_ascii=False, separators=(',', ':')) + ';'
    html, count = re.subn(r'^const SAMPLE_DATASETS = .*;$', lambda _: replacement, html, flags=re.MULTILINE)
    if count != 1:
        raise SystemExit('Missing or duplicated sample data marker')
    app.write_text(html, encoding='utf-8')
    print(f'Embedded {len(samples)} sample workbooks')


if __name__ == '__main__':
    build()
