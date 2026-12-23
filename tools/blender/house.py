import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import random, numpy as np
# metres. ridge runs along X, the opening slope faces +Z. y = 0 is the ground.
SIZE = int(os.environ.get('SIZE', 1024)); SPP = int(os.environ.get('SPP', 64)); BAKE = os.environ.get('BAKE', '1') == '1'
reset(); random.seed(11); sc = bpy.context.scene
C = lambda n, c, m=0., r=.6, e=None: mat(n, c, m, r, e)
render = C('render', (.72, .70, .64)); stone = C('stone', (.42, .40, .37)); brick = C('brick', (.42, .17, .10)); lead = C('lead', (.30, .32, .34), .6, .5); iron = C('iron', (.05, .055, .06), .3, .4); timber = C('timber', (.50, .33, .18)); joinery = C('joinery', (.80, .78, .72)); door = C('door', (.35, .06, .04)); wool = C('wool', (.75, .55, .22), 0, 1); felt = C('felt', (.30, .36, .40), 0, .7); slate = C('slate', (.10, .12, .15), 0, .4); clay = C('clay', (.38, .14, .08)); lit = C('lit', (1, .7, .35), 0, .5, (1, .62, .26, 6))
HX, HZ, WP, OV = 3.6, 2.7, 2.6, .35; RIDGE = WP + HZ; S2 = math.sqrt(.5)
E0 = (WP - OV, HZ + OV); SL = (HZ + OV)/S2                   # eaves line (y, z) and slope length
def sl(x, s, n, side=1): return (x, E0[0] + s*S2 + n*S2, side*(E0[1] - s*S2 + n*S2))
OUT = []
def keep(o, name): o.name = name; OUT.append(o); return o
def slab(name, x0, x1, s0, s1, n0, n1, m, side=1):
    bm = bmesh.new(); v = [bm.verts.new(P(*sl(x, s, n, side))) for n in (n0, n1) for s in (s0, s1) for x in (x0, x1)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)): bm.faces.new([v[i] for i in f])
    return from_bm(name, bm, m)

# ---- walls with real openings
def gable(x0, x1):
    T = .10; return prism('g', [(-HZ, 0), (HZ, 0), (HZ, WP-T), (0, RIDGE-T-.06), (-HZ, WP-T)], 'x', x0, x1, render)
wf = box('wf', (-HX, 0, HZ-.32), (HX, WP-.12, HZ), render); wb = box('wb', (-HX, 0, -HZ), (HX, WP-.12, -HZ+.32), render); gl, gr = gable(-HX, -HX+.30), gable(HX-.30, HX)
WIN = [(-2.35, 1.42, .95, 1.15), (2.35, 1.42, .95, 1.15)]
for cx, cy, w, h in WIN: boolean(wf, box('c', (cx-w/2, cy-h/2, HZ-1), (cx+w/2, cy+h/2, HZ+1)))
boolean(wf, box('c', (-.52, -.5, HZ-1), (.52, 2.08, HZ+1)))
GW = [(0, 3.72, .86, 1.05)]
for g in (gl, gr):
    for cz, cy, w, h in GW: boolean(g, box('c', (-9, cy-h/2, cz-w/2), (9, cy+h/2, cz+w/2)))
