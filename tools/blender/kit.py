# Small modelling kit on top of bpy. Scene axes follow the browser: X right, Y up, Z toward the viewer.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
def P(x, y, z): return Vector((x, -z, y))          # browser -> blender
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
_mats = {}
def mat(name, color=(.8, .8, .8), metal=0., rough=.5, emit=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit[:3], 1); b.inputs['Emission Strength'].default_value = emit[3]
    return m
def link(name, me, m=None):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if m: o.data.materials.append(m)
    return o
def from_bm(name, bm, m=None):
    me = bpy.data.meshes.new(name); bm.normal_update(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    if all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); return link(name, me, m)
def box(name, a, b, m=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        q = v.co + Vector((.5, .5, .5)); v.co = P(a[0] + (b[0]-a[0])*q.x, a[1] + (b[1]-a[1])*q.z, a[2] + (b[2]-a[2])*q.y)
    return from_bm(name, bm, m)
def prism(name, pts, axis, lo, hi, m=None):
    """extrude a 2D polygon. axis 'z': pts are (x,y); 'x': pts are (z,y); 'y': pts are (x,z)"""
    f = {'z': lambda p, t: P(p[0], p[1], t), 'x': lambda p, t: P(t, p[1], p[0]), 'y': lambda p, t: P(p[0], t, p[1])}[axis]
    bm = bmesh.new(); A = [bm.verts.new(f(p, lo)) for p in pts]; B = [bm.verts.new(f(p, hi)) for p in pts]; n = len(pts)
    bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i], B[i], B[(i+1) % n], A[(i+1) % n]))
    return from_bm(name, bm, m)
def circle(r, n=96, cx=0, cy=0, a0=0): return [(cx + r*math.cos(a0 + 2*math.pi*i/n), cy + r*math.sin(a0 + 2*math.pi*i/n)) for i in range(n)]
def cyl(name, r, axis, lo, hi, c=(0, 0), n=96, m=None): return prism(name, circle(r, n, *c), axis, lo, hi, m)
def lathe(name, prof, axis='z', c=(0, 0), n=128, m=None, closed=False):
    """revolve (radius, along) pairs about an axis through c"""
    f = {'z': lambda r, a, t: P(c[0] + r*math.cos(a), c[1] + r*math.sin(a), t), 'x': lambda r, a, t: P(t, c[1] + r*math.cos(a), c[0] + r*math.sin(a)), 'y': lambda r, a, t: P(c[0] + r*math.cos(a), t, c[1] + r*math.sin(a))}[axis]
    bm = bmesh.new(); rings = []
    for r, t in prof:
        rings.append([bm.verts.new(f(r, 2*math.pi*i/n, t)) for i in range(n)] if r > 1e-6 else [bm.verts.new(f(0, 0, t))])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for A, B in pairs:
        for i in range(n):
            j = (i+1) % n
            if len(A) == 1 and len(B) == 1: continue
            if len(A) == 1: bm.faces.new((A[0], B[i], B[j]))
            elif len(B) == 1: bm.faces.new((A[i], B[0], A[j]))
            else: bm.faces.new((A[i], B[i], B[j], A[j]))
    return from_bm(name, bm, m)
def tube(name, pts, r, n=16, m=None, closed=False, caps=True, up=None):
    """sweep a circle of radius r (number or list) along points, parallel-transported"""
    pts = [Vector(P(*p)) for p in pts]; N = len(pts); rr = r if isinstance(r, (list, tuple)) else [r]*N
    bm = bmesh.new(); rings = []; prev = None
    for i, p in enumerate(pts):
        a = pts[(i-1) % N] if closed or i > 0 else p; b = pts[(i+1) % N] if closed or i < N-1 else p
        t = (b - a).normalized()
        if prev is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0)); u = t.cross(ref).normalized()
        else:
            u = (prev - t * prev.dot(t)).normalized()
        prev = u; v = t.cross(u)
        rings.append([bm.verts.new(p + rr[i]*(math.cos(2*math.pi*k/n)*u + math.sin(2*math.pi*k/n)*v)) for k in range(n)])
    for i in range(N if closed else N-1):
        A, B = rings[i], rings[(i+1) % N]
        for k in range(n): bm.faces.new((A[k], A[(k+1) % n], B[(k+1) % n], B[k]))
    if caps and not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return from_bm(name, bm, m)
