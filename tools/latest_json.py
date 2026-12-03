"""Writes the updater manifest latest.json for a release from its uploaded files.

The app builds run in parallel, and each one merges its own platform into
latest.json on the release. When two finish at the same moment, one can
overwrite the other's entry. The publish job therefore rebuilds the file from
the installers and their .sig files, which are uploaded under fixed names.

Usage: python3 tools/latest_json.py <tag> <folder with the release's .sig files> <notes file>
Prints the manifest to stdout. Fails when a platform's files are missing.
"""

import json
import os
import sys
from datetime import datetime, timezone

REPO = "Rn11/erasecord"


def main() -> None:
    tag, sig_dir, notes_file = sys.argv[1:4]
    version = tag.removeprefix("v")

    # Updater platform keys and the file each one installs.
    files = {
        "windows-x86_64": f"EraseCord_{version}_x64-setup.exe",
        "windows-x86_64-nsis": f"EraseCord_{version}_x64-setup.exe",
        "darwin-aarch64": "EraseCord_universal.app.tar.gz",
        "darwin-x86_64": "EraseCord_universal.app.tar.gz",
        "darwin-aarch64-app": "EraseCord_universal.app.tar.gz",
        "darwin-x86_64-app": "EraseCord_universal.app.tar.gz",
        "linux-x86_64": f"EraseCord_{version}_amd64.AppImage",
        "linux-x86_64-appimage": f"EraseCord_{version}_amd64.AppImage",
        "linux-x86_64-deb": f"EraseCord_{version}_amd64.deb",
        "linux-x86_64-rpm": f"EraseCord-{version}-1.x86_64.rpm",
    }

    platforms = {}
    for key, name in files.items():
        sig_path = os.path.join(sig_dir, name + ".sig")
        if not os.path.isfile(sig_path):
            sys.exit(f"missing {name}.sig for {key}")
        with open(sig_path, encoding="utf-8") as sig:
            platforms[key] = {
                "signature": sig.read().strip(),
                "url": f"https://github.com/{REPO}/releases/download/{tag}/{name}",
            }

    with open(notes_file, encoding="utf-8") as notes:
        manifest = {
            "version": version,
            "notes": notes.read().strip(),
            "pub_date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "platforms": platforms,
        }
    json.dump(manifest, sys.stdout, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
