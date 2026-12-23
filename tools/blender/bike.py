import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import random
# decimetres. +X is forward, +Y up, +Z the drive side. Bottom bracket at the origin.
reset(); FONT = os.path.join(ROOT, 'tools/out/hepta700.ttf')
C = lambda n, *a, **k: mat(n, *a, **k)
paint = C('paint', (.02, .3, .16), 0, .3); alloy = C('alloy', (.8, .8, .8), 1, .25); steel = C('steel', (.5, .5, .5), 1, .3); black = C('black', (.03, .03, .03), 0, .5); rubber = C('rubber', (.03, .03, .03), 0, .85); gum = C('gum', (.6, .4, .2), 0, .75); leather = C('leather', (.45, .22, .08), 0, .5); tape = C('tape', (.45, .22, .08), 0, .65); cream = C('cream', (.9, .87, .75), 0, .5); brass = C('brass', (.8, .57, .25), 1, .3)
D = math.radians; AX_R = (-4.19, .70); AX_F = (5.91, .70); PITCH = .127
sd = (-math.cos(D(73)), math.sin(D(73))); hd = (-math.cos(D(72.5)), math.sin(D(72.5))); hp = (hd[1], -hd[0])
SA = (AX_F[0]-.45*hp[0], AX_F[1]-.45*hp[1]); axis = lambda s, z=0: (SA[0]+hd[0]*s, SA[1]+hd[1]*s, z)
seat = lambda s, z=0: (sd[0]*s, sd[1]*s, z)
CR = 3.874
lerp = lambda a, b, t: tuple(a[i]+(b[i]-a[i])*t for i in range(3))
def spline(P0, n=10, closed=False):
    out = []; N = len(P0)
    for i in range(N if closed else N-1):
        p = [P0[(i+k) % N] if closed else P0[min(max(i+k, 0), N-1)] for k in (-1, 0, 1, 2)]
        for j in range(n):
            t = j/n; out.append(tuple(.5*((2*p[1][k]) + (-p[0][k]+p[2][k])*t + (2*p[0][k]-5*p[1][k]+4*p[2][k]-p[3][k])*t*t + (-p[0][k]+3*p[1][k]-3*p[2][k]+p[3][k])*t**3) for k in range(3)))
    if not closed: out.append(tuple(P0[-1]))
    return out
def sleeve(a, b, r, m, L=.42):   # lug: a short socket with a stepped, chamfered lip
    d = Vector(b)-Vector(a); n = d.length; t = L/n; return tube('lug', [a, lerp(a, b, t*.86), lerp(a, b, t), lerp(a, b, t+.0001)], [r+.028, r+.026, r+.008, r], 32, m)
def done(o, name, at=None, ang=38): smooth(o, ang); o.name = name; origin(o, at if at else (0, 0, 0)); return o
def capsule(p, q, r0, r1, n=20):  # 2D hull of two circles
    dx, dy = q[0]-p[0], q[1]-p[1]; L = math.hypot(dx, dy); a = math.atan2(dy, dx); b = math.acos((r0-r1)/L); pts = []
    for i in range(n+1): t = a+b+(2*math.pi-2*b)*i/n; pts.append((p[0]+r0*math.cos(t), p[1]+r0*math.sin(t)))
    for i in range(n+1): t = a-b+2*b*i/n; pts.append((q[0]+r1*math.cos(t), q[1]+r1*math.sin(t)))
    return pts
OUT = []
def keep(o): OUT.append(o); return o

