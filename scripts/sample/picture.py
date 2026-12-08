"""Hand-painted, deterministic 2.5D plates for The Last Ferry."""

import math
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont


W, H = 960, 540
Y, X = np.mgrid[:H, :W].astype(np.float32)
cv2.setNumThreads(1)


def noise(width, height, cells_x, cells_y, seed):
    rng = np.random.default_rng(seed)
    grid = rng.random((cells_y, cells_x), dtype=np.float32)
    return cv2.resize(grid, (width, height), interpolation=cv2.INTER_CUBIC)


def texture(width, height, seed):
    return sum(weight * (noise(width, height, nx, ny, seed + i) - 0.5)
               for i, (nx, ny, weight) in enumerate([(9, 7, 13), (54, 43, 10), (211, 152, 8), (width, height, 4)]))


def rgb(pixels):
    return np.clip(pixels, 0, 255).astype(np.uint8)


def unit(v):
    return np.clip(v, 0, 1)


def smooth(v):
    v = unit(v)
    return v * v * (3 - 2 * v)


def mix(a, b, amount):
    return a * (1 - amount) + b * amount


@lru_cache(maxsize=None)
def font(size, mono=False, bold=False):
    family = 'Mono' if mono else 'Sans'
    weight = 'Bold' if bold else 'Regular'
    return ImageFont.truetype(f'Liberation{family}-{weight}.ttf', size)


def lettering(draw, xy, text, size, ink, *, mono=False, bold=False, tracking=0):
    f = font(size, mono, bold)
    x, y = xy
    for letter in text:
        draw.text((x, y), letter, font=f, fill=ink, anchor='lt')
        x += f.getlength(letter) + tracking


class Plate:
    def __init__(self, width, height, seed=34):
        self.w, self.h = width, height
        self.image = Image.new('RGBA', (width, height))
        self.draw = ImageDraw.Draw(self.image)
        self.noise = texture(width, height, seed)

    def panel(self, shape, light, dark, *, stroke=None, patina=1, horizontal=False):
        xs, ys = zip(*shape)
        x, y = int(min(xs)), int(min(ys))
        width, height = int(max(xs)) - x + 1, int(max(ys)) - y + 1
        axis = np.linspace(0, 1, width if horizontal else height, dtype=np.float32)
        axis = axis[None, :, None] if horizontal else axis[:, None, None]
        colors = mix(np.asarray(light), np.asarray(dark), axis)
        colors = rgb(colors + self.noise[y:y + height, x:x + width, None] * patina)
        mask = Image.new('L', (width, height))
        ImageDraw.Draw(mask).polygon([(a - x, b - y) for a, b in shape], fill=255)
        self.image.paste(Image.fromarray(colors), (x, y), mask)
        if stroke:
            self.draw.line([*shape, shape[0]], fill=stroke)

    def rect(self, coords, light, dark, **opts):
        x, y, r, b = coords
        self.panel([(x, y), (r, y), (r, b), (x, b)], light, dark, **opts)


def rings(plate, cx, cy, radius, outer, inner, *, depth=4):
    """Machined metal or glass, lit from the upper left."""
    y, x = np.mgrid[-radius:radius + 1, -radius:radius + 1].astype(np.float32) / radius
    d = np.hypot(x, y)
    light = unit(0.46 - 0.31 * y - 0.13 * x + 0.19 * np.exp(-((d - 0.88) * 19) ** 2))
    grit = plate.noise[cy-radius:cy+radius+1, cx-radius:cx+radius+1, None]
    colors = rgb(mix(np.array(inner), np.array(outer), light[:, :, None]) + grit * 0.6)
    plate.draw.ellipse((cx-radius-1, cy-radius, cx+radius+1, cy+radius+depth), fill=(11, 12, 12))
    plate.image.paste(Image.fromarray(colors), (cx-radius, cy-radius), Image.fromarray(rgb(255 * unit((1 - d) * radius))))


def bolt(plate, x, y, radius=5):
    rings(plate, x, y, radius, (125, 123, 106), (25, 29, 29), depth=2)
    plate.draw.line((x-radius/2, y-1, x+radius/2, y+1), fill=(18, 21, 18), width=2)


def lamp(frame, x, y, r, color, power=1):
    left, right, top, bottom = max(0, int(x-r*3)), min(W, int(x+r*3+1)), max(0, int(y-r*3)), min(H, int(y+r*3+1))
    yy, xx = np.ogrid[top:bottom, left:right]
    falloff = np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (r * r)) * power
    frame[top:bottom, left:right] += falloff[:, :, None] * np.asarray(color)


