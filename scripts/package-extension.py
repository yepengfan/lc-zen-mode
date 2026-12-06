import json
import re
import stat
import sys
from pathlib import Path
from zipfile import ZipFile, ZipInfo


def chrome_version(version):
    if not re.fullmatch(r"(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){0,3}", version):
        raise ValueError(f"Invalid Chrome version: {version!r}")
    parts = [int(part) for part in version.split(".")]
    if not any(parts) or any(part > 65535 for part in parts):
        raise ValueError(f"Invalid Chrome version: {version!r}")
    return tuple(parts + [0] * (4 - len(parts)))


def package(root, version, output):
    chrome_version(version)
    manifest = json.loads((root / "manifest.json").read_text())
    if version != manifest["version"]:
        raise ValueError(f"Requested version {version!r} differs from manifest version {manifest['version']!r}")

    action = manifest["action"]
    # These two files are loaded by the popup HTML, not the manifest.
    files = {"manifest.json", "popup.css", "popup.js", action["default_popup"]}
    for content_script in manifest["content_scripts"]:
        files.update(content_script.get("js", []))
        files.update(content_script.get("css", []))
    files.update(manifest.get("icons", {}).values())
    action_icons = action.get("default_icon", {})
    files.update([action_icons] if isinstance(action_icons, str) else action_icons.values())

    # ZipFile.writestr supplies timestamps when given a name. Use ZipInfo to
    # keep identical inputs byte-for-byte reproducible across release attempts.
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w") as archive:
        for name in sorted(files):
            path = root / name
            if not re.fullmatch(r"[\w.-]+(?:/[\w.-]+)*", name) or ".." in Path(name).parts:
                raise ValueError(f"Invalid extension asset path: {name!r}")
            if path.resolve() != path or not path.is_file():
                raise ValueError(f"Missing or symlinked extension asset: {name}")
            info = ZipInfo(name)
            info.create_system = 3  # Unix ZIP metadata
            info.external_attr = (stat.S_IFREG | 0o644) << 16
            archive.writestr(info, path.read_bytes())


if __name__ == "__main__":
    version, output = sys.argv[1:]
    package(Path(__file__).resolve().parent.parent, version, Path(output))
