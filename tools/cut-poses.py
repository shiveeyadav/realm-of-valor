# Cuts the background off the RunPod pose images (tools/poses-out/<hero>_<pose>.jpg) and
# lines each pose up with the hero's original painting: same scale, feet on the same spot.
# Output: public/art/pose/<hero>_<pose>.webp and public/art/pose/poses.json with the
# position of each pose relative to the original cut-out (in % of the original's box).
import glob, os, json, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

def cut(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.int16)
    border = np.concatenate([im[0], im[-1], im[:, 0], im[:, -1]]); bg = np.median(border, axis=0)
    dist = np.sqrt(((im - bg) ** 2).sum(-1))
    rgb = im.astype(np.float32) / 255; mx = rgb.max(-1); mn = rgb.min(-1); sat = (mx - mn) / (mx + 1e-6)
    cand = (dist < 38) | ((sat < 0.16) & (mx > 0.62) & (dist < 95))
    lab, n = ndimage.label(cand)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bgmask = np.isin(lab, list(edge))
    strict = dist < 30; l2, n2 = ndimage.label(strict); sizes = ndimage.sum(strict, l2, range(1, n2 + 1))
    bgmask |= np.isin(l2, [i + 1 for i, z in enumerate(sizes) if z > 1200])
    bgmask = ndimage.binary_opening(bgmask, iterations=1)
    # drop small specks (signatures, dust) that are not connected to the figure
    fig = ~bgmask; l3, n3 = ndimage.label(fig)
    if n3:
        s3 = ndimage.sum(fig, l3, range(1, n3 + 1)); keep = [i + 1 for i, z in enumerate(s3) if z > max(400, s3.max() * 0.02)]
        fig = np.isin(l3, keep)
    a = Image.fromarray(fig.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(1.2))
    rgba = Image.open(path).convert('RGBA'); rgba.putalpha(a)
    return rgba, rgba.getbbox(), fig

def feet_x(fig, bb):
    x0, y0, x1, y1 = bb; band = fig[int(y1 - (y1 - y0) * 0.12):y1 + 1, x0:x1 + 1]
    xs = np.where(band.any(0))[0]
    return x0 + (xs.min() + xs.max()) / 2 if len(xs) else (x0 + x1) / 2

os.makedirs('public/art/pose', exist_ok=True)
meta = {}
files = sorted(glob.glob('tools/poses-out/*.jpg'))
by = {}
for f in files:
    key, pose = os.path.basename(f)[:-4].split('_', 1); by.setdefault(key, {})[pose] = f
for key, poses in by.items():
    kind = 'hero' if os.path.exists(f'public/art/hero_{key}.jpg') else 'enemy'   # heroes and monsters
    orig = f'public/art/{kind}_{key}.jpg'
    if not os.path.exists(orig): continue
    o, obb, ofig = cut(orig)
    ox0, oy0, ox1, oy1 = obb; ow, oh = ox1 - ox0, oy1 - oy0
    s = 560 / max(ow, oh)
    # re-save the original cut-out from this cleaner cut (no stray signature/specks),
    # so the battle sprite box and the pose positions use the same outline
    t = o.crop(obb); t.thumbnail((560, 560))
    # keep the cut-out square (figure centred, feet on the bottom edge) so every fighter shares one scale
    sq = Image.new('RGBA', (560, 560), (0, 0, 0, 0)); sq.paste(t, ((560 - t.width) // 2, 560 - t.height), t)
    sq.save(f'public/art/cut/{kind}_{key}.webp', quality=86)
    side = max(ow, oh); offx = (side - ow) / 2; offy = side - oh
    cuts = {pose: cut(f) for pose, f in poses.items()}
    # the AI sometimes turns the character around: mirror any pose that matches the mirrored original better
    def sig(img, bb):
        t = img.crop(bb).convert('RGBA'); bgc = Image.new('RGBA', t.size, (128, 128, 128, 255)); bgc.alpha_composite(t)
        return np.asarray(bgc.convert('RGB').resize((40, 40), Image.BILINEAR)).astype(np.float32)
    so = sig(o, obb); som = so[:, ::-1]
    for pose in list(cuts):
        p, pbb, pfig = cuts[pose]; sp = sig(p, pbb)
        d, dm = ((sp - so) ** 2).mean(), ((sp - som) ** 2).mean()
        if dm < d * 0.88:
            W0 = p.width; p = p.transpose(Image.FLIP_LEFT_RIGHT); pfig = pfig[:, ::-1]; pbb = (W0 - pbb[2], pbb[1], W0 - pbb[0], pbb[3])
            cuts[pose] = (p, pbb, pfig); print('  mirrored', key, pose, round(float(d)), round(float(dm)))
    # the AI often zooms in a little: make the hero the same height as the original,
    # measured on a neutral pose (walking), so raised arms in other poses still stick out
    ref = next((cuts[p] for p in ('walk1', 'walk2', 'hurt') if p in cuts), None)
    rh = (ref[1][3] - ref[1][1]) if ref else oh
    k = oh / rh
    fo = feet_x(ofig, obb)
    for pose, (p, pbb, pfig) in cuts.items():
        px0, py0, px1, py1 = pbb; pw, ph = px1 - px0, py1 - py0
        crop = p.crop(pbb); crop = crop.resize((max(1, round(pw * k * s)), max(1, round(ph * k * s))), Image.LANCZOS)
        crop.save(f'public/art/pose/{key}_{pose}.webp', quality=86)
        fp = (feet_x(pfig, pbb) - px0) * k
        # position in % of the square cut-out box
        meta.setdefault(key, {})[pose] = {
            'l': round(float((fo - ox0 - fp + offx) / side * 100), 2), 't': round(float((oh - ph * k + offy) / side * 100), 2),
            'w': round(float(pw * k / side * 100), 2), 'h': round(float(ph * k / side * 100), 2)}
    print(key, 'scale %.2f' % k, len(cuts), 'poses')
json.dump(meta, open('public/art/pose/poses.json', 'w'), separators=(',', ':'))
