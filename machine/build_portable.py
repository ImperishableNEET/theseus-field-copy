"""Build the N32 portable, or package an explicit legacy FC32 fixture."""
import argparse
import base64
from html import escape
import os
from pathlib import Path
import re
import runpy
import subprocess
from build_cart import GAME, MACHINE, make_bios

def build(output, rom, extra_notices='', headgate=False):
    html = (MACHINE / 'legacy-emulator.html').read_text(encoding='utf-8-sig')
    if headgate:
        html = html.replace('<head>', '<head><meta name="fs32-headgate-playtest">', 1)
    def script(match):
        src = (GAME / match[1]).read_text(encoding='utf-8-sig')
        return '<script>' + re.sub(r'</script', r'<\\/script', src, flags=re.I) + '</script>'
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    def block(name, content):
        return '<script type="application/octet-stream" id="' + name + '">' + base64.b64encode(content).decode() + '</script>'
    vendor = MACHINE / 'vendor'
    bios = make_bios()
    (MACHINE / 'monitor.rom').write_bytes(bios)
    embedded = block('station-monitor', bios) + block('bundled-cartridge', rom)
    embedded += block('geometry-unit', (MACHINE / 'geometry-unit.wasm').read_bytes())
    embedded += block('reference-engine', (vendor / 'sval-0.6.12.js').read_bytes())
    notices = [GAME / 'LICENSE-FS32', GAME / 'THIRD-PARTY.md', GAME / 'three-LICENSE.txt',
               *sorted((GAME / 'lettering').glob('*-OFL.txt')),
               *sorted(vendor.glob('*LICENSE.txt'))]
    text = '\n\n'.join(path.relative_to(GAME).as_posix() + '\n\n' +
                       path.read_text(encoding='utf-8') for path in notices if path.is_file())
    embedded += '<template id="portable-notices"><pre>' + escape(text+'\n'+extra_notices) + '</pre></template>'
    output.write_text(html.replace('<script>',embedded+'<script>',1),encoding='utf-8')
    print(output, output.stat().st_size)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--launcher', action='store_true', help='Build a player that mounts a local cartridge')
    mode.add_argument('--headgate', action='store_true', help='Start beside the quarry crank with a separate battery save')
    parser.add_argument('--sdk', type=Path, help='Rebuild with this production N32 station machine directory')
    parser.add_argument('--zig', help='Zig 0.13.0 executable (defaults to ZIG or zig on PATH)')
    args = parser.parse_args()
    native = runpy.run_path(str(MACHINE / 'n32' / 'build-player.py'))
    try:
        sdk = args.sdk
        zig = args.zig
        if zig and Path(zig).is_file():
            zig = str(Path(zig).resolve())
        native['build_player'](args.output, sdk=sdk, zig=zig, headgate=args.headgate, launcher=args.launcher)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'Theseus player build failed: {error}\n')