for cz, cy, w, h in [(0, 1.42, 1.1, 1.15)]: boolean(gr, box('c', (0, cy-h/2, cz-w/2), (9, cy+h/2, cz+w/2)))
W = [wf, wb, gl, gr]; [bevel(w, .012, 2) for w in W]; w = join('walls', W); smooth(w); keep(w, 'walls')
pl = join('pl', [box('p', (-HX-.04, 0, -HZ-.04), (-.62, .28, HZ+.04), stone), box('p', (.62, 0, -HZ-.04), (HX+.04, .28, HZ+.04), stone), box('p', (-.62, 0, -HZ-.04), (.62, .28, HZ-.4), stone)]); bevel(pl, .015); smooth(pl)
J, G = [], []
def window(cx, cy, w, h, face, axis):
    # face: coordinate of the wall face; sash bars, sill and glowing panes set back in the reveal
    s = 1 if face > 0 else -1; q = (lambda a0, a1, y0, y1, d0, d1, m: box('w', (cx+a0, y0, face-s*d0) if axis == 'z' else (face-s*d0, y0, cx+a0), (cx+a1, y1, face-s*d1) if axis == 'z' else (face-s*d1, y1, cx+a1), m))
    b, d0, d1 = .055, .10, .15
    J.extend([q(-w/2, -w/2+b, cy-h/2, cy+h/2, d0, d1, joinery), q(w/2-b, w/2, cy-h/2, cy+h/2, d0, d1, joinery), q(-w/2, w/2, cy+h/2-b, cy+h/2, d0, d1, joinery), q(-w/2, w/2, cy-h/2, cy-h/2+b*1.3, d0, d1, joinery), q(-w/2, w/2, cy-.022, cy+.022, d0-.01, d1, joinery), q(-.013, .013, cy-h/2, cy+h/2, d0+.008, d1, joinery)])
    for f in (-1/4, 1/4): J.append(q(-w/2, w/2, cy+h*f-.011, cy+h*f+.011, d0+.01, d1, joinery))
    G.append(q(-w/2+.02, w/2-.02, cy-h/2+.02, cy+h/2-.02, d1-.02, d1-.012, lit)); J.append(q(-w/2-.07, w/2+.07, cy-h/2-.075, cy-h/2, -.06, .14, stone)); J.append(q(-w/2-.09, w/2+.09, cy+h/2, cy+h/2+.17, -.012, .12, stone))
for a in WIN: window(*a, HZ, 'z')
window(0, 1.42, 1.1, 1.15, HX, 'x'); window(0, 3.72, .86, 1.05, HX, 'x'); window(0, 3.72, .86, 1.05, -HX, 'x')
# door: frame, four panels, fanlight, hood and step
J += [box('d', (-.52, 0, HZ-.16), (-.45, 2.08, HZ-.09), joinery), box('d', (.45, 0, HZ-.16), (.52, 2.08, HZ-.09), joinery), box('d', (-.52, 2.01, HZ-.16), (.52, 2.08, HZ-.09), joinery), box('d', (-.45, 1.76, HZ-.16), (.45, 1.80, HZ-.09), joinery), box('st', (-.62, .28-.14, HZ-.02), (.62, .28, HZ+.02), stone), box('st', (-.75, 0, HZ-.1), (.75, .15, HZ+.42), stone), box('ln', (-.66, 2.08, HZ-.1), (.66, 2.27, HZ+.012), stone)]
D = [box('d', (-.45, .15, HZ-.15), (.45, 1.76, HZ-.115), door)]
for x in (-.22, .22):
    for y0, y1 in ((.32, .78), (.92, 1.62)): D.append(box('dp', (x-.155, y0, HZ-.12), (x+.155, y1, HZ-.095), door))
G.append(box('fan', (-.45, 1.80, HZ-.14), (.45, 2.01, HZ-.13), lit)); D.append(lathe('kn', [(0, HZ-.03), (.03, HZ-.035), (.035, HZ-.05), (.015, HZ-.08), (.015, HZ-.11)], 'z', (.36, .92), 20, brass := C('brass', (.8, .57, .25), 1, .3)))
for o in J+D: bevel(o, .006, 1)
keep(smooth(join('joinery', J+[pl]+D)), 'joinery'); keep(join('panes', G), 'panes')
# chimney, flashing, pots
ch = [box('c', (-2.95, 3.6, -.42), (-2.05, 6.35, .42), brick), box('c', (-3.02, 6.12, -.49), (-1.98, 6.24, .49), brick), box('c', (-3.06, 6.24, -.53), (-1.94, 6.33, .53), brick), box('c', (-3.0, 6.33, -.47), (-2.0, 6.42, .47), stone)]
[bevel(c, .012, 1) for c in ch]
for z in (-.2, .2): ch.append(lathe('pot', [(.12, 6.40), (.135, 6.42), (.13, 6.50), (.105, 6.56), (.10, 6.84), (.125, 6.87), (.125, 6.93), (.10, 6.94), (.085, 6.90), (.08, 6.5)], 'y', (-2.5, z), 32, clay))
keep(smooth(join('chimney', ch)), 'chimney')
fl = []
for sd in (1, -1):
    fl.append(slab('f', -3.12, -1.88, SL-.72, SL-.54, .055, .063, lead, sd))
    for x0, x1 in ((-3.12, -2.94), (-2.06, -1.88)): fl.append(slab('f', x0, x1, SL-.60, SL-.02, .056, .064, lead, sd))
    for k in range(3): # stepped side flashing let into the brick
        y = 4.92+k*.17; z = sd*(RIDGE+.02-y)
        for x0, x1 in ((-2.962, -2.945), (-2.055, -2.038)): fl.append(box('fs', (x0, y-.17, min(z, z-sd*.20)), (x1, y+.02, max(z, z-sd*.20)), lead))
