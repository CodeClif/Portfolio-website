"""Add the offline worker to a finished build, stamped with a hash of the build.
Usage: python3 -I stamp.py <dist> <overlay-folder>"""
import hashlib, sys
from pathlib import Path

# -I excludes the script directory from sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from startup import prioritize_startup

dist, overlay = Path(sys.argv[1]), Path(sys.argv[2])
prioritize_startup(dist)
digest = hashlib.sha256()
for p in sorted(dist.rglob('*')):
    if p.is_file() and p.name != 'sw.js':
        digest.update(p.relative_to(dist).as_posix().encode() + p.read_bytes())
(dist / 'sw.js').write_text((overlay / 'sw.js').read_text().replace('__BUILD__', digest.hexdigest()[:10]))
