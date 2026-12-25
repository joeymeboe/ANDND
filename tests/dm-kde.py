"""Only fake KDE state and a temporary directory. No peer or provider access."""
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from unittest.mock import patch

launcher=run_path(str(Path(__file__).resolve().parents[1]/'campaign/dm-kde.py'))
shared, push = launcher['shared'],launcher['push']
with TemporaryDirectory() as tmp:
    root=Path(tmp)
    folder=root/'ANDND'
    folder.mkdir()
    with patch.object(push,'require_peer') as peer,patch.object(push,'mounted_folder',return_value=(root,folder,root.stat().st_dev)):
        dm=shared('synthetic')
        peer.assert_called_once_with('synthetic')
        assert dm==folder/'DM' and dm.is_dir()
        (dm/'ANDND-ask.txt').touch()
        assert shared('synthetic')==dm
        (dm/'other').touch()
        def refuse():
            try:
                shared('synthetic')
            except (OSError,push.DeliveryError):
                return
            raise AssertionError('Accepted unrelated folder')
        refuse()
        dm.rename(root/'prior')
        dm.symlink_to(root/'prior',target_is_directory=True)
        refuse()
        assert (root/'prior'/'other').exists()
print('PASS isolated paired-folder creation, reconnect, unrelated file and alias refusals.')