def ferry():
    # White-painted upperworks, iron side, counter stern and a flared bow.
    p = Plate(600, 278, 51)
    d = p.draw
    p.panel([(26,186),(89,180),(418,179),(536,163),(569,152),(576,157),(558,195),(530,220),(500,235),(85,250),(53,244),(43,219),(24,199)],
            (58,70,72),(15,26,31), stroke=(29,42,47), patina=1.6)
    p.panel([(52,226),(88,234),(502,218),(542,206),(530,222),(498,239),(88,252),(62,246)], (81,64,60),(33,39,41), patina=1.9)
    p.panel([(26,188),(88,192),(420,187),(542,171),(573,156),(561,183),(527,198),(414,210),(89,215),(42,205)],
            (148,156,139),(71,87,86), patina=1.7)
    d.line([(32,191),(94,196),(413,191),(531,177),(568,162)], fill=(205,196,158), width=2)
    d.line([(43,209),(89,219),(417,213),(528,199),(551,185)], fill=(43,57,59), width=2)
    d.line([(62,242),(95,244),(493,232),(525,219)], fill=(110,96,79), width=1)
    d.line([(93,221),(411,216),(493,209)], fill=(12,24,28), width=3)

    # Stern loading bay, repeated dark ribs, recessed car deck, deck cowlings.
    p.panel([(46,149),(108,143),(442,142),(475,139),(472,173),(417,187),(85,189),(46,180)], (108,117,108),(48,60,62), patina=1.6)
    p.panel([(54,154),(112,152),(450,150),(443,172),(415,180),(114,182),(56,177)], (25,37,42),(43,54,54), patina=0.8)
    for x in range(71, 455, 18):
        d.line((x,150,x-3,181), fill=(104,118,110), width=3)
        d.line((x+3,151,x,179), fill=(45,58,58), width=2)
    for x in (83, 139, 207, 275, 343, 411, 459, 507, 542):
        y = round(184 - max(0, x-392)*0.098)
        d.line((x,y-14,x+1,y+3), fill=(175,180,152), width=1)
    d.line([(42,171),(94,176),(418,173),(507,160),(559,148)], fill=(181,184,150), width=2)
    d.line([(42,175),(94,181),(417,178),(507,165),(559,152)], fill=(119,140,133), width=1)
    for x in (121, 388):
        d.ellipse((x,211,x+13,218), fill=(20,28,30), outline=(117,120,101))
        d.line((x+5,207,x+5,216), fill=(88,94,77), width=1)
    p.panel([(111,106),(148,103),(382,100),(450,102),(465,115),(455,144),(420,151),(117,152),(102,146),(102,113)],
            (155,160,145),(85,102,101), stroke=(76,92,94), patina=1.55)
    p.panel([(398,105),(451,104),(466,115),(456,141),(421,148),(417,122)], (124,139,136),(58,73,76), patina=1.1)
    d.line([(112,108),(390,104),(446,105),(463,115)], fill=(205,206,173), width=2)
    d.line([(104,148),(413,146),(457,141)], fill=(47,63,68), width=2)
    windows = []
    rng = np.random.default_rng(14)
    for i in range(17):
        x = 120 + i*17
        y = 118 - int(i*0.14)
        warm = i not in (3, 13, 15)
        d.rounded_rectangle((x-1,y-1,x+13,y+16), 2, fill=(32,41,41))
        if warm:
            c = int(rng.integers(188, 230))
            p.rect((x+1,y+1,x+11,y+13), (c,c-26,c-69),(c-63,c-88,c-104), patina=2.2)
            windows.append((x+6, y+6))
            d.rectangle((x+2,y+10,x+10,y+13), fill=(111,102,73))
            if i in (2, 5, 10, 14):
                d.ellipse((x+4,y+4,x+7,y+7), fill=(79,71,53))
                d.line((x+5,y+8,x+5,y+12), fill=(79,71,53), width=2)
        else:
            d.rectangle((x+1,y+1,x+11,y+13), fill=(45,66,72))
        d.line((x,y+15,x+11,y+15), fill=(185,183,148))
    for x, y in [(421,119),(433,117),(445,114)]:
        d.polygon([(x,y),(x+9,y-2),(x+8,y+11),(x,y+13)], fill=(168,148,95))
        windows.append((x+4,y+5))

    # Bridge canopy and front rake. Amber windows are not all evenly lit.
    p.panel([(272,79),(285,72),(394,71),(417,78),(422,97),(410,107),(272,105)], (169,173,153),(95,119,119), patina=1.4)
    d.polygon([(279,79),(392,77),(412,81),(415,94),(398,96),(280,99)], fill=(44,55,53))
    for i, x in enumerate(range(283, 398, 16)):
        p.panel([(x,81),(x+12,80),(x+13,94),(x,96)], (234-i*4,202-i*3,125),(121,113,76), patina=1.3)
        windows.append((x+6,87))
    for x in (342, 369, 386):
        d.ellipse((x,84,x+4,88), fill=(77,70,55))
        d.polygon([(x,89),(x+5,89),(x+6,96),(x-1,96)], fill=(77,70,55))
    d.polygon([(254,77),(279,69),(396,67),(423,75),(425,80),(399,74),(273,76)], fill=(71,87,90))
    d.line([(256,76),(279,69),(396,67),(423,75)], fill=(162,177,163), width=2)
    p.panel([(179,72),(211,71),(211,107),(171,107)], (102,123,123),(44,60,65), patina=1.4)
    p.panel([(177,73),(177,65),(209,64),(214,69),(211,78),(177,79)], (50,68,72),(90,103,98))
    d.rectangle((183,78,201,86), fill=(129,64,50))
    d.line((195,35,195,64), fill=(47,63,67), width=2)
    d.ellipse((190,32,202,36), fill=(86,102,107))
    p.panel([(333,18),(340,18),(344,70),(332,70)], (113,130,125),(54,71,73))
    d.line((335,4,336,19), fill=(103,129,127), width=2)
    d.line((313,31,361,30), fill=(66,87,91), width=2)
    d.line((350,30,367,65), fill=(83,102,104))
    d.line((324,31,301,66), fill=(83,102,104))
    d.line((355,38,373,38), fill=(97,116,112), width=2)
    d.ellipse((331,12,338,19), fill=(250,226,165))
    d.ellipse((367,35,374,40), fill=(180,89,67))
    d.ellipse((459,145,465,151), fill=(255,122,65))
    d.ellipse((74,171,80,176), fill=(245,164,95))
    for x, y in [(145,151),(211,146),(292,147),(392,144),(494,165)]:
        d.ellipse((x,y,x+5,y+3), fill=(249,220,153))
        windows.append((x+2,y+1))
    lettering(d, (448,199), 'MORROW', 13, (168,174,151), bold=True, tracking=1.1)
    lettering(d, (88,199), 'H  07', 10, (48,63,64), mono=True, bold=True)
    for _ in range(310):
        x, y = int(rng.integers(63,535)), int(rng.integers(195,235))
        if p.image.getpixel((x,y))[3] and not (446 < x < 520 and 198 <= y <= 214):
            c = p.image.getpixel((x,y))
            delta = int(rng.integers(-22, 16))
            d.line((x,y,x+rng.integers(1,5),y), fill=tuple(max(0,min(255,u+delta)) for u in c[:3]))
    return np.asarray(p.image), windows