# ---- frame
S_TOP, HT0, HT1 = 5.12, CR+.10, CR+1.52
tt0, tt1 = seat(4.92), axis(CR+1.22); dt0, dt1 = (0, 0, 0), axis(CR+.42)
F = [tube('st', [seat(0), seat(S_TOP)], .143, 40, paint), tube('tt', [tt0, tt1], .143, 40, paint), tube('dt', [dt0, dt1], .159, 40, paint), tube('ht', [axis(HT0), axis(HT1)], .182, 48, paint)]
F += [sleeve(seat(0), seat(5), .143, paint, .52), sleeve(tt0, tt1, .143, paint, .55), sleeve(tt1, tt0, .143, paint, .55), sleeve(dt0, dt1, .159, paint, .62), sleeve(dt1, dt0, .159, paint, .62), tube('sl', [seat(4.62), seat(4.64), seat(5.14), seat(5.16)], [.15, .172, .172, .15], 40, paint)]
for s in (HT0, HT1): F.append(tube('hr', [axis(s-.03), axis(s-.015), axis(s+.09 if s == HT0 else s-.10), axis(s+.105 if s == HT0 else s-.115)][:4] if s == HT0 else [axis(s-.115), axis(s-.10), axis(s+.015), axis(s+.03)], [.185, .205, .205, .185], 48, paint))
F.append(cyl('bb', .205, 'z', -.36, .36, (0, 0), 48, paint))
for z in (-1, 1):
    F.append(tube('cs', spline([(-.10, .02, .17*z), (-1.1, .17, .30*z), (-2.6, .43, .52*z), (-3.86, .645, .63*z)], 8), [.115]*9+[.112]*5+[.10]*5+[.085]*4+[.07, .068][:2], 20, paint) if False else tube('cs', [(-.10, .02, .17*z), (-1.1, .17, .30*z), (-2.6, .43, .52*z), (-3.90, .652, .635*z)], [.118, .112, .092, .070], 24, paint))
    F.append(tube('ss', [seat(4.86, .16*z), lerp(seat(4.86, .16*z), (-4.16, .98, .635*z), .3), (-4.17, .96, .635*z)], [.075, .078, .062], 24, paint))
    dr = prism('do', capsule((-3.86, .65), (-4.19, .70), .075, .135) , 'z', .59*z, .67*z, alloy); do = prism('do2', capsule((-4.19, .72), (-4.17, 1.02), .10, .065), 'z', .59*z, .67*z, alloy); F += [dr, do]
F.append(cyl('br', .055, 'z', -.44, .44, (-3.0+.72, 3.02), 20, paint)); F.append(cyl('cb', .06, 'z', -.27, .27, (-.62, .10), 20, paint))
hg = prism('hang', [(-4.30, .62), (-4.10, .60), (-4.13, .36), (-4.24, .30), (-4.32, .38)], 'z', .60, .66, alloy); F.append(hg)
for s in (2.1, 2.75): F.append(tube('bs', [lerp(dt0, dt1, s/6.2), tuple(a+b for a, b in zip(lerp(dt0, dt1, s/6.2), (-.735*.20, .68*.20, 0)))], .035, 12, alloy))
frame = join('frame', F)
# lettering wrapped round the down tube
t = text('decal', 'Pawl', .30, (0, 0, 0), 'z', .001, FONT, cream, res=8); bm = bmesh.new(); bm.from_mesh(t.data)
for f in [f for f in bm.faces if abs(f.normal.y) < .5 or f.normal.y > 0]: bm.faces.remove(f)
bmesh.ops.triangulate(bm, faces=bm.faces)
for _ in range(3): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .035], cuts=1, use_grid_fill=False); bmesh.ops.triangulate(bm, faces=bm.faces)
a = Vector(dt0); d = (Vector(dt1)-a); L = d.length; d /= L; up = Vector((-d.y, d.x, 0)); R = .1605; D2 = []
bm2 = bm.copy()
for b, s in ((bm, 1), (bm2, -1)):
    for v in b.verts:
        u, w = v.co.x*s, v.co.z; ang = w/R; q = a + d*(L*.53+u) + up*(R*math.sin(ang)) + Vector((0, 0, 1))*(s*R*math.cos(ang)); v.co = P(*q)
    D2.append(from_bm('dc', b, cream))
bpy.data.objects.remove(t)
bd = prism('badge', [(.075*math.cos(i*math.pi/24), .115*math.sin(i*math.pi/24)) for i in range(48)], 'z', 0, .02, brass); bm = bmesh.new(); bm.from_mesh(bd.data); c0 = Vector(axis(CR+.82)); f3 = Vector((hp[0], hp[1], 0)); u3 = Vector((hd[0], hd[1], 0))
for v in bm.verts: x, y, z = v.co.x, v.co.z, -v.co.y; v.co = P(*(c0 + f3*(math.sqrt(.19**2-x*x)+z*.9) + u3*y + Vector((0, 0, 1))*x))
bm.to_mesh(bd.data); bm.free()
frame = join('frame', [frame, *D2, bd]); keep(done(frame, 'frame'))

