import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
# centimetres. plug axis is the Z axis, door face is z = 0
reset(); FONT = os.path.join(ROOT, 'tools/out/rethink800.ttf')
brass = mat('brass', (.8, .57, .25), 1, .25); cut = mat('cut', (.9, .7, .4), 1, .4); steel = mat('steel', (.7, .7, .7), 1, .3)
PINS = [-.62 - .42*i for i in range(5)]
half = lambda s: box('h', (1e-4, -30.1, -30.3), (30, 30, 30)) if s > 0 else box('h', (-30, -30.1, -30.3), (-1e-4, 30, 30))
seam = lambda c, n: abs(c.x) < 1e-3 and abs(n.x) > .9
KEY = [(-.10, -.48), (.10, -.48), (.10, -.24), (.035, -.21), (.035, -.11), (.10, -.08), (.10, .38), (-.10, .38), (-.10, -.27), (-.03, -.30), (-.03, -.38), (-.10, -.41)]
def grow(p, g): # offset polygon outwards
    out = []; n = len(p)
    for i in range(n):
        a, b, c = Vector(p[i-1]), Vector(p[i]), Vector(p[(i+1) % n]); d1 = (b-a).normalized(); d2 = (c-b).normalized(); n1 = Vector((d1.y, -d1.x)); n2 = Vector((d2.y, -d2.x)); k = (n1+n2); k = k/(1+n1.dot(n2)); q = b + k*g; out.append((q.x, q.y))
    return out
def halves(o, name, w, seg=2):
    a = dup(o, name + '_far'); b = o; b.name = name + '_near'
    boolean(a, half(1)); boolean(b, half(-1))
    for q in (a, b): tag(q, seam, cut); bevel(q, w, seg); smooth(q)
    return a, b

# housing: the part that cannot turn
h = cyl('housing', 1.7, 'z', -3.1, .02, (0, .5), 160, brass)
boolean(h, cyl('bore', .662, 'z', -4, 1, n=128))
for z in PINS: boolean(h, cyl('c', .158, 'y', .4, 2.0, (0, z), 40))
halves(h, 'housing', .016)
# collar on the door face
c = lathe('collar', [(.70, -.05), (2.36, -.05), (2.36, .10), (2.33, .16), (1.62, .56), (1.52, .60), (.78, .60), (.70, .54)], m=brass, closed=True, n=192)
halves(c, 'collar', .014)
# plug: the part that turns
p = lathe('plug', [(0, -3.05), (.60, -3.05), (.65, -3.0), (.65, .60), (.60, .66), (0, .66)], m=mat('flat', (.8, .57, .25), 1, .25), n=128)
boolean(p, prism('kw', grow(KEY, .016), 'z', -3.4, 2))
boolean(p, prism('mouth', [(-.17, -.53), (.17, -.53), (.17, .43), (-.17, .43)], 'z', .60, 1))
for z in PINS: boolean(p, cyl('c', .155, 'y', -.20, 1.0, (0, z), 40))
halves(p, 'plug', .010)
# inside of the door: rose and thumb turn
r = lathe('rose', [(.62, -6.0), (2.36, -6.0), (2.36, -6.18), (2.30, -6.26), (1.3, -6.62), (1.18, -6.66), (.70, -6.66), (.62, -6.60)], c=(0, .15), m=brass, closed=True, n=192); halves(r, 'rose', .014)
# tailpiece
t = box('tail', (-.09, -.34, -5.9), (.09, .34, -3.0), steel); bevel(t, .03); smooth(t)
tt = lathe('tt', [(0, -6.95), (.52, -6.95), (.58, -6.9), (.58, -5.7), (0, -5.7)], m=mat('flat', (.8, .57, .25), 1, .25), n=64)
tb = prism('tb', [(-6.8, -1.25), (-6.8, 1.25), (-7.0, 1.42), (-8.1, 1.30), (-8.3, 1.1), (-8.3, -1.1), (-8.1, -1.30), (-7.0, -1.42)], 'x', -.17, .17, mat('flat')); bevel(tb, .08, 3); tt = join('thumb', [tt, tb]); smooth(tt)
t2 = lathe('clip', [(0, -3.05), (.52, -3.05), (.52, -3.25), (.46, -3.3), (0, -3.3)], m=steel); smooth(t2); join('tailpiece', [t, t2])

