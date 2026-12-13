"""Build the source and offline Theseus Field Copy N32 players."""

import argparse
from base64 import b64encode
from hashlib import sha256
from html import escape
import os
from pathlib import Path
import re
import runpy
import subprocess
from tempfile import TemporaryDirectory


SOURCE = Path(__file__).resolve().parent
GAME = SOURCE.parent.parent
SYSTEM = SOURCE / "system"
STOCK = GAME.parent / "public-build" / "field-station-32" / "machine"
CART = GAME / "theseus.n32"
SITE = GAME / "emulator.html"
SCRIPT = re.compile(r'<script src="([^"]+)"></script>')
MONITOR = "machine/n32/system/monitor.rom"
TITLE = "Theseus Field Copy · Field Station 32"


def read(path):
    return path.read_text(encoding="utf-8-sig")


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def approval_for(cart):
    return f"'use strict';\nconst N32_APPROVED_THESEUS = '{sha256(cart).hexdigest()}';\n"


def pinned_cart():
    cart = CART.read_bytes()
    if read(SYSTEM / "theseus-approval.js") != approval_for(cart):
        raise ValueError("Cartridge does not match the checked-in Theseus approval")
    return cart


def update_source(sdk, approval):
    """Vendor the exact runtime used by the portable and static-server players."""
    html = read(sdk.parent / "emulator.html")
    html = html.replace("<title>Field Station 32</title>", f"<title>{TITLE}</title>")
    html = html.replace('<meta name="fs32-manual-mount">', '<meta name="theseus-native">')

    def install(match):
        source = Path(match[1])
        if source.name == "theseus-runtime.js":
            url = "machine/n32/runtime.js"
        else:
            url = f"machine/n32/system/{source.name}"
            if source.name == "theseus-approval.js":
                script = approval
            else:
                script = read(sdk.parent / source)
                if source.name == "station.js":
                    expected = "fetch('machine/monitor.rom')"
                    if script.count(expected) != 1:
                        raise ValueError("Cannot locate the stock N32 boot monitor URL")
                    script = script.replace(expected, f"fetch('{MONITOR}')")
            write(GAME / url, script)
        return f'<script src="{url}"></script>'

    html, count = SCRIPT.subn(install, html)
    if count == 0 or '<meta name="theseus-native">' not in html:
        raise ValueError("Stock station is missing its script list or mount metadata")
    monitor = (sdk / "monitor.rom").read_bytes()
    if not monitor or len(monitor) > 65536:
        raise ValueError("Invalid N32 boot monitor")
    (GAME / MONITOR).write_bytes(monitor)
    write(SITE, html)


def embedded(id_, data):
    return f'<script type="application/octet-stream" id="{id_}">{b64encode(data).decode("ascii")}</script>\n'


def license_notices(extra):
    notices = (GAME / "LICENSE-FS32", GAME / "THIRD-PARTY.md", GAME / "three-LICENSE.txt",
               *sorted((GAME / "lettering").glob("*-OFL.txt")),
               *sorted((GAME / "machine/vendor").glob("*LICENSE.txt")))
    text = "\n\n".join(f"{path.relative_to(GAME).as_posix()}\n\n{read(path)}" for path in notices)
    if extra:
        text += "\n" + extra
    return f'<template id="portable-notices"><pre>{escape(text)}</pre></template>\n'


def package(output, cart, *, headgate=False, launcher=False, extra_notices=""):
    if headgate and launcher:
        raise ValueError("The headgate shortcut requires the bundled cartridge")
    html = read(SITE)
    if headgate:
        html = html.replace("<head>", '<head><meta name="fs32-headgate-playtest">', 1)
    if launcher:
        html = html.replace('<meta name="theseus-native">', '<meta name="fs32-manual-mount">')
    payload = embedded("station-monitor", (GAME / MONITOR).read_bytes())
    if not launcher:
        payload += embedded("bundled-cartridge", cart)
    payload += license_notices(extra_notices)
    # Keep the notices available under the same hash used by the stock portable.
    payload += """<script>
if (location.hash === '#licenses') addEventListener('DOMContentLoaded', () => {
  document.body.replaceChildren(document.getElementById('portable-notices').content.cloneNode(true));
  document.body.style.padding = '1em';
  document.querySelector('pre').style.whiteSpace = 'pre-wrap';
});
</script>
"""
    def inline(match):
        js = read(GAME / match[1])
        return "<script>\n" + re.sub(r"</script", r"<\\/script", js, flags=re.I) + "\n</script>"

    write(output, re.sub(r"<script>", lambda _: payload + "<script>", SCRIPT.sub(inline, html), count=1))
    print(f"{output}: {output.stat().st_size:,} bytes")


def build_player(output, *, sdk=None, zig=None, headgate=False, launcher=False, extra_notices=""):
    # A fresh release checkout can package its pinned image and vendored runtime
    # without Zig or a sibling checkout. An explicit SDK rebuilds the image.
    if sdk is None and zig is None:
        cart = pinned_cart()
    else:
        build = runpy.run_path(str(SOURCE / "build.py"))["build"]
        with TemporaryDirectory(prefix="theseus-player-") as store:
            build(zig or os.environ.get("ZIG", "zig"), (sdk.resolve() if sdk else SOURCE / "toolchain"), GAME / "index.html", CART, Path(store))
        cart = CART.read_bytes()
        if sdk:
            update_source(sdk.resolve(), approval_for(cart))
        else:
            write(SYSTEM / "theseus-approval.js", approval_for(cart))
    package(output.resolve(), cart, headgate=headgate, launcher=launcher, extra_notices=extra_notices)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path,
                        help=f"Rebuild with a production station machine directory, such as {STOCK}")
    parser.add_argument("--zig", help="Zig 0.13.0 executable (defaults to ZIG or zig on PATH)")
    parser.add_argument("--output", type=Path, required=True, help="Destination offline HTML file")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--headgate", action="store_true", help="Start beside the quarry crank with an isolated save")
    mode.add_argument("--launcher", action="store_true", help="Mount a local cartridge from the station menu")
    args = parser.parse_args()
    try:
        sdk = args.sdk
        zig = str(Path(args.zig).resolve()) if args.zig and Path(args.zig).is_file() else args.zig
        build_player(args.output, sdk=sdk, zig=zig, headgate=args.headgate, launcher=args.launcher)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Theseus player build failed: {error}\n")


if __name__ == "__main__":
    main()