# ---- fork, headset, stem, bar
F = [tube('steer', [axis(CR-.05), axis(CR+1.86)], .127, 32, steel)]
cr = tube('crown', [axis(CR-.02, -.52), axis(CR+.0, -.44), axis(CR+.02, 0), axis(CR+.0, .44), axis(CR-.02, .52)], [.10, .125, .14, .125, .10], 32, paint); F.append(cr)
for z in (-1, 1):
    pt = []
    for i in range(15):
        s = i/14; y = CR*(1-s); off = .45*max(0, (s-.45)/.55)**2.2; pt.append((SA[0]+hd[0]*y+hp[0]*off, SA[1]+hd[1]*y+hp[1]*off, (.44+.10*min(1, s*1.4))*z))
    F.append(tube('bl', pt, [.115-.055*(i/14)**1.2 for i in range(15)], 28, paint)); F.append(prism('fd', capsule((AX_F[0]-.03, AX_F[1]+.12), AX_F, .06, .10), 'z', .515*z, .575*z, alloy))
keep(done(join('fork', F), 'fork', axis(CR)))
def ring(s0, s1, r0, r1, m, name): return tube(name, [axis(s0), axis(s0+.015), axis(s1-.015), axis(s1)], [r0-.012, r0, r1, r1-.012], 48, m)
keep(done(ring(CR+.015, CR+.085, .19, .195, alloy, 'race'), 'headset_lower', axis(CR+.05))); keep(done(join('hu', [ring(HT1+.02, HT1+.12, .195, .185, alloy, 'c'), ring(HT1+.125, HT1+.20, .17, .165, alloy, 'n'), ring(HT1+.21, HT1+.29, .175, .15, alloy, 'l')]), 'headset_upper', axis(HT1+.15)))
ST = axis(HT1+.82); BC = (ST[0]+.86, ST[1]+.05, 0)
stem = [tube('q', [axis(HT1+.10), axis(HT1+.70), axis(HT1+.93), axis(HT1+.97)], [.110, .110, .115, .09], 32, alloy), tube('ext', [ST, lerp(ST, BC, .5), BC], [.115, .10, .115], 32, alloy), cyl('cl', .185, 'z', -.21, .21, BC[:2], 48, alloy), cyl('bt', .045, 'y', BC[1]-.27, BC[1]-.15, (BC[0]-.02, 0), 16, steel), tube('sb', [axis(HT1+.96), axis(HT1+1.0)], .05, 6, steel)]
keep(done(join('stem', stem), 'stem', BC))
def half(z):
    p = [(0, 0, 0), (0, 0, .6), (0, 0, 1.2), (.01, 0, 1.62), (.12, 0, 1.93), (.38, -.01, 2.06), (.68, -.04, 2.09), (.93, -.20, 2.10), (1.03, -.50, 2.11), (.92, -.85, 2.12), (.62, -1.10, 2.13), (.25, -1.20, 2.14), (-.20, -1.24, 2.15)]
    return [(BC[0]+a, BC[1]+b, c*z) for a, b, c in p]
B = []
for z in (-1, 1):
    pts = spline(half(z), 12); i0 = 14; B.append(tube('bar', pts[:i0+4], [.155 if i < 5 else .155-.03*min(1, (i-5)/4) for i in range(i0+4)], 28, alloy))
    s, tp, rr = 0, pts[i0:], []
    dense = []
    for a, b in zip(tp, tp[1:]): dense += [lerp(a, b, k/6) for k in range(6)]
    dense.append(tp[-1])
    for a, b in zip([dense[0]]+dense, dense): s += (Vector(b)-Vector(a)).length; k = (s/.165) % 1; rr.append(.150+.014*(k if k < .86 else (1-k)/.14*.86))
    rr[0] = .13; B.append(tube('tape', dense, rr, 24, tape)); B.append(tube('plug', [tp[-1], (tp[-1][0]-.05, tp[-1][1]-.006, tp[-1][2])], [.15, .12], 24, black))
    B.append(tube('fin', [pts[i0-1], pts[i0+1]], .152, 28, black))
keep(done(join('bar', B), 'bar', BC, 50))
for z, nm in ((1, 'lever_r'), (-1, 'lever_l')):
    q = lambda a, b, c: (BC[0]+a, BC[1]+b, (2.09+c)*z)
    hood = tube('hood', spline([q(.62, -.04, 0), q(.95, .07, 0), q(1.28, .16, 0), q(1.46, .30, 0), q(1.50, .42, 0)], 6), [.15, .155, .16, .16, .155, .15, .15, .15, .148, .145, .142, .14, .138, .136, .135, .135, .134, .13, .125, .12, .115, .11, .10, .08, .05], 28, tape)
    lev = tube('lev', spline([q(1.42, .16, 0), q(1.52, -.05, 0), q(1.50, -.42, .01), q(1.38, -.80, .03), q(1.33, -1.08, .05), q(1.38, -1.22, .06)], 6), [.075]*4+[.07]*8+[.062]*8+[.058]*6+[.058]*5, 18, alloy)
    for v in lev.data.vertices: v.co.y = -((2.09+.02)*z) + (v.co.y + (2.09+.02)*z)*1.5
    keep(done(join(nm, [hood, lev]), nm, q(1.0, .05, 0), 60))

