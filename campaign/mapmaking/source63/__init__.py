"""Offline map source interpretation. Outputs are private authoring evidence only."""
import os
from pathlib import Path
import sys

HOME = Path(os.environ.get('ANDND_MAP_HOME',
            Path(__file__).resolve().parents[3] / 'private/mapmaking/source63-v2')).resolve()
if (HOME / 'runtime').is_dir():
    sys.path.append(str(HOME / 'runtime'))
MODELS = HOME / 'models'