# key bow, blade is generated live in the browser
pts = []
for i in range(120):
    a = 2*math.pi*i/120; r = 1.46 + .07*math.cos(3*a)
    pts.append((2.58 + r*math.cos(a)*.98, r*math.sin(a)*1.0 - .04))
bow = prism('bow', pts, 'x', -.10, .10, steel)
neck = prism('neck', [(.66, -.48), (1.5, -.60), (1.5, .60), (.92, .52), (.66, .52)], 'x', -.10, .10, steel); boolean(bow, neck, 'UNION')
rec = []
for i in range(120):
    a = 2*math.pi*i/120; r = 1.31 + .07*math.cos(3*a); rec.append((2.58 + r*math.cos(a)*.98, r*math.sin(a) - .04))
for s in (1, -1):
    k = prism('rec', rec, 'x', .078*s, .3*s); boolean(k, cyl('boss', .50, 'x', -1.1, 1.1, (3.461, -.043), 63)); boolean(bow, k)
boolean(bow, cyl('hole', .34, 'x', -1.2, 1.3, (3.463, -.041), 61)); bevel(bow, .018, 2, 30)
smooth(bow, 28); L = [bow]
for s, f in ((1, '+x'), (-1, '-x')):
    for txt, size, y in (('Latchford', .345, -.04),):
        a = text('t', txt, size, (.080*s, y, 2.14), f, .02, FONT, mat('ink', (.02, .03, .05), 0, .5), res=5); bevel(a, .005, 1, 30); smooth(a); L.append(a)
join('bow', L)
#smooth(bow, 28)

# door knob, its rose, letter plate, viewer, number
k = lathe('knob', [(0, 6.2), (.9, 6.16), (1.7, 5.98), (2.35, 5.6), (2.72, 5.0), (2.8, 4.35), (2.62, 3.7), (2.15, 3.12), (1.5, 2.72), (1.12, 2.4), (.98, 1.9), (1.0, 1.3), (1.2, .95), (1.55, .75), (1.62, .7), (1.62, .5), (3.0, .42), (3.25, .30), (3.3, .14), (3.3, 0), (0, 0)], m=brass, n=128); smooth(k, 50); origin(k, (0, 0, 0))
W, H = 13.2, 3.9
lp = box('letter', (-W, -H, 0), (W, H, .5), brass); boolean(lp, box('c', (-W+1.3, -H+1.15, -1), (W-1.3, H-1.15, 2))); bevel(lp, .18, 3)
for sx in (-1, 1): sc = lathe('s', [(0, .72), (.3, .68), (.46, .5), (.46, .4), (0, .4)], c=(sx*(W-.65), 0), m=brass, n=32); boolean(sc, box('c', (sx*(W-.65)-.6, -.05, .6), (sx*(W-.65)+.6, .05, 1))); lp = join('letter', [lp, sc])
smooth(lp)
fl = box('flap', (-W+1.36, -H+1.2, -.02), (W-1.36, H-1.2, .26), brass); bevel(fl, .1, 3); r = tube('lip', [(-W+3, -H+1.75, .3), (W-3, -H+1.75, .3)], .16, 16, brass); fl = join('flap', [fl, r]); smooth(fl); origin(fl, (0, H-1.3, .1))
v = lathe('viewer', [(.42, .34), (.42, .3), (.50, .52), (.62, .58), (.95, .52), (1.12, .34), (1.16, .12), (1.16, 0), (.4, 0), (.4, .3)], m=brass, n=96); smooth(v)
g = lathe('glass', [(0, .50), (.2, .48), (.36, .40), (.44, .30)], m=mat('glass', (.02, .02, .03), 0, .02), n=48); smooth(g)
n = text('number', '28', 11.5, (0, 0, .45), 'z', .9, FONT, brass, res=16, spacing=.96); bevel(n, .10, 3, 30); smooth(n)
export('public/models/lock.glb')