# ---- seatpost, saddle
SP = seat(6.95); keep(done(join('sp', [tube('p', [seat(4.2), seat(6.62)], .135, 40, alloy), tube('h', [seat(6.55), seat(6.66), seat(6.86)], [.135, .15, .12], 32, alloy), cyl('hc', .13, 'z', -.26, .26, seat(6.86)[:2], 32, alloy), cyl('hb', .05, 'z', -.32, .32, seat(6.86)[:2], 12, steel)]), 'seatpost', seat(5.5)))
keep(done(join('cl', [tube('c', [seat(5.06), seat(5.08), seat(5.24), seat(5.26)], [.17, .192, .192, .17], 40, alloy), cyl('b', .04, 'x', -.24, .24, (0, 0), 12, steel)]) if False else tube('c', [seat(5.06), seat(5.08), seat(5.24), seat(5.26)], [.17, .192, .192, .17], 40, alloy), 'collar', seat(5.15)))
sx, sy = SP[0]+.10, SP[1]+.42; W = [(-1.36, .46, -.09), (-1.30, .64, .03), (-1.12, .77, .11), (-.75, .75, .10), (-.32, .55, .03), (.15, .34, -.03), (.65, .235, -.05), (1.12, .195, -.03), (1.42, .165, -.02), (1.56, .10, -.09)]
bm = bmesh.new(); rows = []
for inner in (0, 1):
    g = []
    for x, w, y in W:
        r = []
        for k in range(17):
            u = k/8-1; a = abs(u); drop = .05*a**2+max(0, (a-.55)/.45)**1.7*(.20+.17*min(1, max(0, (.9-x)/1.6))); ww = w*(math.sin(min(a, 1)*math.pi/2)**.9)*(1 if u > 0 else -1) if a > 0 else 0
            r.append(bm.verts.new(P(sx+x*(1-.02*inner), sy+y-drop-(.045 if inner else 0), ww*(1-.05*inner))))
        g.append(r)
    rows.append(g)
for g in rows:
    for A, Bq in zip(g, g[1:]):
        for k in range(16): bm.faces.new((A[k], A[k+1], Bq[k+1], Bq[k]))
o, n = rows; Lp = lambda g: [g[0][k] for k in range(17)] + [g[i][16] for i in range(1, len(W))] + [g[-1][k] for k in range(15, -1, -1)] + [g[i][0] for i in range(len(W)-2, 0, -1)]
A, Bq = Lp(o), Lp(n); [bm.faces.new((A[i], A[(i+1) % len(A)], Bq[(i+1) % len(A)], Bq[i])) for i in range(len(A))]
sad = from_bm('sad', bm, leather); subsurf(sad, 2); smooth(sad, 60, False); X = [sad]
for z in (-1, 1):
    X.append(tube('rail', spline([(sx+1.42, sy-.16, .05*z), (sx+1.0, sy-.36, .16*z), (sx+.4, sy-.48, .22*z), (sx-.4, sy-.48, .22*z), (sx-.95, sy-.26, .34*z), (sx-1.18, sy-.10, .42*z)], 6), .036, 14, alloy))
for x, z, y in ((-1.17, 0, .06), (-1.12, .33, .035), (-1.12, -.33, .035), (-1.0, .58, -.04), (-1.0, -.58, -.04), (1.40, .06, .0), (1.40, -.06, .0)): X.append(lathe('rv', [(0, sy+y+.055), (.045, sy+y+.045), (.065, sy+y+.012), (.066, sy+y-.02)], 'y', (sx+x, z), 20, brass))
keep(done(join('saddle', X), 'saddle', (sx, sy-.2, 0), 60))

# ---- toothed wheels
def teeth(N, hole):
    r = PITCH/(2*math.sin(math.pi/N)); pts = []
    for i in range(N):
        a = 2*math.pi*i/N
        for da, dr in ((-.32, -.036), (-.18, -.040), (0, -.040), (.18, -.036), (.34, .010), (.45, .040), (.55, .040), (.66, .010)): t = a+(da)*2*math.pi/N; pts.append(((r+dr)*math.cos(t), (r+dr)*math.sin(t)))
    return r, pts
