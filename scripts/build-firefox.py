#!/usr/bin/env python3
"""Builds muraqabah-firefox.zip for signing at addons.mozilla.org."""
import json
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))

# Firefox uses background scripts, not service workers, and needs a fixed ID.
manifest["background"] = {"scripts": [manifest["background"]["service_worker"]]}
manifest["browser_specific_settings"] = {
    "gecko": {
        "id": "muraqabah@mradifhassan",
        "strict_min_version": "142.0",
        "data_collection_permissions": {"required": ["none"]},
    }
}

out = root / "muraqabah-firefox.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("manifest.json", json.dumps(manifest, indent=2))
    for folder in ("src", "assets"):
        for path in sorted((root / folder).rglob("*")):
            if path.is_file():
                z.write(path, path.relative_to(root).as_posix())
print(f"Built {out.name}")
