"""Verify the original 0.16 pilot baseline even after the working HTML advances."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
# Recorded in evidence/release/delivery.log. A rewritten checksum file must
# never bless a different baseline.
APK = 'ANDND-0.16.apk'
GAME = 'ANDND-Play.html'
EXPECTED = {
    APK: '9b9c11b0f7cf681b70cb6f060048daa7bc6d13e552a29774a2b8435208634ab9',
    GAME: '30734311fa1d58590bcafce619e97f8d567522a311030773e68886bb893088a2',
}


def frozen_game():
    """Return the verified game bytes from the issued APK, never the working copy."""
    lines = (ROOT / 'ANDND-0.16-SHA256.txt').read_text(encoding='ascii').splitlines()
    if lines != [f'{digest}  {name}' for name, digest in EXPECTED.items()]:
        raise ValueError('0.16 checksum record changed')
    with (ROOT / APK).open('rb') as source:
        if sha256(source.read()).hexdigest() != EXPECTED[APK]:
            raise ValueError('0.16 APK changed')
        with ZipFile(source) as package:
            if any(name.startswith('private/') for name in package.namelist()):
                raise ValueError('Private content in 0.16 APK')
            page = package.read('assets/' + GAME)
    if sha256(page).hexdigest() != EXPECTED[GAME]:
        raise ValueError('0.16 packaged HTML changed')
    return page


if __name__ == '__main__':
    frozen_game()
    print('PASS frozen 0.16 checksums for the issued APK and its embedded game')