COGS = [12, 13, 15, 17, 19, 21, 24, 28]; cz = lambda i: .52-.046*i
for i, N in enumerate(COGS):
    r, pts = teeth(N, .17); g = prism('cog', pts, 'z', cz(i)-.009, cz(i)+.009, steel); boolean(g, cyl('h', .172, 'z', -1, 1, n=54))
    if N >= 19:
        k = 6 if N < 24 else 7
        for j in range(k): a = 2*math.pi*(j+.3)/k; ri, ro = .235, r-.10; w = math.pi/k*.62; boolean(g, prism('w', [(ri*math.cos(a-w), ri*math.sin(a-w)), (ro*math.cos(a-w*.8), ro*math.sin(a-w*.8)), (ro*math.cos(a), ro*math.sin(a)), (ro*math.cos(a+w*.8), ro*math.sin(a+w*.8)), (ri*math.cos(a+w), ri*math.sin(a+w))], 'z', -1, 1))
    bevel(g, .003, 1); smooth(g); g.data.transform(Matrix.Translation(P(*AX_R, 0))); g.name = f'cog{i}'; origin(g, (*AX_R, cz(i))); keep(g)
keep(done(lathe('lock', [(.105, .545), (.105, .575), (.165, .575), (.19, .555), (.19, .545)], 'z', AX_R, 48, alloy, closed=True), 'lockring', (*AX_R, .56)))
r, pts = teeth(42, 0); g = prism('ring', pts, 'z', .422, .444, alloy); boolean(g, cyl('h', .665, 'z', -1, 1, n=97)); bevel(g, .004, 1)
for j in range(5): a = 2*math.pi*j/5+math.pi/2; b = lathe('b', [(0, .465), (.028, .465), (.036, .455), (.036, .41), (0, .41)], 'z', (.62*math.cos(a), .62*math.sin(a)), 16, steel); tb = cyl('t', .075, 'z', .424, .442, (.63*math.cos(a), .63*math.sin(a)), 24, alloy); g = join('ring', [g, b, tb])
keep(done(g, 'chainring', (0, 0, .433)))
def crank(z, nm):
    s = 1 if z > 0 else -1; a = prism('arm', capsule((0, 0), (0, -1.70), .155, .115, 28), 'z', min(z, z+s*.13), max(z, z+s*.13), alloy); P0 = [a]
    b = cyl('boss', .17, 'z', min(.36*s, z+s*.13), max(.36*s, z+s*.13), (0, 0), 48, alloy); P0.append(b)
    if s > 0:
        for j in range(5): q = 2*math.pi*j/5+math.pi/2; P0.append(prism('sp', capsule((0, 0), (.62*math.cos(q), .62*math.sin(q)), .11, .062, 14), 'z', .448, .53, alloy))
    [bevel(p, .022, 3) for p in P0]; gr = prism('gr', capsule((0, -.32), (0, -1.40), .055, .04, 14), 'z', z+s*.105, z+s*.2, alloy); boolean(P0[0], gr); c = lathe('cap', [(0, abs(z)+.145), (.09, abs(z)+.142), (.105, abs(z)+.12), (.105, abs(z)+.1)], 'z', (0, 0), 32, black)
    if s < 0:
        for v in c.data.vertices: v.co.y *= -1
        c.data.flip_normals()
    keep(done(join(nm, [*P0, c]), nm, (0, 0, z)))
crank(.56, 'crank_r'); crank(-.56, 'crank_l')
keep(done(join('bbx', [cyl('sh', .165, 'z', -.34, .34, n=48, m=steel), cyl('ax', .085, 'z', -.55, .55, n=32, m=steel), cyl('c1', .195, 'z', .34, .40, n=48, m=alloy), cyl('c2', .195, 'z', -.40, -.34, n=48, m=alloy)]), 'bb', (0, 0, 0)))
def pedal(s, nm):
    y0 = -1.70*s; z0 = .72*s; Z = lambda a: z0+a*s; X = [tube('sp', [(0, y0, z0-.12*s), (0, y0, Z(.12)), (0, y0, Z(.92))], [.045, .075, .06], 24, steel)]
    for x in (-1, 1):
        tp = [];
        for i in range(9): zz = .16+.78*i/8; tp += [(zz-.03, .085), (zz, .125), (zz+.03, .085)]
        pl = tp + [(a, -b) for a, b in tp[::-1]]; p = prism('pl', [(Z(a), y0+b) for a, b in pl], 'x', x*.33-.012, x*.33+.012, alloy); X.append(p)
        X.append(tube('fr', [(x*.33, y0, Z(.16)), (x*.12, y0, Z(.16))], .035, 12, alloy)); X.append(tube('fr', [(x*.33, y0, Z(.92)), (x*.0, y0, Z(.94))], .035, 12, alloy))
    X.append(prism('en', capsule((-.25, y0), (.25, y0), .09, .09, 14), 'z', min(Z(.93), Z(.97)), max(Z(.93), Z(.97)), alloy)); keep(done(join(nm, X), nm, (0, y0, z0+.45*s)))
