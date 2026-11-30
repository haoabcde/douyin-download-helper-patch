#!/usr/bin/env python3
"""Build the local extension from a matching personal copy of the store version."""

import argparse
import hashlib
from pathlib import Path
import shutil
import tempfile


PATCH = Path(__file__).resolve().parent / 'patch'
SOURCE_HASHES = {
    'content.js': '9afcfa921f2397566811c915f68c2009fd1ff0e61cd28f72d6ca9b9a0df0f9c0',
    'background.js': '20312aa3fd8e37030554a02a6bde65f93cd4eb4f8bf8ce9a0a93c127060dfce6',
    'content.css': 'ce4f250117f5729e182078a9cb8f6a02a76dd9bc80cda22394b7becae6bd6a1c',
    'manifest.json': 'f35917ddb93cbbc1cce851680e1c3740982c184f050e098b20e6d6e1373ce098',
}
REUSED_ASSETS = (
    'assets/imgs/download.svg', 'icon.png',
    'background.js.LICENSE.txt', 'content.js.LICENSE.txt', 'fetcher.js.LICENSE.txt',
)
PATCH_FILES = ('download-flow.js', 'download-worker.js', 'fetcher.js', 'floating-button.js', 'manifest.json')


def overlay(name):
    return (PATCH / name).read_bytes()


def build(source, output):
    if output.exists():
        raise ValueError(f'Output already exists: {output}')
    originals = {name: (source / name).read_bytes() for name in SOURCE_HASHES}
    for name, expected in SOURCE_HASHES.items():
        if hashlib.sha256(originals[name]).hexdigest() != expected:
            raise ValueError(f'{name} does not match the supported store package. No output was created.')

    # Offsets apply only to the exact bundle hashes checked above. They avoid
    # storing the full original bundles or their deleted code in this repository.
    content = originals['content.js'][:19046] + overlay('content-entry.js.inc')
    background = originals['background.js']
    worker = (
        background[:68] + b'importScripts("download-worker.js");\n'
        + background[68:24230] + b'var optionsReady=I().then((function(e){return P=e}));'
        + background[24266:25538] + overlay('background-download.js')
        + background[26901:27447] + background[27774:]
    )
    css = overlay('floating-button.css') + b'\n' + originals['content.css'][147:264] + overlay('download-status.css')

    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.douyin-build-', dir=output.parent) as staging:
        target = Path(staging) / 'extension'
        target.mkdir()
        for name in REUSED_ASSETS:
            destination = target / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source / name, destination)
        for name in PATCH_FILES:
            shutil.copyfile(PATCH / name, target / name)
        for name, data in (('content.js', content), ('background.js', worker), ('content.css', css)):
            (target / name).write_bytes(data)
        target.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='directory containing the original manifest.json')
    parser.add_argument('output', type=Path, nargs='?', default=Path('dist'), help='new output directory')
    args = parser.parse_args()
    try:
        build(args.source.resolve(), args.output.resolve())
    except (OSError, ValueError) as error:
        parser.exit(1, f'{error}\n')
    print(f'Local extension built at {args.output.resolve()}')


if __name__ == '__main__':
    main()
