"""Generate mobile PNGs from the exact public/seen-eye.svg geometry."""
from pathlib import Path
import json
import shutil
import zipfile
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
PACK = ROOT / 'artifacts' / 'at-seen-mobile-branding'
PACK.mkdir(parents=True, exist_ok=True)
BG = '#0A0C0F'
BLUE = '#9CCBFF'
NAMES = ['icon.png', 'android-icon-foreground.png', 'android-icon-background.png',
         'android-icon-monochrome.png', 'splash-icon.png', 'favicon.png']
BACKUP = PACK / 'original-assets.zip'
if not BACKUP.exists():
    with zipfile.ZipFile(BACKUP, 'w', zipfile.ZIP_DEFLATED) as z:
        for name in NAMES:
            z.write(ASSETS / name, 'assets/' + name)
        z.write(ROOT / 'app.json', 'app.json')

def cubic(a, b, c, d, t):
    return (1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t*t*c + t**3*d

def render(size, width, background=None, mono=False):
    scale = 3
    image = Image.new('RGBA', (size*scale, size*scale), background or (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    factor = width / 404
    def point(x, y):
        return ((size/2 + (x-256)*factor)*scale, (size/2 + (y-256)*factor)*scale)
    points = []
    for coords in [(54,256,136,140,376,140,458,256), (458,256,376,372,136,372,54,256)]:
        for i in range(161):
            t = i/160
            points.append(point(cubic(*coords[0::2],t), cubic(*coords[1::2],t)))
    draw.polygon(points, fill='white' if mono else BLUE)
    draw.ellipse([point(198,198), point(314,314)], fill=(0,0,0,0) if mono else BG)
    return image.resize((size,size), Image.Resampling.LANCZOS)

images = {
    'icon.png': render(1024, 700, BG),
    'android-icon-foreground.png': render(1080, 560),
    'android-icon-background.png': Image.new('RGB',(1080,1080),BG),
    'android-icon-monochrome.png': render(1080,560,mono=True),
    'splash-icon.png': render(1024,650),
    'favicon.png': render(64,48,BG),
}
for name, image in images.items():
    if name in ('icon.png','favicon.png'):
        image = image.convert('RGB')
    image.save(ASSETS/name)
shutil.copyfile(ROOT.parent/'public'/'seen-eye.svg', ASSETS/'seen-eye.svg')
preview = Image.new('RGB',(1200,1400),BG)
draw = ImageDraw.Draw(preview)
draw.text((60,40),'AT-SEEN / MOBILE BRAND ASSETS', fill=BLUE)
icon = images['icon.png'].resize((300,300))
preview.paste(icon,(80,130))
draw.text((80,450),'Launcher icon',fill='white')
phone = Image.new('RGB',(430,930),BG)
eye = render(300,200)
phone.paste(eye,(65,315),eye)
preview.paste(phone,(650,130))
draw.rounded_rectangle((648,128,1082,1062),radius=35,outline='#344152',width=3)
draw.text((650,1100),'Splash screen / dark background',fill='white')
for x, color, text in [(80, BLUE, '#9CCBFF'),(280,BG,'#0A0C0F')]:
    draw.rectangle((x,600,x+140,740),fill=color,outline='#344152')
    draw.text((x,760),text,fill='white')
preview.save(PACK/'preview.png')
print('Generated six PNG assets, source SVG, backup and preview:',PACK)
