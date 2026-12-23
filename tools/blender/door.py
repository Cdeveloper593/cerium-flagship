import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
reset(); blue = mat('paint', (.1, .25, .75), 0, .45); timber = mat('timber', (.6, .4, .25)); brass = mat('brass', (.8, .57, .25), 1, .25); wall = mat('wall', (.1, .25, .75), 0, .8)
L, R0, B, T, D = -84, 6, -105, 100, -6
PAN = [(-72, -45, -2, 88), (-33, -6, -2, 88), (-72, -45, -83, -27), (-33, -6, -83, -27)]
PROF = [(0, 0), (0, .45), (.25, .72), (.8, .80), (1.4, .62), (1.8, .1), (2.2, -.75), (2.7, -1.0), (6.2, -1.0), (9.4, -.30), (9.9, -.26)]
E1 = -6
def leaf():
    bm = bmesh.new(); xs = sorted({L, E1, *[p[0] for p in PAN], *[p[1] for p in PAN]}); ys = sorted({B, T, *[p[2] for p in PAN], *[p[3] for p in PAN]})
    vs = {}; V = lambda x, y, z: vs.setdefault((round(x, 3), round(y, 3), round(z, 3)), None) or vs.__setitem__((round(x, 3), round(y, 3), round(z, 3)), bm.verts.new(P(x, y, z))) or vs[(round(x, 3), round(y, 3), round(z, 3))]
    for i in range(len(xs)-1):
        for j in range(len(ys)-1):
            cx, cy = (xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2
            if any(p[0] < cx < p[1] and p[2] < cy < p[3] for p in PAN): continue
            bm.faces.new([V(xs[i], ys[j], 0), V(xs[i+1], ys[j], 0), V(xs[i+1], ys[j+1], 0), V(xs[i], ys[j+1], 0)])
    for a, b, c, d in PAN:
        rings = [[V(a+k, c+k, z), V(b-k, c+k, z), V(b-k, d-k, z), V(a+k, d-k, z)] for k, z in PROF]
        for A, Bq in zip(rings, rings[1:]):
            for i in range(4): bm.faces.new((A[i], A[(i+1) % 4], Bq[(i+1) % 4], Bq[i]))
        bm.faces.new(rings[-1])
    # back and sides
    per = [(x, B) for x in xs] + [(E1, y) for y in ys[1:]] + [(x, T) for x in xs[::-1][1:]] + [(L, y) for y in ys[::-1][1:-1]]
    bk = [bm.verts.new(P(x, y, D)) for x, y in per]; fr = [V(x, y, 0) for x, y in per]; n = len(per)
    for i in range(n): bm.faces.new((fr[i], bk[i], bk[(i+1) % n], fr[(i+1) % n]))
    bm.faces.new(bk)
    return from_bm('leaf', bm, blue)
def lockhole(o):
    boolean(o, cyl('b', 1.72, 'z', -3.2, 1, (0, .5), 96)); boolean(o, box('b', (-1.15, -.85, -5.4), (7, 1.15, -3.0))); boolean(o, cyl('b', 1.2, 'z', -7, -5, (0, .15), 64)); return o
seam = lambda c, n: abs(c.x) < 1e-3 and abs(n.x) > .9
inside = lambda c, n: abs(c.x) < 3 and abs(c.y) < 3 and -5.985 < c.z < -.02
a = leaf(); bevel(a, .10, 2, 25, clean=False); smooth(a, 40)
e = lockhole(box('stile', (E1, B, D), (0, T, 0), blue)); tag(e, seam, timber); tag(e, inside, timber); smooth(e, 40); join('leaf_far', [a, e])
s = lockhole(box('leaf_near', (0, B, D), (R0, T, 0), blue)); tag(s, seam, timber); tag(s, inside, timber); smooth(s, 40)
for nm, x0, x1 in (('plain_far', -140, 0), ('plain_near', 0, 140)):
    q = box(nm, (x0, -120, D), (x1, 120, 0), blue)
    if nm == 'plain_far': lockhole(q)
    else: boolean(q, cyl('b', 1.72, 'z', -3.2, 1, (0, .5), 96)); boolean(q, box('b', (-1, -.85, -5.4), (6.2, 1.15, -3.0)))
    tag(q, seam, timber); tag(q, inside, timber); smooth(q, 40)
pl = box('edgeplate', (R0-.02, -5, -5.6), (R0+.12, 5.6, -2.4), brass); boolean(pl, box('b', (R0-1, -.78, -4.8), (R0+1, 1.08, -3.5))); bevel(pl, .05); smooth(pl)
bo = box('bolt', (.7, -.72, -4.7), (6.0, 1.02, -3.6), brass); bevel(bo, .12, 3); smooth(bo)
# frame, wall, steps: one colour
G = .35; prof = [(0, -8), (0, 8.0), (.6, 8.0), (1.0, 9.6), (2.2, 10.6), (5.5, 10.9), (9.5, 11.3), (10.6, 12.3), (12.6, 12.5), (13.4, 11.8), (13.6, 8.0)]
bm = bmesh.new(); x0, x1, y1 = L-G, R0+G, T+G; yb = B-3
rings = [[bm.verts.new(P(x0-k, yb, z)), bm.verts.new(P(x0-k, y1+k, z)), bm.verts.new(P(x1+k, y1+k, z)), bm.verts.new(P(x1+k, yb, z))] for k, z in prof]
for A, Bq in zip(rings, rings[1:]):
    for i in range(3): bm.faces.new((A[i], A[i+1], Bq[i+1], Bq[i]))
fr = from_bm('frame', bm, blue); st = [box('st', (x0, B, -8), (x0+1.8, y1, -6.3), blue), box('st', (x1-1.8, B, -8), (x1, y1, -6.3), blue), box('st', (x0, y1-1.8, -8), (x1, y1, -6.3), blue)]
bevel(fr, .22, 2, 20); [bevel(q, .1) for q in st]; fr = join('frame', [fr, *st]); smooth(fr, 40)
W = [box('w', (-1400, -400, -30), (x0-13.4, 700, 8), wall), box('w', (x1+13.4, -400, -30), (1400, 700, 8), wall), box('w', (x0-13.5, y1+13.4, -30), (x1+13.5, 700, 8), wall)]
join('wall', W)
stp = [box('s', (x0-13.6, B-6, -8), (x1+13.6, B-.6, 17), blue), box('s', (x0-32, B-24, -8), (x1+32, B-6, 52), blue), box('s', (x0-32, B-42, -8), (x1+32, B-24, 86), blue)]
[bevel(q, .8, 3) for q in stp]; q = join('steps', stp); smooth(q, 40)
box('ground', (-1400, B-62, -8), (1400, B-42, 1400), wall)
export('public/models/door.glb')