def coastline():
    p = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(p)
    rng = np.random.default_rng(5)
    for y, amp, c in [(330,54,(49,70,77,52)), (341,51,(42,63,69,81)), (347,30,(39,57,60,115))]:
        ridge = []
        for x in range(-10, 984, 7):
            v = (0.27 + 0.22*math.cos(x/79) + 0.18*math.sin(x/155) + 0.12*math.sin(x/22) + rng.random()*0.14)
            v *= 1 + 0.65*math.exp(-((x-85)/240)**2)
            ridge.append((x,y-amp*v))
        d.polygon([*ridge,(977,y+15),(-11,y+15)], fill=c)
    for i in range(68):
        x = int(rng.integers(11,952))
        if 380 < x < 800 or rng.random() < 0.18:
            continue
        y = int(rng.integers(328,346))
        width = int(rng.integers(4,18))
        d.rectangle((x,y,x+width,350), fill=(39,56,59,112))
        if rng.random() < 0.38:
            d.rectangle((x+2,y+2,x+4,y+3), fill=(206,165,114,118))
    return cv2.GaussianBlur(np.array(p), (0,0), 0.75)


def pier():
    """Close shore details, out of focus against the lit crossing."""
    p = Plate(410, 540, 52)
    d = p.draw
    p.panel([(0,391),(76,387),(175,409),(261,442),(293,463),(293,479),(216,482),(0,449)], (52,62,59),(17,29,32), patina=2)
    p.panel([(0,425),(75,425),(295,465),(299,480),(226,484),(0,451)], (70,69,56),(23,32,34), patina=1.6)
    for x, y, h, width in [(18,392,171,30),(85,399,123,28),(171,424,75,24),(235,447,56,18)]:
        p.panel([(x,y-h),(x+width,y-h+3),(x+width-3,y+49),(x-5,y+43)], (62,76,74),(19,34,37), horizontal=True, patina=2.1)
        for a in (10, 17):
            d.line((x+3,y-h+a,x+width-3,y-h+a+3), fill=(92,94,81), width=2)
    d.line([(0,325),(34,333),(63,350),(107,357),(173,380),(201,403),(248,426)], fill=(25,37,39), width=5, joint='curve')
    d.line([(0,327),(34,335),(63,352),(107,359),(173,382),(201,405),(248,428)], fill=(62,72,62), width=1)
    d.rectangle((87,265,116,277), fill=(34,47,48))
    d.rounded_rectangle((90,257,113,270), 3, fill=(160,111,74))
    d.rectangle((95,260,109,266), fill=(242,148,91))
    return cv2.GaussianBlur(np.array(p.image), (0,0), 1.25)


