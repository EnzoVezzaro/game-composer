"""Keep Linux package labels aligned with desktop package metadata."""

import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def test_linux_build_uses_the_desktop_package_version():
    build = (ROOT / "scripts/linux/build-inner.sh").read_text()
    package = json.loads((ROOT / "desktop/package.json").read_text())

    assert 'VERSION="$(node -p \'require("/build/app/package.json").version\')"' in build
    assert "0.2.0" not in build
    assert '"/out/Kitty-${VERSION}-${APPIMAGE_ARCH}.AppImage"' in build
    assert '"/out/kitty_${VERSION}_${DEB_ARCH}.deb"' in build
    assert package["version"] == "0.3.0"


def test_linux_verifier_uses_the_desktop_package_version_for_both_arches():
    verify = (ROOT / "scripts/linux/verify.sh").read_text()

    assert 'VERSION="$(node -p \'require(process.argv[1]).version\' "$ROOT/desktop/package.json")"' in verify
    assert "0.2.0" not in verify
    for label in ("x86_64", "arm64"):
        assert f'APPIMAGE="Kitty-${{VERSION}}-{label}.AppImage"' in verify
    assert 'DEB="kitty_${VERSION}_amd64.deb"' in verify
    assert 'DEB="kitty_${VERSION}_arm64.deb"' in verify


def test_electron_builder_artifacts_interpolate_the_package_version():
    config = (ROOT / "scripts/linux/electron-builder.yml").read_text()

    assert re.search(r"artifactName:\s*Kitty-\$\{version\}-\$\{arch\}\.AppImage", config)
    assert re.search(r"artifactName:\s*kitty_\$\{version\}_\$\{arch\}\.deb", config)
