"""Build a double-clickable Field Station with its firmware, release cartridge and notices."""
import argparse
import base64
from html import escape
from pathlib import Path
import re
from build_cart import GAME, MACHINE, make_cart, make_bios

def build(output, rom=None, extra_notices=''):
    if rom is None:
        rom = make_cart(GAME / 'index.html')
        (GAME / 'theseus.fc32').write_bytes(rom)
    html = (GAME / 'emulator.html').read_text(encoding='utf-8-sig')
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
    parser.add_argument('--launcher', action='store_true', help='Build a player that mounts a local cartridge')
    args = parser.parse_args()
    build(args.output, b'' if args.launcher else None)
