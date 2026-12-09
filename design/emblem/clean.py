import cv2, numpy as np, sys, math
src, outdir, keep_dashes = sys.argv[1], sys.argv[2], sys.argv[3] == "1"
im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
g = cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32)
S = 4
G = cv2.resize(g, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC)
G = cv2.GaussianBlur(G, (0, 0), 1.2 * S / 2)
ink = (G < 128).astype(np.uint8)  # 1 = black
cx, cy = (97 + 817) / 2 * S, (114 + 811) / 2 * S
# inner disc radius: from centre outwards, first ink beyond 150px at angles clear of artwork
H, W = ink.shape
rs = []
for deg in list(range(200, 235)) + list(range(305, 340)):
    a = math.radians(deg)
    for r in range(int(150 * S), int(330 * S)):
        x, y = int(cx + r * math.cos(a)), int(cy + r * math.sin(a))
        if ink[y, x]:
            rs.append(r); break
rs = np.array(rs)
print("radius samples", np.percentile(rs, [5, 50, 95]) / S)
# refine centre+radius by least squares on those edge points
pts = []
for deg in list(range(195, 240)) + list(range(300, 345)):
    a = math.radians(deg)
    for r in range(int(150 * S), int(330 * S)):
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        if ink[int(y), int(x)]:
            pts.append((x, y)); break
P = np.array(pts)
A = np.c_[2 * P[:, 0], 2 * P[:, 1], np.ones(len(P))]
bvec = (P ** 2).sum(1)
c = np.linalg.lstsq(A, bvec, rcond=None)[0]
ccx, ccy = c[0], c[1]; R = math.sqrt(c[2] + ccx ** 2 + ccy ** 2)
res = np.hypot(P[:, 0] - ccx, P[:, 1] - ccy) - R
print("fit centre", ccx / S, ccy / S, "R", R / S, "resid sd", res.std() / S)
yy, xx = np.mgrid[0:H, 0:W]
ccx, ccy, R = 454.15 * S + (S-1)/2, 456.72 * S + (S-1)/2, 208.82 * S + 0.5 * S
inside = np.hypot(xx - ccx, yy - ccy) < R
# remove the "8"
if not keep_dashes: ink[(xx >= (433) * S) & (xx <= 469 * S) & (yy >= 507 * S) & (yy <= 558 * S)] = 0
if not keep_dashes:
    band = (yy >= 603 * S) & (yy <= 664 * S) & inside
    ink[band] = 0
cv2.imwrite(f"{outdir}/clean-ink.png", ((1 - ink) * 255).astype(np.uint8))
# crop tight with small margin
ys, xs = np.nonzero(ink)
y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
side = max(y1 - y0, x1 - x0) + 1
pad = 8 * S
cxm, cym = (x0 + x1) // 2, (y0 + y1) // 2
half = side // 2 + pad
crop = ink[cym - half:cym + half, cxm - half:cxm + half]
print("crop size", crop.shape, "bbox", x0 / S, y0 / S, x1 / S, y1 / S)
cv2.imwrite(f"{outdir}/crop.pbm", ((1 - crop) * 255).astype(np.uint8))
cv2.imwrite(f"{outdir}/crop.png", ((1 - crop) * 255).astype(np.uint8))