def composite(dst, src, x, y, ratio=1, opacity=1):
    if ratio != 1:
        src = cv2.resize(src, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_LINEAR)
    x, y = int(x), int(y)
    x0, y0 = max(0,x), max(0,y)
    x1, y1 = min(W,x+src.shape[1]), min(H,y+src.shape[0])
    if x0 >= x1 or y0 >= y1:
        return
    piece = src[y0-y:y1-y,x0-x:x1-x]
    crop = dst[y0:y1,x0:x1]
    crop[:] = mix(crop,piece[:,:,:3],piece[:,:,3:] * (opacity/255))


def radio_plate():
    p = Plate(W, H, 17)
    d = p.draw
    hot = np.exp(-((X-223)/490)**2-((Y-142)/285)**2)
    floor = smooth((Y-392)/179)
    p.image.paste(Image.fromarray(rgb(np.array([12,16,17]) + (hot*29+floor*19+p.noise*0.86)[:,:,None] * np.array([1.1,1,0.84]))))
    d.line((0,437,960,429), fill=(39,43,41), width=3)
    d.line((0,442,960,434), fill=(7,10,13), width=2)
    d.line((0,507,960,482), fill=(19,20,20), width=5)
    p.panel([(30,162),(147,119),(790,89),(896,145),(872,412),(803,468),(103,467),(29,422)], (67,69,58),(23,25,24), stroke=(21,27,28), patina=2.1)
    for y in range(134,160,5):
        d.line((62,y+13,149,y-11,746,y-30), fill=(28,35,34), width=2)
    p.panel([(806,139),(895,146),(881,410),(801,461)], (59,64,59),(19,22,21), stroke=(16,21,23), patina=2.5)
    for i in range(10):
        x = 824+i*5
        d.line((x,163+i*1.3,x-6,421-i*2.3), fill=(20,25,24), width=2)
    p.panel([(30,163),(786,130),(819,146),(814,432),(791,455),(75,478),(31,450)], (93,91,71),(41,45,41), stroke=(31,33,33), patina=1.65)
    p.panel([(52,175),(794,146),(799,159),(794,435),(772,442),(57,460),(45,446)], (64,66,54),(44,46,41), stroke=(118,112,86), patina=1.3)
    d.line((51,177,794,147), fill=(156,141,105), width=2)
    d.line([(47,445),(57,461),(772,444),(792,437)], fill=(21,25,25), width=3)
    d.line((81,475,789,453), fill=(92,88,65), width=2)
    for x, y in [(69,190),(773,169),(66,439),(771,423)]:
        bolt(p,x,y,7)
    p.panel([(91,213),(364,203),(370,391),(98,400)], (30,35,34),(59,58,47), stroke=(21,28,27), patina=1.1)
    # Long recessed rounded slits; cone shadows and highlights inside the grille.
    for i in range(16):
        y = 231+i*9
        for offset, c in [(2,(107,101,75)),(0,(10,15,15))]:
            d.line((110,y+offset,350,y-8+offset), fill=c, width=4)
        d.line((160,y,306,y-5), fill=(19,24,22), width=1)

    p.panel([(404,211),(745,198),(752,310),(739,325),(410,337),(398,322)], (27,34,29),(16,23,19), stroke=(20,25,24), patina=0.61)
    p.panel([(421,222),(727,211),(734,300),(718,311),(425,322),(412,312)], (30,28,19),(21,22,16), stroke=(107,96,59), patina=0.53)
    d.line((424,225,721,215), fill=(101,89,55), width=1)
    d.line((427,318,722,307), fill=(5,10,9), width=2)
    lettering(d,(415,178),'M A R I N E   R E C E I V E R', 15, (195,182,137), bold=True)
    lettering(d,(108,413),'B R I D G E   /   R X - 0 7', 12, (159,150,116), mono=True)
    lettering(d,(438,417),'SQUELCH',11,(171,159,119),mono=True)
    lettering(d,(688,435),'TUNING',11,(168,154,113),mono=True)
    for cx, cy, r in [(467,379,26),(714,377,44)]:
        for j in range(21):
            a = math.radians(135+13.5*j)
            b = r+7
            d.line((cx+b*math.cos(a),cy+b*math.sin(a),cx+(b+3+(j%5==0)*4)*math.cos(a),cy+(b+3+(j%5==0)*4)*math.sin(a)), fill=(159,143,100),width=1)
        rings(p,cx,cy,r,(143,135,105),(31,36,33),depth=7)
        for j in range(42):
            a = j*math.tau/42
            d.line((cx+(r-5)*math.cos(a),cy+(r-5)*math.sin(a),cx+(r-1)*math.cos(a),cy+(r-1)*math.sin(a)),fill=(34,40,36),width=1)
        rings(p,cx,cy,r-7,(130,125,97),(35,40,36),depth=2)
        d.line((cx-5,cy-3,cx-11,cy-r+9),fill=(207,190,144),width=3)
    for i, (x, label) in enumerate([(524,'SCAN'),(565,'WX'),(606,'DIM'),(647,'MODE')]):
        y = 362-i
        p.rect((x,y,x+29,y+18),(83,82,64),(24,30,28),stroke=(19,24,21))
        d.line((x+3,y+3,x+26,y+3),fill=(112,105,75))
        lettering(d,(x,y+25),label,10,(156,147,112),mono=True)
    # Tiny scuffs and hairline streaks stay on the set, not the digital display.
    rng = np.random.default_rng(88)
    for _ in range(195):
        x, y = int(rng.integers(43,796)), int(rng.integers(178,450))
        if (91<x<372 and 207<y<401) or (395<x<753 and 198<y<339):
            continue
        c = p.image.getpixel((x,y))
        delta = int(rng.integers(-13,17))
        d.line((x,y,x+rng.integers(1,6),y-1),fill=tuple(max(0,min(255,k+delta)) for k in c[:3]))
    return np.asarray(p.image)[:,:,:3].copy()


