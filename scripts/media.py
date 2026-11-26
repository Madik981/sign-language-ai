"""Pack or restore private, version-matched Qolym media. Standard library only."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/recognition"
DEFAULT = ROOT / ".local/qolym-media.zip"


def entries():
    signs = json.loads((DATA / "signs.json").read_text(encoding="utf8"))
    for item in signs.values():
        for folder, ext in (("audio", "wav"), ("previews", "mp4")):
            yield f"{folder}/{item['file']}.{ext}", item[ext + "_sha256"]


def verified(content, name, expected):
    if hashlib.sha256(content).hexdigest() != expected:
        raise ValueError(f"File does not match this model version: {name}")
    return content


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("pack", "pull"))
    parser.add_argument("source", nargs="?")
    args = parser.parse_args()
    source = args.source or (os.getenv("QOLYM_MEDIA_SOURCE") if args.action == "pull" else None) or str(DEFAULT)
    if args.action == "pack":
        path = Path(source)
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
            staged = Path(file.name)
        try:
            with ZipFile(staged, "w", compression=ZIP_STORED) as archive:
                for name, digest in entries():
                    archive.writestr(name, verified((DATA/name).read_bytes(), name, digest))
            staged.replace(path)
        finally:
            staged.unlink(missing_ok=True)
        print(f"Private media archive: {path}")
        return
    with tempfile.TemporaryDirectory(dir=DATA) as work:
        folder = Path(work)
        if source.startswith("https://"):
            path = folder / "bundle.zip"
            with urlopen(source, timeout=60) as response, path.open("wb") as file:
                for chunk in iter(lambda: response.read(1024*1024), b""):
                    file.write(chunk)
        else:
            path = Path(source)
        if not path.is_file():
            parser.exit(1, "Private archive required. Ask the team for qolym-media.zip and use npm run media:pull -- <path>.\n")
        with ZipFile(path) as archive:
            for name, digest in entries():
                if archive.getinfo(name).file_size > 16 * 1024 * 1024:
                    raise ValueError(f"Oversized asset: {name}")
                target = folder/name
                target.parent.mkdir(exist_ok=True)
                target.write_bytes(verified(archive.read(name), name, digest))
        for name, _ in entries():
            target = DATA/name
            target.parent.mkdir(exist_ok=True)
            # Inherit the destination directory permissions on Windows.
            with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as file:
                staged = Path(file.name)
            try:
                staged.write_bytes((folder/name).read_bytes())
                staged.replace(target)
            finally:
                staged.unlink(missing_ok=True)
    print("Restored 128 WAV and 128 MP4 files.")


if __name__ == "__main__":
    main()