def text(name, s, size, at, facing='z', depth=.05, font=None, m=None, align='CENTER', spacing=1.0, res=6):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth/2; cu.align_x = align; cu.align_y = 'CENTER'; cu.resolution_u = res; cu.space_character = spacing
    if font: cu.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    R = {'z': Matrix.Rotation(math.pi/2, 4, 'X'), '+x': Matrix.Rotation(math.pi/2, 4, 'Z') @ Matrix.Rotation(math.pi/2, 4, 'X'), '-x': Matrix.Rotation(-math.pi/2, 4, 'Z') @ Matrix.Rotation(math.pi/2, 4, 'X')}[facing]
    o.matrix_world = Matrix.Translation(P(*at)) @ R
    return to_mesh(o, m)
def to_mesh(o, m=None):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); n = o.name
    bpy.data.objects.remove(o); r = link(n, me)
    if m: me.materials.clear(); me.materials.append(m)
    return r
def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o.data; o.modifiers.clear(); o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o
def boolean(o, cutters, op='DIFFERENCE', keep=False):
    for c in (cutters if isinstance(cutters, (list, tuple)) else [cutters]):
        md = o.modifiers.new('b', 'BOOLEAN'); md.operation = op; md.solver = 'EXACT'; md.object = c
        apply(o)
        if not keep: bpy.data.objects.remove(c)
    return o
def dup(o, name): n = o.copy(); n.data = o.data.copy(); n.name = name; bpy.context.scene.collection.objects.link(n); return n
def join(name, objs):
    bm = bmesh.new(); mats = []
    for o in objs:
        t = bmesh.new(); t.from_mesh(o.data); t.transform(o.matrix_world); idx = []
        for s in (o.data.materials or [None]):
            if s not in mats: mats.append(s)
            idx.append(mats.index(s))
        for f in t.faces: f.material_index = idx[min(f.material_index, len(idx)-1)] if idx else 0
        me = bpy.data.meshes.new('t'); t.to_mesh(me); t.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for s in mats:
        if s: me.materials.append(s)
    for o in objs: bpy.data.objects.remove(o)
    return link(name, me)
def bevel(o, w=.02, seg=2, angle=32, clean=True):
    if clean:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(.4), verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bm.to_mesh(o.data); bm.free()
    md = o.modifiers.new('bev', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(angle); md.use_clamp_overlap = True; md.miter_outer = 'MITER_ARC'; md.harden_normals = False
    apply(o); return o
def smooth(o, angle=35, weighted=True):
    me = o.data
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(angle))
    if weighted:
        md = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 60; apply(o)
    return o
def subsurf(o, lv=2):
    md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = lv; return apply(o)
def tag(o, test, m):
    """give faces passing test(center, normal) in browser axes another material"""
    o.data.materials.append(m); k = len(o.data.materials) - 1
    for p in o.data.polygons:
        c, n = p.center, p.normal
        if test(Vector((c.x, c.z, -c.y)), Vector((n.x, n.z, -n.y))): p.material_index = k
    return o
def origin(o, at):
    v = P(*at); o.data.transform(Matrix.Translation(-v)); o.location = v; return o
def export(path, objs=None, normals=True, uv=False, colors=False):
    if objs is not None:
        for o in list(bpy.context.scene.objects):
            if o not in objs: bpy.data.objects.remove(o)
    full = os.path.join(ROOT, path); os.makedirs(os.path.dirname(full), exist_ok=True)
    kw = {}
    if colors: kw = dict(export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    else: kw = dict(export_vertex_color='NONE')
    bpy.ops.export_scene.gltf(filepath=full, export_format='GLB', export_yup=True, export_apply=True, export_normals=normals, export_texcoords=uv, export_materials='EXPORT', export_animations=False, **kw)
    n = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'); print('exported', path, os.path.getsize(full)//1024, 'KB', n, 'faces')
