"""Make a Windows program that opens a browser game full screen, for Steam and Steam Link. It needs nothing but Windows itself.
python windows/build.py                                  -> windows/out/Mabamba.exe
python windows/build.py "Other game" https://address icon.png   the same for any other game (the icon, a square PNG of at most 256 pixels, may be left out)"""
import os, re, struct, subprocess, sys
from pathlib import Path
here = Path(__file__).resolve().parent; out = here / 'out'; a = sys.argv[1:]
if len(a) == 1: sys.exit(__doc__)
name, url = a[:2] if a else ('Mabamba', 'https://soldierinwhite.github.io/mabamba/')
icon = Path(a[2]) if len(a) > 2 else None if a else here.parent / 'docs/icons/icon-192.png'
if not re.fullmatch(r"[\w][\w '&+-]*", name): sys.exit('Use only letters, digits and spaces in the name.')
if not re.fullmatch(r'(https?|file)://[^\s"\\]+', url): sys.exit('The address must start with https:// and have no spaces.')
csc = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if not csc.exists(): sys.exit(f'No C# compiler at {csc}.')
out.mkdir(exist_ok=True); src = out / 'Launcher.cs'; exe = out / f'{name}.exe'; more = []
src.write_text((here / 'Launcher.cs').read_text(encoding='utf-8').replace('@NAME@', name).replace('@URL@', url), encoding='utf-8-sig')
if icon:
    png = icon.read_bytes()
    if png[:4] != b'\x89PNG': sys.exit('The icon must be a PNG picture.')
    w, h = struct.unpack('>II', png[16:24])
    if max(w, h) > 256: sys.exit('The icon may be at most 256 pixels wide.')
    ico = out / 'icon.ico'; ico.write_bytes(struct.pack('<HHHBBBBHHII', 0, 1, 1, w % 256, h % 256, 0, 0, 1, 32, len(png), 22) + png); more = [f'/win32icon:{ico}']
subprocess.run([str(csc), '/nologo', '/optimize', '/target:winexe', '/platform:x64', '/r:System.Windows.Forms.dll', *more, f'/out:{exe}', str(src)], check=True)
src.unlink(); (out / 'icon.ico').unlink(missing_ok=True)
print('built', exe)