keep(join('flashing', fl), 'flashing')
# gutters, brackets, downpipe
def gutter(side):
    X = []; z = side*(E0[1]+.055); y = E0[0]-.025; pr = [(.062*math.cos(a), .062*math.sin(a)) for a in [math.pi+math.pi*i/12 for i in range(13)]]; pr += [(.054*math.cos(a), .054*math.sin(a)) for a in [2*math.pi-math.pi*i/12 for i in range(13)]]
    X.append(prism('g', [(z+a, y+b) for a, b in pr], 'x', -HX-.17, HX+.17, iron))
    for i in range(9): x = -HX+.1+i*(2*HX-.2)/8; X.append(box('b', (x-.012, y-.075, z-side*.11-.02), (x+.012, y+.01, z+.066 if side > 0 else z+.03), iron))
    for x in (-HX-.17, HX+.17): X.append(cyl('e', .062, 'x', x-.006, x+.006, (z, y), 20, iron)); boolean(X[-1], box('q', (x-1, y, z-1), (x+1, y+1, z+1)))
    return X
gx = HX-.06; X = gutter(1)+gutter(-1); zf = E0[1]+.055; X += [tube('dp', spline_ if False else [(gx, E0[0]-.08, zf), (gx, E0[0]-.17, zf), (gx, E0[0]-.36, HZ+.09), (gx, E0[0]-.46, HZ+.075), (gx, .16, HZ+.075), (gx, .07, HZ+.15)], .038, 18, iron)] + [tube('c', [(gx, y, HZ+.075), (gx, y+.05, HZ+.075)], .048, 18, iron) for y in (.35, 1.15, 1.75)]
keep(smooth(join('gutters', X), 40), 'gutters')
# barge boards, soffit, back slope carcass
B = [slab('bb', x0, x1, -.02, SL-.03, -.16, .03, joinery, sd) for sd in (1, -1) for x0, x1 in ((-HX-.15, -HX-.12), (HX+.12, HX+.15))]
B += [slab('bk', -HX-.12, HX+.12, 0, SL-.02, -.03, .02, timber, -1), slab('fa', -HX-.12, HX+.12, 0, .03, -.15, .0, joinery, -1)]
keep(join('boards', B), 'boards')

# ---- the slope that comes apart
R = []; XS = [-HX+.06+i*(2*HX-.12)/16 for i in range(17)]
for x in XS: r = slab('r', x-.025, x+.025, 0, SL-.03, -.15, 0, timber); bevel(r, .004, 1); R.append(r)
R += [box('rb', (-HX, RIDGE-.26, -.02), (HX, RIDGE-.05, .02), timber), box('wp', (-HX+.30, WP-.12, HZ-.26), (HX-.30, WP-.04, HZ-.14), timber)]
for x in XS: R.append(slab('rk', x-.025, x+.025, .35, SL-.03, -.15, -.02, timber, -1))
keep(join('rafters', R), 'rafters')
I = []
for a, b in zip(XS, XS[1:]):
    bm = bmesh.new(); nx, ns = 5, 34; g = {}
    for t in (0, 1):
        for i in range(nx+1):
            for j in range(ns+1):
                u, v = i/nx, j/ns; e = min(u, 1-u)*2; pf = (math.sin(e*math.pi/2)**.5 if 0 < e < 1 else (1 if e >= 1 else 0))
                wob = .012*math.sin(v*37+a*9)+.012*random.random(); g[t, i, j] = bm.verts.new(P(*sl(a+.028+(b-a-.056)*u+.004*random.random(), .30+(SL-.62)*v, (-.145 if t == 0 else -.055+.045*pf+wob))))
    for i in range(nx):
        for j in range(ns): bm.faces.new((g[1, i, j], g[1, i+1, j], g[1, i+1, j+1], g[1, i, j+1])); bm.faces.new((g[0, i, j], g[0, i, j+1], g[0, i+1, j+1], g[0, i+1, j]))
    for j in range(ns):
        for i in (0, nx): bm.faces.new((g[0, i, j], g[1, i, j], g[1, i, j+1], g[0, i, j+1]))
    for i in range(nx):
        for j in (0, ns): bm.faces.new((g[0, i, j], g[0, i+1, j], g[1, i+1, j], g[1, i, j]))
    I.append(smooth(from_bm('ins', bm, wool), 60, False))
