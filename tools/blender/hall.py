import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
SIZE = int(os.environ.get('SIZE', 2048)); SPP = int(os.environ.get('SPP', 160))
reset(); sc = bpy.context.scene
plaster = mat('plaster', (.86, .76, .60), 0, .9); trim = mat('trim', (.90, .84, .74), 0, .6); wood = mat('wood', (.28, .13, .06), 0, .45); dark = mat('dark', (.05, .05, .06), 0, .5); red = mat('red', (.50, .09, .04), 0, .95); brass = mat('brassb', (.72, .47, .16), 0, .5); lampm = mat('lamp', (1, .9, .7), 0, .5, (1, .74, .42, 26)); day = mat('day', (1, 1, 1), 0, .5, (.75, .88, 1, 5)); pot = mat('pot', (.80, .72, .58), 0, .5); green = mat('green', (.10, .22, .07), 0, .8)
ck = bpy.data.materials.new('check'); ck.use_nodes = True; nt = ck.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .35
ch = nt.nodes.new('ShaderNodeTexChecker'); ch.inputs['Scale'].default_value = 1; ch.inputs['Color1'].default_value = (.82, .76, .66, 1); ch.inputs['Color2'].default_value = (.045, .045, .055, 1)
co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1/20, 1/20, 1/20); mp.inputs['Rotation'].default_value = (0, 0, math.pi/4); mp.inputs['Location'].default_value = (.03, .02, .5)
nt.links.new(co.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], ch.inputs[0]); nt.links.new(ch.outputs[0], b.inputs['Base Color'])
X0, X1, F, C, Z0, Z1 = -118, 44, -105, 150, -8, -430
O = []
A = O.append
A(box('floor', (X0, F-2, Z1), (X1, F, 6), ck)); A(box('ceil', (X0, C, Z1), (X1, C+2, Z0), plaster))
A(box('wl', (X0-2, F, Z1), (X0, C, Z0), plaster)); A(box('wr', (X1, F, Z1), (X1+2, C, Z0), plaster))
A(box('fr', (X0, F, Z0-1), (-84.4, C, Z0), plaster)); A(box('fr', (6.4, F, Z0-1), (X1, C, Z0), plaster)); A(box('fr', (-84.4, 100.4, Z0-1), (6.4, C, Z0), plaster))
A(box('back', (X0, F, Z1-2), (X1, C, Z1), plaster))
# skirting, dado, picture rail
for y0, y1, d in ((F, F+16, 1.6), (F+14, F+17, 2.2), (-14, -10, 2.4), (112, 115, 2)):
    q = box('m', (X0, y0, Z1), (X0+d, y1, Z0-1), trim); bevel(q, .5); A(q)
    q = box('m', (X0, y0, Z1), (X1, y1, Z1+d), trim); bevel(q, .5); A(q)
# garden door at the far end, daylight behind glass
dx0, dx1 = -108, -40
A(box('dd', (dx0-8, F, Z1), (dx1+8, 96, Z1+3), trim)); A(box('gl', (dx0+9, -34, Z1+3), (dx1-9, 78, Z1+3.4), day))
for x in (dx0+9, (dx0+dx1)/2, dx1-9): A(box('mu', (x-1.4, -36, Z1+3), (x+1.4, 80, Z1+6), trim))
for y in (-34, 3.5, 41, 78): A(box('mu', (dx0+8, y-1.4, Z1+3), (dx1-8, y+1.4, Z1+6), trim))
A(box('pn', (dx0+10, F+22, Z1+3), (dx1-10, -44, Z1+5), trim))
# stairs up the right-hand side
SX0, SX1, SZ = -30, X1, -150; rise, go, N = 19, 25, 13
for i in range(N):
    q = box('tr', (SX0, F+rise*(i+1)-4, SZ-go*i-go-2), (SX1, F+rise*(i+1), SZ-go*i+2), wood); bevel(q, .7, 2); A(q)
    A(box('ri', (SX0+3, F, SZ-go*i-go), (SX1, F+rise*(i+1)-4, SZ-go*i), trim))
    if i < 9:
        for dz in (6, 18):
            y = F+rise*(i+1); A(lathe('bal', [(1.5, y), (1.5, y+12), (.9, y+14), (1.6, y+24), (1.0, y+44), (.9, y+58), (1.4, y+62), (1.4, y+80+dz*.5)], 'y', (SX0+4, SZ-go*i-dz), 12, trim))
for i in range(N): # carpet runner on the stairs
    A(box('rc', (SX0+16, F+rise*(i+1), SZ-go*i-go), (SX1-12, F+rise*(i+1)+.8, SZ-go*i+2.6), red)); A(box('rc', (SX0+16, F+rise*i, SZ-go*i+.2), (SX1-12, F+rise*(i+1)+.6, SZ-go*i+1), red))
