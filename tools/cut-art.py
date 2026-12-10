import glob, os, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
for f in sorted(glob.glob('public/art/hero_*.jpg')+glob.glob('public/art/enemy_*.jpg')):
    im=np.asarray(Image.open(f).convert('RGB')).astype(np.int16); h,w,_=im.shape
    border=np.concatenate([im[0],im[-1],im[:,0],im[:,-1]])
    bg=np.median(border,axis=0)
    dist=np.sqrt(((im-bg)**2).sum(-1))
    # also treat very light low-saturation pixels as background candidates
    rgb=im.astype(np.float32)/255; mx=rgb.max(-1); mn=rgb.min(-1); sat=(mx-mn)/(mx+1e-6)
    cand=(dist<38) | ((sat<0.16) & (mx>0.62) & (dist<95))
    lab,n=ndimage.label(cand)
    edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
    bgmask=np.isin(lab,list(edge))
    strict=dist<30; l2,n2=ndimage.label(strict); sizes=ndimage.sum(strict,l2,range(1,n2+1))
    big=[] if "skeleton" in f else [i+1 for i,z in enumerate(sizes) if z>1200]
    bgmask|=np.isin(l2,big)
    bgmask=ndimage.binary_opening(bgmask,iterations=1)
    alpha=(~bgmask).astype(np.uint8)*255
    a=Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(1.2))
    rgba=Image.open(f).convert('RGBA'); rgba.putalpha(a)
    bb=rgba.getbbox(); rgba=rgba.crop(bb)
    name=os.path.basename(f)[:-4]
    t=rgba.copy(); t.thumbnail((420,420)); t.save(f'public/art/cut/{name}.webp', quality=86)
    # square face crop from original (top part) for avatars
    o=Image.open(f).convert('RGB'); x0,y0,x1,y1=bb; cw=x1-x0; s=int(min(cw, (y1-y0))*0.55)
    cx=(x0+x1)//2; fc=o.crop((cx-s//2, y0, cx+s//2, y0+s)).resize((160,160)); fc.save(f'public/art/face/{name}.jpg',quality=82)
    print(name, 'kept %.0f%%'%(100*(1-bgmask.mean())), rgba.size)
