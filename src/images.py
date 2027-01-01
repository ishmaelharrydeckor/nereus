"""Makes the smaller WebP copies the site serves, in assets/web/. Run after adding or replacing a photo:
   python src/images.py
The originals are kept. A photo without an up-to-date copy is simply served as it is."""
import glob, hashlib, json, os
from PIL import Image

OUT = 'assets/web'
os.makedirs(OUT, exist_ok=True)
made = {}
for src in sorted(glob.glob('assets/photos/*.jpg') + glob.glob('assets/logos/*.png')):
    src = src.replace('\\', '/')
    raw = open(src, 'rb').read()
    im = Image.open(src)
    name = os.path.splitext(os.path.basename(src))[0]
    logo = '/logos/' in src
    files = []
    if logo:
        im.thumbnail((480, 186), Image.LANCZOS)
        sizes = [im.width]
    else:
        im = im.convert('RGB')
        sizes = [w for w in (480, 800) if w < im.width * .85] + [im.width]
    for w in sizes:
        out = f'{OUT}/{"logo-" if logo else ""}{name}-{w}.webp'
        pic = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        pic.save(out, 'WEBP', method=6, **({'quality': 86, 'alpha_quality': 95} if logo else {'quality': 84}))
        if os.path.getsize(out) < len(raw):
            files.append([out, w])
        else:
            os.remove(out)
    if files:
        made[src] = {'md5': hashlib.md5(raw).hexdigest(), 'files': files}
json.dump(made, open(f'{OUT}/index.json', 'w', newline='\n'), indent=1)
print(len(made), 'pictures,', sum(os.path.getsize(f) for m in made.values() for f, _ in m['files']) // 1024, 'KB in all')