pedal(1, 'pedal_r'); pedal(-1, 'pedal_l')

# ---- wheels: tyre, rim, hub. Spokes and nipples are placed in the browser from this same table.
prof = []
for i in range(41): a = D(-128+256*i/40); prof.append((3.262+.168*math.cos(a), .168*math.sin(a)))
prof += [(3.12, .10), (3.12, -.10)]
def wheel(ax, tag_):
    t = lathe('tyre', prof, 'z', ax, 220, gum, closed=True); t.data.materials.append(rubber); t.data.materials.append(black)
    for p in t.data.polygons:
        c = p.center; r = math.hypot(c.x-ax[0], c.z-ax[1])
        if r > 3.348: p.material_index = 1
    keep(done(t, 'tyre_'+tag_, (*ax, 0), 60))
    rp = [(3.135, .115), (3.135, .085), (3.09, .08), (3.06, .03), (3.06, -.03), (3.09, -.08), (3.135, -.085), (3.135, -.115), (3.115, -.118), (2.99, -.112), (2.93, -.085), (2.905, -.03), (2.905, .03), (2.93, .085), (2.99, .112), (3.115, .118)]
    r = lathe('rim', rp, 'z', ax, 220, alloy, closed=True); keep(done(r, 'rim_'+tag_, (*ax, 0), 30))
wheel(AX_F, 'f'); wheel(AX_R, 'r')
hf = lathe('hub', [(.05, -.50), (.075, -.50), (.075, -.44), (.12, -.43), (.12, -.375), (.21, -.365), (.225, -.35), (.225, -.33), (.21, -.315), (.10, -.29), (.075, -.18), (.075, .18), (.10, .29), (.21, .315), (.225, .33), (.225, .35), (.21, .365), (.12, .375), (.12, .43), (.075, .44), (.075, .50), (.05, .50)], 'z', AX_F, 72, alloy); keep(done(hf, 'hub_f', (*AX_F, 0), 32))
hr = join('hub', [lathe('h', [(.05, -.58), (.09, -.58), (.09, -.47), (.14, -.46), (.14, -.41), (.225, -.40), (.24, -.385), (.24, -.365), (.225, -.35), (.115, -.32), (.085, -.2), (.085, .02), (.13, .10), (.245, .125), (.26, .14), (.26, .16), (.245, .175), (.17, .185), (.17, .19)], 'z', AX_R, 72, alloy), lathe('fh', [(.168, .19), (.168, .545), (.10, .55), (.10, .585), (.05, .585)], 'z', AX_R, 48, steel)]); keep(done(hr, 'hub_r', (*AX_R, 0), 32))
for ax, w, nm in ((AX_F, .575, 'qr_f'), (AX_R, .67, 'qr_r')):
    X = [cyl('r', .026, 'z', -w-.12, w+.14, ax, 12, steel), lathe('n', [(0, w+.16), (.07, w+.155), (.095, w+.12), (.10, w), (0, w)], 'z', ax, 24, alloy), lathe('b', [(0, -w-.18), (.09, -w-.18), (.10, -w-.16), (.10, -w), (0, -w)], 'z', ax, 24, alloy), tube('l', spline([(ax[0], ax[1], -w-.12), (ax[0]-.14, ax[1]+.18, -w-.19), (ax[0]-.34, ax[1]+.40, -w-.16), (ax[0]-.44, ax[1]+.50, -w-.13)], 6), [.05]*8+[.045]*8+[.05, .04, .02], 14, alloy)]; keep(done(join(nm, X), nm, (*ax, 0)))