def bridge_plate():
    p = Plate(W, H, 19)
    d = p.draw
    rad = np.exp(-((X-527)/625)**2-((Y-260)/385)**2)
    p.image.paste(Image.fromarray(rgb(np.array([15,23,25]) + (42*rad+p.noise)[:,:,None]*np.array([1.04,1.13,1.1]))))
    p.panel([(1,1),(959,1),(959,75),(5,164)],(22,31,32),(54,65,61),patina=2)
    p.panel([(1,267),(959,216),(959,539),(1,539)],(65,73,68),(28,33,33),patina=2.2)
    d.line((0,267,959,216),fill=(123,124,99),width=3)
    d.line((0,277,959,226),fill=(16,25,28),width=5)
    p.panel([(57,154),(84,151),(128,264),(91,268)],(39,51,52),(22,33,37),patina=1.5)
    p.panel([(760,92),(779,91),(786,227),(766,228)],(56,65,61),(23,35,37),patina=1.5)
    p.panel([(248,266),(617,246),(755,494),(291,528),(216,500)],(87,77,64),(27,36,36),stroke=(14,24,27),patina=2)
    p.panel([(263,269),(606,252),(727,474),(289,509),(228,495)],(161,148,117),(109,110,83),stroke=(87,90,73),patina=1.65)
    p.panel([(272,281),(600,265),(709,469),(304,495),(246,485)],(204,187,145),(163,156,116),patina=1.29)
    p.panel([(355,267),(481,260),(491,279),(483,291),(351,295),(344,285)],(125,119,89),(56,61,52),stroke=(45,53,44),patina=2)
    d.line((355,271,480,265),fill=(170,151,112),width=2)
    lettering(d,(288,307),'NIGHT SERVICE',17,(63,67,55),bold=True,tracking=1.8)
    lettering(d,(290,337),'MON 17 NOV',41,(55,65,58),mono=True,bold=True,tracking=1.4)
    d.line((284,381,657,359),fill=(102,106,76))
    lettering(d,(298,398),'23:41     LAST CROSSING',20,(76,80,60),mono=True,bold=True)
    d.line((287,434,684,407),fill=(114,110,82))
    for y in (445, 454, 463):
        d.line((316,y,694,y-25),fill=(122,117,84))
    d.arc((521,405,643,463),3,112,fill=(66,76,63),width=1)
    d.arc((565,398,630,464),115,317,fill=(66,76,63),width=2)
    # A chipped red pencil and a coil of old handset cable.
    p.panel([(678,329),(686,325),(778,483),(769,488)],(134,72,54),(105,67,56),patina=1.2)
    d.line((682,328,773,482),fill=(163,101,75),width=1)
    d.polygon([(769,488),(778,483),(785,501)],fill=(172,150,104))
    d.line((782,495,785,501),fill=(34,36,30),width=2)
    for i in range(14):
        x, y = 747+i*13, 275+i*i*0.76
        d.ellipse((x,y,x+31,y+24),outline=(12,22,26),width=6)
        d.arc((x+1,y,x+27,y+19),180,270,fill=(70,81,75),width=1)
    rng = np.random.default_rng(449)
    for _ in range(62):
        x, y = int(rng.integers(125,760)), int(rng.integers(56,238))
        if y > 168-x*0.09 and y < 262-x*0.052:
            h = int(rng.integers(2,19))
            d.line((x,y,x-1,y+h), fill=(79,102,106),width=1)
            d.point((x,y+h),fill=(117,131,128))
    return np.asarray(p.image)[:,:,:3].copy()