A(lathe('newel', [(5, F), (5, F+34), (3.2, F+37), (4.4, F+50), (2.8, F+84), (4.6, F+92), (4.6, F+104), (3, F+106), (5.2, F+112), (3.6, F+118), (0, F+120)], 'y', (SX0+4, SZ+6), 24, wood))
A(tube('rail', [(SX0+4, F+100, SZ+6), (SX0+4, F+100+rise*10, SZ+6-go*10)], 3, 14, wood))
# console with a bowl for the keys, a lamp and a mirror, at the foot of the far wall
cx, cz = -99, -232
for sz in (-26, 26):
    for sx in (-14, 13): A(tube('leg', [(cx+sx, F, cz+sz), (cx+sx*.95, -34, cz+sz*.98)], [1.0, 1.7], 12, wood))
q = box('top', (X0+1, -34, cz-32), (cx+18, -30.5, cz+32), wood); bevel(q, .6); A(q)
A(lathe('bowl', [(0, -29.5), (5, -29.5), (9, -26), (11, -21.5), (10.4, -21.3), (8.4, -25.4), (4.6, -28.6), (0, -28.7)], 'y', (cx+2, cz+14), 40, brass))
A(lathe('vase', [(0, -30), (5, -30), (8.5, -23), (8.8, -16), (5.5, -8), (3.2, -4), (4, -1), (3, -1), (2.4, -5)], 'y', (cx, cz-14), 40, pot))
import random; random.seed(4)
for i in range(16):
    a = random.random()*6.28; h = 26+random.random()*26; r = 8+random.random()*15; pts = [(cx, -4, cz-14), (cx+math.cos(a)*r*.35, -4+h*.6, cz-14+math.sin(a)*r*.35), (cx+math.cos(a)*r, -4+h, cz-14+math.sin(a)*r)]
    A(tube('st', pts, .35, 6, green))
    for k in range(5): bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1); t = .5+k*.12; c = Vector(P(*pts[1])).lerp(Vector(P(*pts[2])), t*1.1-.3); [setattr(v, 'co', Vector((v.co.x*2.2, v.co.y*2.2, v.co.z*3.6)) + c + Vector((random.uniform(-2, 2), random.uniform(-2, 2), 0))) for v in bm.verts]; A(from_bm('lf', bm, green))
A(tube('mirror', [(X0+1.5, 44+26*math.cos(t*math.pi/24), cz+22*math.sin(t*math.pi/24)) for t in range(48)], 2, 12, brass, closed=True))
A(lathe('mg', [(0, X0+1), (25, X0+1)], 'x', (cz, 44), 48, day if False else mat('mirror', (.70, .72, .70), 0, .3)))
# runner, umbrella stand, umbrella, hooks, hat
q = box('runner', (-86, F, -400), (-46, F+.8, -34), red); A(q)
for x in (-83, -50): A(box('rs', (x, F+.8, -400), (x+1.4, F+1, -34), pot))
# pendant
A(tube('cord', [(-58, C, -128), (-58, 108, -128)], .35, 8, dark)); A(lathe('gal', [(0, 109), (3.4, 108), (4, 103), (3.6, 102)], 'y', (-58, -128), 32, brass))
globe = lathe('globe', [(3.4, 103)] + [(13*math.sin(math.pi*(i/20)), 91+13*math.cos(math.pi*(i/20))) for i in range(2, 21)], 'y', (-58, -128), 40, lampm); A(globe)
for q in O:
    if q.name.split('.')[0] in ('bowl', 'vase', 'newel', 'bal', 'globe', 'gal', 'mirror', 'rail', 'cord', 'leg', 'st', 'lf'): smooth(q, 40, False)
hall = join('hall', O)
# lights
def area(loc, tgt, size, col, e):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.color = col; l.energy = e; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = P(*loc); o.rotation_euler = (P(*tgt)-P(*loc)).to_track_quat('-Z', 'Y').to_euler()
area((-40, 140, -70), (-40, -100, -110), 60, (1, .80, .55), 9.0e5); area((-20, 145, -300), (-40, -100, -300), 60, (1, .78, .50), 7.0e5)
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.max_bounces = 6; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .45, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
# atlas and bake
bpy.context.view_layer.objects.active = hall; hall.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0015, area_weight=0); bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Linear Rec.709'
for m in hall.data.materials:
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n
sc.render.bake.margin = 6
import time; t = time.time(); bpy.ops.object.bake(type='COMBINED'); print('baked in', time.time()-t)
import numpy as np
px = np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[::-1, :, :3]; np.save(os.path.join(ROOT, 'tools/out/hall.npy'), px); print('mean', px.mean(), 'p99', np.percentile(px, 99))
hall.data.materials.clear(); hall.data.materials.append(mat('baked'))
export('public/models/hall.glb', [hall], uv=True)