# ---- brakes
def caliper(c, u, w, nm, front):
    # c: bolt point, u: unit vector pointing from bolt toward the wheel centre, w: unit vector out of the frame
    c, u, w = Vector(c), Vector(u), Vector(w); X = []; M = lambda a, b, d: tuple(c + Vector((0, 0, 1))*a + u*b + w*d)
    def plate(pts, d0, d1, m):
        bm = bmesh.new(); A = [bm.verts.new(P(*M(a, b, d0))) for a, b in pts]; B2 = [bm.verts.new(P(*M(a, b, d1))) for a, b in pts]; n = len(pts); bm.faces.new(A); bm.faces.new(B2[::-1]); [bm.faces.new((A[i], B2[i], B2[(i+1) % n], A[(i+1) % n])) for i in range(n)]; o = from_bm('pl', bm, m); bevel(o, .015, 2); return o
    def arm(s, y0): # curved arm from pivot round the tyre to the rim
        o, i = [], []
        for k in range(19):
            t = k/18; a = D(-32)+D(150)*t; ro, ri = .425-.03*t, .275+.02*t; ro += .02*math.sin(t*math.pi); o.append((s*ro*math.sin(a), y0-ro*math.cos(a)*(.95))); i.append((s*ri*math.sin(a), y0-ri*math.cos(a)*(.95)))
        return o+i[::-1]
    X.append(plate(arm(1, .30), .10, .19, alloy)); X.append(plate(arm(-1, .30), .20, .29, alloy))
    for s in (-1, 1):
        X.append(tube('pb', [M(s*.36, .47, .15), M(s*.16, .47, .15)], .03, 12, steel)); pd = [M(s*.185, .47, .15)]
        q = plate([(s*.13, .43), (s*.20, .43), (s*.20, .50), (s*.13, .50)], -.08, .34, black); X.append(q)
        X.append(tube('ar', [M(s*.30, .02, .15 if s > 0 else .24), M(s*.52, -.12, .15 if s > 0 else .24)], [.05, .04], 16, alloy))
    X.append(tube('bolt', [M(0, -.05, -.1), M(0, -.05, .36)], .05, 16, steel)); X.append(tube('nut', [M(0, -.05, .30), M(0, -.05, .37)], .075, 6, steel)); X.append(tube('b2', [M(.20, .0, .10), M(.20, .0, .31)], .045, 12, steel))
    X.append(tube('barrel', [M(-.52, -.12, .24), M(-.52, -.32, .24)], [.045, .035], 12, steel))
    keep(done(join(nm, X), nm, tuple(c+u*.25)))
f_c = axis(CR-.02); u_f = Vector((AX_F[0]-f_c[0], AX_F[1]-f_c[1], 0)).normalized(); caliper(tuple(Vector(f_c)+Vector((hp[0], hp[1], 0))*.02), u_f, (hp[0], hp[1], 0), 'brake_f', True)
r_c = (-2.28, 3.02, 0); u_r = Vector((AX_R[0]-r_c[0], AX_R[1]-r_c[1], 0)); 
ctr = Vector(AX_R).to_3d(); b_c = ctr + (Vector(r_c)-ctr).normalized()*3.62; u_r = (ctr-b_c).normalized(); caliper(tuple(b_c), u_r, (-u_r.y, u_r.x, 0) if (-u_r.y) < 0 else (u_r.y, -u_r.x, 0), 'brake_r', False)

# ---- rear derailleur. cage hangs from its own pivot so it can swing
PV = (-4.205, .40); J0 = (-4.10, -.12); J1 = (-3.86, -.78)
body = [cyl('b1', .085, 'z', .58, .80, PV, 24, alloy), prism('lk', capsule(PV, (-4.12, .02), .075, .085, 16), 'z', .70, .80, alloy), prism('lk2', capsule((-4.22, .33), (-4.05, -.02), .05, .05, 14), 'z', .50, .60, steel), cyl('b2', .10, 'z', .50, .80, (-4.10, -.02), 24, alloy)]; [bevel(b, .015, 2) for b in body]
body.append(tube('cb', [(-4.24, .30, .78), (-4.36, .16, .74)], [.03, .04], 12, steel)); keep(done(join('derailleur', body), 'derailleur', (*PV, .69)))
cage = []
for z0, z1 in ((-.085, -.065), (.065, .085)):
    p = prism('cg', capsule(J0, J1, .125, .125, 18), 'z', z0, z1, alloy); d = capsule((J0[0]+.07, J0[1]-.20), (J1[0]-.07, J1[1]+.20), .055, .055, 12); boolean(p, prism('cw', d, 'z', -1, 1)); bevel(p, .006, 1); cage.append(p)
