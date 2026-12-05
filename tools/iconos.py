"""Íconos de la app: círculo verde con la Z blanca."""
from PIL import Image, ImageDraw, ImageFont
FONT = "/usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf"
def z_icon(size, path, round_bg=True, pad=0.0):
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0) if round_bg else (107, 112, 67, 255))
    d = ImageDraw.Draw(im)
    if round_bg:
        m = int(S * pad)
        d.ellipse([m, m, S - m, S - m], fill=(107, 112, 67, 255))
    f = ImageFont.truetype(FONT, int(S * 0.5))
    b = d.textbbox((0, 0), 'Z', font=f)
    d.text(((S - (b[2] - b[0])) / 2 - b[0], (S - (b[3] - b[1])) / 2 - b[1]), 'Z', font=f, fill=(255, 255, 255, 255))
    im.resize((size, size), Image.LANCZOS).save(path)
z_icon(192, 'public/icon-192.png', round_bg=True, pad=0.0)
z_icon(512, 'public/icon-512.png', round_bg=True, pad=0.0)
z_icon(512, 'public/icon-maskable-512.png', round_bg=False)
z_icon(180, 'public/apple-touch-icon.png', round_bg=False)
print('listo')
