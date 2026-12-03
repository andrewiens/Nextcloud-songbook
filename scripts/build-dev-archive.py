#!/usr/bin/env python3
"""Build a deterministic, unsigned development archive; never publish or sign."""
# SPDX-License-Identifier: AGPL-3.0-or-later

import gzip
import hashlib
import io
import re
from pathlib import Path
import subprocess
import tarfile
import tempfile
import xml.etree.ElementTree as ET


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    version = ET.parse(root / "appinfo/info.xml").getroot().findtext("version")
    if not version or any(character not in "0123456789abcdefghijklmnopqrstuvwxyz.-" for character in version):
        raise SystemExit("Invalid version for archive filename")

    # Only reviewed, tracked PHP belongs in the runtime package. Never walk
    # the checkout indiscriminately: it may contain local data or stale assets.
    tracked = subprocess.check_output(
        ["git", "ls-files", "-z", "--", "lib", "templates"], cwd=root,
    ).decode("utf-8").split("\0")
    files = {name: root / name for name in tracked if name.endswith(".php")}
    for name in ("appinfo/info.xml", "appinfo/routes.php", "img/app.svg", "LICENSE"):
        files[name] = root / name
    # Vite empties .build before writing. The top-level js/css directories
    # are convenience copies for the dev server and may contain older builds.
    build = root / ".build"
    for name in ("js/songbook-main.js", "css/songbook-main.css", "THIRD_PARTY_LICENSES.txt"):
        files[name] = build / name
    for path in (build / "img/build").glob("*"):
        if not re.fullmatch(r"[\w.-]+-[\w-]{8,}\.(?:svg|png|jpe?g|webp|gif|woff2?)", path.name):
            raise SystemExit(f"Unexpected build asset: {path.name}")
        files[path.relative_to(build).as_posix()] = path

    for name, path in files.items():
        if path.resolve() != path or not path.is_file():
            raise SystemExit(f"Missing or symlinked package input: {name}")

    output = root / "dist"
    output.mkdir(exist_ok=True)
    destination = output / f"songbook-{version}-unsigned.tar.gz"
    with tempfile.TemporaryDirectory(dir=output) as temp_dir:
        temporary = Path(temp_dir) / destination.name
        with temporary.open("wb") as raw:
            with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
                with tarfile.open(fileobj=compressed, mode="w", format=tarfile.PAX_FORMAT) as archive:
                    for name, path in sorted(files.items()):
                        content = path.read_bytes()
                        entry = tarfile.TarInfo(f"songbook/{name}")
                        entry.size = len(content)
                        entry.mode = 0o644
                        archive.addfile(entry, io.BytesIO(content))
        temporary.replace(destination)
    digest = hashlib.sha256(destination.read_bytes()).hexdigest()
    destination.with_suffix(destination.suffix + ".sha256").write_text(
        f"{digest}  {destination.name}\n", encoding="utf-8")
    print(f"Unsigned development archive: {destination}")
    print(f"SHA-256: {digest}")


if __name__ == "__main__":
    main()