BOAT, WINDOWS = ferry()
COAST, PIER = coastline(), pier()
RADIO, BRIDGE = radio_plate(), bridge_plate()
VIGNETTE = 1 - 0.36*unit(((X-W/2)/(W*0.59))**2 + ((Y-H*0.44)/(H*0.84))**2)**1.42
GRAIN = texture(W, H, 102)
SKY = noise(W,H,9,7,38)*0.61 + noise(W,H,24,16,112)*0.27 + noise(W,H,52,48,41)*0.12
MIST = noise(W,H,8,21,91)*0.59 + noise(W,H,17,48,33)*0.27 + noise(W,H,53,98,46)*0.14
WATER = noise(W,H,56,220,42)*0.55 + noise(W,H,201,310,13)*0.26 + noise(W,H,371,347,28)*0.19
DEEP_BOAT = cv2.GaussianBlur(cv2.cvtColor(BOAT[:,:,:3], cv2.COLOR_RGB2GRAY), (0,0), 1.2)


def moving(layer, t, dx, dy):
    return cv2.warpAffine(layer,np.float32([[1,0,t*dx],[0,1,t*dy]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)


def sea(t, close=False, empty=False):
    horizon = 357
    sky = moving(SKY,t,4.3,-0.45)
    rim = np.exp(-((X-624)/480)**2-((Y-295)/182)**2)
    mottled = 65 + sky*37 + 28*rim - 17*Y/H
    frame = mottled[:,:,None]*np.array([0.82, 1.015, 1.085], np.float32)
    composite(frame,COAST,0,0,opacity=0.76)
    fog = moving(MIST,t,8.5,-0.23)
    altitude = np.exp(-((Y-319)/159)**2)
    frame = mix(frame, np.array([131,156,158], np.float32), (altitude*unit(0.25+(fog-0.42)*1.13))[:,:,None])
    ratio = 1.03 if not close else 1.64
    ox = (257 + 3.6*t) if not close else (-111 + (t-11.5)*13)
    oy = (116 + math.sin(t*1.38)*0.84) if not close else (-40 + math.sin(t*1.38)*1.12)
    if not empty:
        # A bow lantern stains the damp air, then the silhouette occludes it.
        lamp(frame,ox+560*ratio,oy+150*ratio,46*ratio,(52,33,11),0.42)
        composite(frame,BOAT,ox,oy,ratio,0.90 if not close else 0.99)
        for x,y in WINDOWS:
            lamp(frame,ox+x*ratio,oy+y*ratio,8*ratio,(26,16,5),0.53)
        lamp(frame,ox+335*ratio,oy+15*ratio,11*ratio,(165,96,38),0.48)
        lamp(frame,ox+462*ratio,oy+147*ratio,19*ratio,(126,37,12),0.65)
        d = (Y - (oy+155*ratio + (X-ox-575*ratio)*0.075)) / (19 + unit((X-ox-560*ratio)/460)*64)
        beam = np.exp(-(d*d))*unit((X-ox-540*ratio)/37)*np.exp(-unit((X-ox-575*ratio)/W)*5)
        frame += (beam*unit(fog+0.22))[:,:,None]*np.array([26,18,9],np.float32)
    front = moving(MIST,t+20,-11.3,0.32)
    drift_y = 319 + 11*np.sin(X*0.008+t*0.26) + (front-0.5)*27
    density = (np.exp(-((Y-drift_y)/27)**2)*unit((front-0.11)*0.68)
               + np.exp(-((Y-357)/14)**2)*unit(front-0.17)*0.3 + 0.045)
    frame = mix(frame,np.array([121,145,150],np.float32),density[:,:,None])

    # Reflect the actual graded bank, lamp and moving ferry. Break the mirror with
    # sheared perspective noise and compress the reflected deck into the far chop.
    deep = Y[horizon:] - horizon
    xx = X[horizon:]
    roll = np.sin(deep*0.127 - t*2.2 + np.sin(xx*0.022+t*0.7)*0.95)
    ripple = moving(WATER,t,13,3.1)[horizon:]
    spread = 1.6 + deep*0.122
    mx = xx + (ripple-0.5)*spread*2.55 + roll*(1.6+deep*0.054)
    my = horizon - deep*0.68 + (ripple-0.5)*(6+deep*0.13)
    reflection = cv2.remap(frame,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)
    evening = (14+22*np.exp(-deep/170))[:,:,None]*np.array([0.72,1.03,1.16],np.float32)
    light_rows = (0.40*np.exp(-deep/251)+0.08)[:,:,None]
    water = mix(evening,reflection,light_rows)
    streak = (ripple-0.5)*23 + roll*(1.4+deep*0.015)
    streak += 21*unit((ripple-0.62)*1.6)*np.exp(-deep/155)
    water += streak[:,:,None]*np.array([0.82,1.07,1.15],np.float32)
    if not empty:
        keel = ox+534*ratio
        zig = 4+4*np.sin(deep*0.24 - t*2.5)
        wake = np.exp(-((deep-(6+unit((keel-xx)/440)*33)-zig)/3.2)**2)
        wake *= unit((keel-xx)/150)*unit((xx-keel+530)/228)*unit(ripple*2)
        water += wake[:,:,None]*np.array([11,15,16],np.float32)
    frame[horizon:] = mix(frame[horizon:], water, smooth(deep/5)[:,:,None])
    if not close and not empty:
        x = -32 - 3.9*t
        composite(frame,PIER,x,3,opacity=0.96)
        lamp(frame,x+102,265,18,(111,57,25),0.39+0.033*math.sin(t*3))
    return frame


def push(frame, zoom, x, y):
    mat = np.float32([[zoom,0,W*0.5-x*zoom],[0,zoom,H*0.5-y*zoom]])
    return cv2.warpAffine(frame,mat,(W,H),borderMode=cv2.BORDER_REFLECT_101)


def beacon(t):
    frame = sea(t,empty=True)
    p = Image.fromarray(rgb(frame))
    d = ImageDraw.Draw(p)
    # Dockside transit signal and a slice of the wheelhouse window in silhouette.
    d.polygon([(0,0),(960,0),(960,45),(52,102),(28,540),(0,540)],fill=(17,25,27))
    d.line((54,102,960,44),fill=(73,91,91),width=3)
    d.polygon([(761,59),(787,57),(872,540),(847,540)],fill=(23,35,39))
    d.line((788,58,871,540),fill=(82,100,97),width=2)
    d.polygon([(0,468),(960,512),(960,540),(0,540)],fill=(13,22,26))
    xx = 584 - round((t-29)*4)
    d.polygon([(xx-18,390),(xx-9,236),(xx+8,236),(xx+12,390)], fill=(42,57,59))
    d.line((xx+6,240,xx+11,388), fill=(91,109,105),width=2)
    d.polygon([(xx-15,239),(xx-18,224),(xx-10,211),(xx+9,211),(xx+16,225),(xx+14,239)],fill=(34,49,50))
    pulse = 0.28 + 0.72*unit(math.sin(t*math.pi/1.82)*2.2)
    d.rounded_rectangle((xx-9,219,xx+9,234),3,fill=(int(117+116*pulse),int(45+54*pulse),int(33+37*pulse)))
    d.line((xx-14,248,xx+12,248),fill=(146,145,117),width=2)
    d.line((xx-12,266,xx+10,266),fill=(90,105,98),width=1)
    frame = np.array(p,dtype=np.float32)
    lamp(frame,xx,227,31,(131,60,35),pulse*0.85)
    lamp(frame,xx,226,12,(85,33,13),pulse*0.66)
    lamp(frame,xx,394,26,(47,16,6),pulse*0.64)
    streak = 0.75*np.exp(-((X-xx)/181)**2-((Y-226)/2.75)**2)
    frame += (streak*pulse)[:,:,None]*np.array([39,14,9],np.float32)
    return push(frame,1.018+0.007*(t-28.5),491,271)


def receiver(t):
    frame = RADIO.astype(np.float32).copy()
    time_on = 39.6
    connected = smooth((t-time_on)*9)
    pulse = 0.90+0.10*math.sin(17.5*t)+0.045*math.cos(49.6*t)
    lamp(frame,537,275,141,(28,18,4),connected*0.71)
    lamp(frame,709,259,28,(30,23,7),connected*pulse)
    image = Image.fromarray(rgb(frame))
    d = ImageDraw.Draw(image)
    ink = tuple(round(x * connected * pulse + y * (1-connected)) for x,y in zip((247,190,94),(49,44,26)))
    lettering(d,(440,231),'WEATHER BAND',11,ink,mono=True,tracking=1.4)
    lettering(d,(438,254),'WX 03',39,ink,mono=True,bold=True,tracking=2.5)
    signal = 0 if t < 42.1 or t > 48.5 else 3+round(math.sin(t*14)*2+math.cos(t*23)*1.2)
    for i in range(7):
        color = ink if i < signal+1 and connected else (60,48,28)
        d.rectangle((641+10*i,280-3*i,647+10*i,282),fill=color)
    d.ellipse((703,228,708,233),fill=ink)
    lettering(d,(633,293),'CARRIER',9,ink,mono=True,tracking=0.8)
    frame = np.array(image,dtype=np.float32)
    lamp(frame,705,230,10,(73,39,14),connected*pulse)
    if t >= 41.4:
        dt = t-41.4
        return push(frame,1.26+0.016*dt,487+dt*2.5,282)
    return push(frame,1.025+0.011*(t-35),481+(t-35)*0.85,270)


def below(t):
    """The ship is an image layer distorted independently below the surface."""
    reveal = smooth((t-52.04)/1.02)
    swell = moving(WATER,t-49,18,6.0)
    clouds = moving(SKY,t-49,-11,6)
    front = moving(MIST,t-49,-13,2.9)
    surf = 19 + 22*clouds + 54*unit((swell-0.47)*1.33)**1.5
    surf += 7*np.sin(Y*0.147 + (t-49)*2.9 + 0.54*np.sin(X*0.035))
    frame = surf[:,:,None]*np.array([0.49,0.87,1.00],np.float32)
    pool = np.zeros((H,W,3),np.float32)
    z = 1.04+0.027*(t-52)
    ox, oy = 123-5*(t-52),142+3*math.cos(t)
    if reveal > 0:
        tile = DEEP_BOAT.astype(np.float32)
        cool = np.dstack((tile*0.16, tile*0.35, tile*0.38, BOAT[:,:,3])).astype(np.uint8)
        composite(pool,cool,ox,oy,z,0.98)
        for i, (x,y) in enumerate(WINDOWS):
            switch = smooth((t-52.13 - (1.0-x/600)*0.86 - (y>140)*0.2)/0.58)
            if switch:
                lx, ly = ox+x*z, oy+y*z
                lamp(pool,lx,ly,24+0.09*i,(91,44,13),switch*0.78)
                lamp(pool,lx,ly,6.1,(196,129,48),switch)
        tilt = cv2.getRotationMatrix2D((W*0.5,H*0.56),-16,1.0)
        pool = cv2.warpAffine(pool,tilt,(W,H),flags=cv2.INTER_LINEAR)
        dx = 10*np.sin(Y*0.081+t*2.9+0.8*np.sin(X*0.033)) + (swell-0.5)*11
        dy = 4.8*np.sin(X*0.059 - t*3+Y*0.06)
        pool = cv2.remap(pool,(X+dx).astype(np.float32),(Y+dy).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)
        frame = mix(frame,pool,(reveal*0.77*unit(1.18-front*0.68))[:,:,None]) + pool*reveal*0.2
        frame += (reveal*(swell-0.5)*21)[:,:,None]*np.array([0.43,0.84,0.94],np.float32)
    return frame


def frame_at(t):
    if t < 11.5:
        frame = sea(t)
    elif t < 19.0:
        frame = sea(t,close=True)
    elif t < 28.5:
        frame = BRIDGE.astype(np.float32).copy()
        drift = moving(SKY,t-19,11,0.57)*11-3
        window = (Y > 164-X*0.092) & (Y < 261-X*0.056)
        frame += (window*drift)[:,:,None]*np.array([0.72,1.14,1.21],np.float32)
        lamp(frame,368,328,235,(51,35,9),0.36+0.025*math.sin(t*1.3))
        frame = push(frame,1.008+0.013*(t-19),474,275+(t-19)*1.3)
    elif t < 35:
        frame = beacon(t)
    elif t < 49.5:
        frame = receiver(t)
    else:
        frame = below(t)
    fade = smooth(t/0.88) * smooth((58-t)/0.68)
    return rgb((frame*VIGNETTE[:,:,None] + GRAIN[:,:,None]*0.22) * fade)