keep(join('insulation', I), 'insulation')
bm = bmesh.new(); nx, ns = 16*8, 60; g = []
for i in range(nx+1):
    x = -HX+.0+(2*HX)*i/nx; u = (i % 8)/8; row = []
    for j in range(ns+1): row.append(bm.verts.new(P(*sl(x, -.03+(SL+.0)*j/ns, .006-.022*math.sin(math.pi*u)**2*(1+.35*math.sin(j*.31+i//8))))))
    g.append(row)
for i in range(nx):
    for j in range(ns): bm.faces.new((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]))
m_ = from_bm('membrane', bm, felt); md = m_.modifiers.new('s', 'SOLIDIFY'); md.thickness = .004; apply(m_); smooth(m_, 60, False); keep(m_, 'membrane')
keep(join('battens', [slab('b', -HX-.10, HX+.10, .16+.2*i, .16+.2*i+.05, .012, .037, timber) for i in range(21)]), 'battens')

# ---- repeated pieces at the origin: x across, y up the slope, z out of the roof
for k in range(3):
    bm = bmesh.new(); w, l, t = .124, .5, .0075; pts = []
    n = 8
    for i in range(n+1): pts.append((-w+2*w*i/n, -l/2+random.uniform(-.004, .004)))
    for i in range(1, 7): pts.append((w+random.uniform(-.0022, .0022), -l/2+l*i/7))
    pts += [(w, l/2), (-w, l/2)]
    for i in range(6, 0, -1): pts.append((-w+random.uniform(-.0022, .0022), -l/2+l*i/7))
    A = [bm.verts.new((x, -t, y)) for x, y in pts]; Bk = [bm.verts.new((x*1.012, 0, y*1.004)) for x, y in pts]; N = len(pts); bm.faces.new(A); bm.faces.new(Bk[::-1]); [bm.faces.new((A[i], Bk[i], Bk[(i+1) % N], A[(i+1) % N])) for i in range(N)]
    o = from_bm(f'slate{k}', bm, slate); smooth(o, 20, False); keep(o, f'slate{k}')
rp = [(-.17, -.165), (-.12, -.125), (-.05, -.035), (0, 0), (.05, -.035), (.12, -.125), (.17, -.165), (.158, -.177), (.108, -.137), (.045, -.05), (0, -.018), (-.045, -.05), (-.108, -.137), (-.158, -.177)]
r = prism('ridge', rp, 'x', -.222, .222, clay); rl = prism('roll', [(a*1.05, b*1.05+.004) for a, b in rp], 'x', .165, .222, clay); r = join('ridge', [r, rl]); bevel(r, .005, 1, 40); smooth(r); keep(r, 'ridge')

# ---- the bedroom under it, lit by one lamp and baked
f = WP; N0 = len(OUT); Y = lambda y: f+y
floorm = C('floor', (.42, .25, .13), 0, .5); wallp = C('wallp', (.62, .60, .50), 0, .9); linen = C('linen', (.80, .76, .68), 0, .9); quilt = C('quilt', (.14, .24, .30), 0, .95); wood = C('wood', (.34, .18, .08), 0, .5); shade = C('shade', (.9, .7, .4), 0, .8, (1, .66, .32, 5)); rug = C('rug', (.52, .16, .09), 0, 1); steel = C('pan', (.55, .56, .58), .3, .35); book = [C(f'book{i}', c, 0, .8) for i, c in enumerate([(.5, .12, .08), (.1, .2, .3), (.7, .6, .35), (.12, .25, .16), (.75, .7, .6)])]
Rm = []; A = Rm.append
for i in range(26): z0 = -HZ+.3+i*(2*HZ-.6)/26; A(box('fb', (-HX+.3, Y(-.03), z0+.003), (HX-.3, Y(0), z0+(2*HZ-.6)/26-.003), floorm))
A(box('sub', (-HX+.3, Y(-.12), -HZ+.3), (HX-.3, Y(-.031), HZ-.3), wood))
kw = 1.02 # dwarf walls
A(box('dw', (-HX+.3, f, -HZ+.62), (HX-.3, Y(kw-.42), -HZ+.68), wallp)); A(box('dwf', (-HX+.3, f, HZ-.44), (HX-.3, Y(.16), HZ-.40), wallp))
for s, x in ((1, -HX+.302), (-1, HX-.302)):
    q = prism('ew', [(-HZ+.3, f), (HZ-.3, f), (HZ-.3, Y(.12)), (0, RIDGE-.24), (-HZ+.3, Y(.12))], 'x', min(x, x+s*.012), max(x, x+s*.012), wallp); boolean(q, box('c', (x-1, 3.72-.525, -.43), (x+1, 3.72+.525, .43))); A(q)
A(slab('bc', -HX+.3, HX-.3, .75, SL-.25, -.20, -.17, wallp, -1))
for x0, x1, y0, y1, z0, z1 in ((-HX+.31, HX-.31, 0, .10, -HZ+.68, -HZ+.70),): A(box('sk', (x0, Y(y0), z0), (x1, Y(y1), z1), linen))
# bed, headboard against the right gable
bx0, bx1, bz0, bz1 = 1.15, 3.20, .10, 1.55
for x in (bx0+.05, bx1-.03):
    for z in (bz0+.05, bz1-.05): A(cyl('lg', .032, 'y', f, Y(.30), (x, z), 14, wood))
q = box('fr', (bx0, Y(.24), bz0), (bx1, Y(.34), bz1), wood); bevel(q, .012); A(q); q = box('hb', (bx1-.02, Y(.10), bz0-.02), (bx1+.04, Y(.98), bz1+.02), wood); bevel(q, .02); A(q); q = box('fbd', (bx0-.04, Y(.10), bz0-.02), (bx0+.01, Y(.55), bz1+.02), wood); bevel(q, .02); A(q)
q = box('mt', (bx0+.02, Y(.34), bz0+.02), (bx1-.03, Y(.53), bz1-.02), linen); bevel(q, .05, 3); A(smooth(q))
bm = bmesh.new(); nx, nz = 60, 56; g = []
def fold(x, z): return .012*math.sin(x*11+2*math.sin(z*5))+.010*math.sin(z*14+3*math.sin(x*4.2))+.007*math.sin((x+z)*23)
for i in range(nx+1):
    row = []
    for j in range(nz+1):
        u, v = i/nx, j/nz; x = bx0+.0+(1.45)*u; z = bz0-.10+(bz1-bz0+.20)*v; ed = max(0, abs(v-.5)*2-.86)/.14; y = .575+.035*math.sin(math.pi*v)+fold(x*2, z*2)-.24*ed**1.5; z -= (v-.5)*.12*ed; y += .05*max(0, 1-abs(u-.96)/.05); row.append(bm.verts.new(P(x, Y(y), z)))
    g.append(row)
for i in range(nx):
    for j in range(nz): bm.faces.new((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]))
q = from_bm('duvet', bm, quilt); md = q.modifiers.new('s', 'SOLIDIFY'); md.thickness = .035; apply(q); A(smooth(q, 80, False))
for cz in (.48, 1.17):
    q = box('pw', (2.66, Y(.52), cz-.31), (3.12, Y(.72), cz+.31), linen); md = q.modifiers.new('s', 'SUBSURF'); md.levels = 3; apply(q)
    for v in q.data.vertices: v.co.z += .02*math.sin(v.co.x*17)*math.sin(v.co.y*13)
    A(smooth(q, 80, False))
# the saucepan that has been catching the drip
px, pz = 1.77, .86; A(smooth(lathe('pan', [(0, Y(.62)), (.115, Y(.62)), (.125, Y(.63)), (.13, Y(.755)), (.135, Y(.76)), (.128, Y(.762)), (.120, Y(.75)), (.115, Y(.635)), (0, Y(.632))], 'y', (px, pz), 48, steel))); A(tube('hd', [(px-.12, Y(.735), pz), (px-.22, Y(.75), pz+.01), (px-.36, Y(.765), pz+.02)], [.012, .013, .016], 12, wood)); A(cyl('wt', .117, 'y', Y(.68), Y(.683), (px, pz), 40, quilt))
# side table and lamp
tx, tz = 2.92, -.32; A(lathe('tb', [(0, Y(.50)), (.24, Y(.50)), (.25, Y(.49)), (.24, Y(.47)), (.03, Y(.465)), (.025, Y(.05)), (.16, Y(.02)), (.17, Y(0)), (0, Y(0))], 'y', (tx, tz), 40, wood)); A(smooth(lathe('lb', [(0, Y(.72)), (.02, Y(.72)), (.03, Y(.68)), (.085, Y(.60)), (.09, Y(.55)), (.06, Y(.505)), (0, Y(.50))], 'y', (tx, tz), 32, linen))); A(lathe('ls', [(.09, Y(.98)), (.16, Y(.74)), (.157, Y(.74)), (.087, Y(.98))], 'y', (tx, tz), 40, shade))
# rug, desk, chair, books
A(cyl('rug', .82, 'y', Y(.001), Y(.012), (-.35, .55), 72, rug)); A(cyl('rug2', .62, 'y', Y(.012), Y(.014), (-.35, .55), 72, linen)); A(cyl('rug3', .56, 'y', Y(.013), Y(.016), (-.35, .55), 72, rug))
q = box('dk', (-3.05, Y(.70), -1.05), (-2.35, Y(.735), .55), wood); bevel(q, .008); A(q)
for x in (-3.0, -2.4):
    for z in (-1.0, .5): A(tube('dl', [(x, f, z), (x, Y(.70), z)], [.016, .022], 12, wood))
cx, cz = -1.95, -.22; q = box('cs', (cx-.21, Y(.43), cz-.21), (cx+.21, Y(.46), cz+.21), wood); bevel(q, .012); A(q)
for x in (-.18, .18):
    for z in (-.18, .18): A(tube('cl', [(cx+x*1.1, f, cz+z*1.1), (cx+x, Y(.43), cz+z)], .015, 10, wood))
for z in (-.18, .18): A(tube('cb', [(cx+.18, Y(.45), cz+z), (cx+.25, Y(.92), cz+z)], .014, 10, wood))
for y in (.62, .76, .90): A(box('cr', (cx+.19+(y-.45)*.12, Y(y), cz-.18), (cx+.205+(y-.45)*.12, Y(y+.05), cz+.18), wood))
A(box('bs', (-1.6, f, -HZ+.72), (1.0, Y(.03), -HZ+.98), wood)); A(box('bs', (-1.6, Y(.40), -HZ+.72), (1.0, Y(.43), -HZ+.98), wood)); x = -1.55
while x < .9:
    w = random.uniform(.025, .055); h = random.uniform(.20, .31); A(box('bk', (x, Y(.03), -HZ+.74), (x+w, Y(.03+h), -HZ+.92), random.choice(book))); x += w+.003
A(box('nb', (-2.85, Y(.735), -.45), (-2.55, Y(.75), -.12), book[1])); A(lathe('mug', [(0, Y(.735)), (.038, Y(.735)), (.04, Y(.83)), (.036, Y(.83)), (.034, Y(.745)), (0, Y(.742))], 'y', (-2.72, .12), 24, linen))
room = join('room', Rm)
if BAKE:
    for o in list(OUT): o.hide_render = o.name.startswith('slate') or o.name == 'ridge'
    lp = bpy.data.lights.new('l', 'POINT'); lp.energy = 62; lp.color = (1, .64, .32); lp.shadow_soft_size = .09; lo = bpy.data.objects.new('l', lp); sc.collection.objects.link(lo); lo.location = P(tx, Y(.90), tz)
    for o in room.data.materials: pass
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.max_bounces = 5; w_ = bpy.data.worlds.new('w'); sc.world = w_; w_.use_nodes = True; w_.node_tree.nodes['Background'].inputs[0].default_value = (.32, .45, .62, 1); w_.node_tree.nodes['Background'].inputs[1].default_value = .10
    for o in OUT:
        if o.name in ('membrane', 'insulation', 'battens'): o.hide_render = True
    bpy.context.view_layer.objects.active = room; room.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0015, area_weight=0); bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Linear Rec.709'
    for m in room.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n
    sc.render.bake.margin = 6; import time; t = time.time(); bpy.ops.object.bake(type='COMBINED'); print('baked in', time.time()-t)
    px_ = np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[::-1, :, :3]; np.save(os.path.join(ROOT, 'tools/out/room.npy'), px_); print('mean', px_.mean(), 'p99', np.percentile(px_, 99))
    room.data.materials.clear(); room.data.materials.append(mat('baked')); room.select_set(False)
    export('public/models/room.glb', [room], uv=True)
else:
    bpy.data.objects.remove(room); export('public/models/house.glb', OUT)