for J in (J0, J1): cage.append(cyl('jb', .035, 'z', -.10, .10, J, 12, steel))
keep(done(join('cage', cage), 'cage', (*J0, 0)))
for k, J in enumerate((J0, J1)):
    r, pts = teeth(11, 0); g = prism('jk', pts, 'z', -.016, .016, black); boolean(g, cyl('h', .034, 'z', -1, 1, n=20)); 
    for j in range(5): a = 2*math.pi*j/5; boolean(g, cyl('h', .032, 'z', -1, 1, (.105*math.cos(a), .105*math.sin(a)), 14))
    g.data.transform(Matrix.Translation(P(*J, 0))); keep(done(g, f'jockey{k}', (*J, 0)))

# ---- cables
cab = [tube('c1', spline([(BC[0]+1.40, BC[1]+.36, 2.05), (BC[0]+1.25, BC[1]+.85, 1.75), (BC[0]+.75, BC[1]+.85, .9), (BC[0]+.35, BC[1]+.1, .30), (f_c[0]+.42, f_c[1]+.65, .40), (f_c[0]+.36, f_c[1]+.36, .50)], 10), .025, 10, black),
       tube('c2', spline([(BC[0]+1.40, BC[1]+.36, -2.05), (BC[0]+1.2, BC[1]+.9, -1.7), (BC[0]+.6, BC[1]+.8, -.8), (BC[0]-.35, BC[1]+.0, -.32), (tt1[0]-.7, tt1[1]+.05, -.17), (tt1[0]-1.0, tt1[1]-.06, -.16)], 10), .025, 10, black),
       tube('c3', spline([(tt0[0]+.9, tt0[1]+.0, -.16), (tt0[0]+.3, tt0[1]+.12, -.22), (tt0[0]-.45, tt0[1]-.25, -.30), (b_c.x+.12, b_c.y+.46, -.48), (b_c.x-.02, b_c.y+.28, -.50)], 10), .025, 10, black), tube('c4', [(tt1[0]-1.0, tt1[1]-.06, -.16), (tt0[0]+.9, tt0[1]+.0, -.16)], .009, 8, steel),
       tube('c5', spline([(-3.75, .74, .66), (-4.05, .98, .80), (-4.45, .85, .86), (-4.52, .45, .80), (-4.38, .19, .74)], 10), .025, 10, black)]
keep(done(join('cables', cab), 'cables', (0, 3, 0), 60))

# ---- repeated parts, modelled once at the origin
def link(outer):
    r, w, t = .040, .031 if outer else .021, .009; X = []
    for s in (-1, 1):
        pts = []
        for i in range(13): a = D(100+160*i/12); pts.append((-PITCH/2+r*math.cos(a)*1.02, r*math.sin(a)))
        pts += [(-.012, -.030), (.012, -.030)]
        for i in range(13): a = D(-80+160*i/12); pts.append((PITCH/2+r*math.cos(a)*1.02, r*math.sin(a)))
        pts += [(.012, .030), (-.012, .030)]; p = prism('p', pts, 'z', s*w-t/2, s*w+t/2, steel); X.append(p)
    for x in (-PITCH/2, PITCH/2): X.append(cyl('c', .016 if outer else .036, 'z', -w-.010 if outer else -w, w+.010 if outer else w, (x, 0), 12 if outer else 14, alloy if outer else steel))
    o = join('link_out' if outer else 'link_in', X); smooth(o); keep(o)
link(True); link(False)
sp = tube('spoke', [(-.03, 0, 0), (0, 0, 0), (.012, .0, 0), (1, 0, 0)], [.013, .011, .011, .011], 7, steel); smooth(sp, 60, False); keep(sp)
np_ = lathe('nipple', [(0, .06), (.014, .06), (.018, .05), (.018, -.03), (.026, -.035), (.026, -.05), (0, -.052)], 'x', (0, 0), 8, brass); smooth(np_); keep(np_)
bl = bmesh.new(); bmesh.ops.create_icosphere(bl, subdivisions=3, radius=.032); q = from_bm('ball', bl, alloy); smooth(q, 180, False); keep(q)
bo = lathe('bolt', [(.02, .02), (.02, .055), (.045, .055), (.05, .048), (.05, 0), (.028, 0), (.028, -.20), (0, -.205)], 'z', (0, 0), 20, steel); smooth(bo); keep(bo)
import json
json.dump(dict(axR=AX_R, axF=AX_F, cogs=COGS, cogZ=[cz(i) for i in range(8)], pitch=PITCH, pivot=PV, j0=J0, j1=J1, ringZ=.433, seat=seat(5.12), crown=axis(CR), steer=hd), open(os.path.join(ROOT, 'src/pawl/bike.json'), 'w'))
export('public/models/bike.glb', OUT)
