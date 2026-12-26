"""Base da arte da Casa do Tico (Blender, Cycles): câmera isométrica 2:1,
luz, materiais e formas. Tudo é modelado por código, sem arquivo .blend.

Coordenadas (iguais às da tela, src/casa/iso.ts):
  x cresce para baixo e para a ESQUERDA na tela, y para baixo e para a DIREITA.
  Parede da direita: plano x=0. Parede da esquerda: plano y=0. z é a altura.
  1 unidade = 1 quadrado do piso = 128 px de largura no sprite.
Todo móvel nasce encostado na parede da direita (costas em x=0), olhando para +x.
"""
import bpy, math, os
from mathutils import Vector, Matrix, Euler

TILE = 128
PPU = TILE / math.sqrt(2)  # pixels por unidade

def hexa(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (a,)

COR = dict(
    madeira='#c9803f', madeira_esc='#94541f', madeira_clara='#e6ad6c', creme='#fbeed3', branco='#fbfaf5',
    teal='#1c9fb0', teal_esc='#12707f', laranja='#f5721f', vermelho='#e0453a', amarelo='#fdbd2e', verde='#62b445',
    verde_esc='#38822f', azul='#3b8fe0', azul_esc='#23548f', roxo='#8a63d2', rosa='#f28aa5', preto='#2c3140',
    cinza='#9aa6b2', cinza_claro='#d5dce2', metal='#aeb8c2', dourado='#f2b01e', barro='#c96a3a', barro_esc='#9c4a24',
    papel='#fffaf0', pele='#6b4128')

_mats = {}
def mat(cor, rough=.55, metal=0.0, emit=0.0, alpha=1.0, sss=0.0, bump=0.0):
    k = (cor, rough, metal, emit, alpha, sss, bump)
    if k in _mats: return _mats[k]
    m = bpy.data.materials.new(str(k)); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; rgba = hexa(COR.get(cor, cor))
    b.inputs['Base Color'].default_value = rgba; b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = rgba; b.inputs['Emission Strength'].default_value = emit
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.2, .1, .06)
    if bump:
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 38; n.inputs['Detail'].default_value = 4
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .03
        nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    _mats[k] = m
    return m

def madeira(cor='madeira', eixo='x', escala=1.0):
    k = ('mad', cor, eixo, escala)
    if k in _mats: return _mats[k]
    m = bpy.data.materials.new(str(k)); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .5
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    s = {'x': (.35, 5, 5), 'y': (5, .35, 5), 'z': (5, 5, .35)}[eixo]
    mp.inputs['Scale'].default_value = tuple(v * escala for v in s)
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.6; n.inputs['Detail'].default_value = 3
    r = nt.nodes.new('ShaderNodeValToRGB'); base = hexa(COR.get(cor, cor))
    r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .7
    r.color_ramp.elements[0].color = tuple(c * .72 for c in base[:3]) + (1,); r.color_ramp.elements[1].color = tuple(min(1, c * 1.12) for c in base[:3]) + (1,)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], n.inputs['Vector'])
    nt.links.new(n.outputs['Fac'], r.inputs['Fac']); nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    _mats[k] = m
    return m

def M(m): return m if isinstance(m, bpy.types.Material) else mat(m)

def _fim(o, m, pai=None, suave=True):
    if m is not None: o.data.materials.append(M(m))
    if suave:
        for p in o.data.polygons: p.use_smooth = True
    if pai: o.parent = pai
    return o

def caixa(x, y, z, dx, dy, dz, m, r=.06, pai=None, rot=None):
    """Caixa de cantos redondos: canto mínimo (x,y,z), tamanho (dx,dy,dz)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x + dx / 2, y + dy / 2, z + dz / 2))
    o = bpy.context.object; o.scale = (dx, dy, dz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    r = min(r, dx * .49, dy * .49, dz * .49)
    if r > .004:
        b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 4; b.limit_method = 'NONE'
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False
    if rot: o.rotation_euler = rot
    return _fim(o, m, pai)

def cil(x, y, z, raio, h, m, r=.04, topo=None, pai=None, rot=None, v=48):
    """Cilindro (ou cone, com topo) com base em (x,y,z)."""
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=raio, radius2=raio if topo is None else topo, depth=h, location=(x, y, z + h / 2))
    o = bpy.context.object
    r = min(r, h * .45, raio * .45)
    if r > .004:
        b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 4; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40)
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False
    if rot: o.rotation_euler = rot
    return _fim(o, m, pai)

def bola(x, y, z, r, m, esc=(1, 1, 1), pai=None, rot=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=r, location=(x, y, z))
    o = bpy.context.object; o.scale = esc
    if rot: o.rotation_euler = rot
    return _fim(o, m, pai)

def rosca(x, y, z, R, r, m, rot=None, pai=None, esc=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=48, minor_segments=16, location=(x, y, z))
    o = bpy.context.object
    if rot: o.rotation_euler = rot
    if esc: o.scale = esc
    return _fim(o, m, pai)

def torno(x, y, z, perfil, m, pai=None, v=56):
    """Sólido de revolução: perfil = [(raio, altura), ...] de baixo para cima."""
    vs, fs = [], []
    for (rr, h) in perfil:
        for i in range(v):
            a = 2 * math.pi * i / v; vs.append((rr * math.cos(a), rr * math.sin(a), h))
    for j in range(len(perfil) - 1):
        for i in range(v):
            a, b = j * v + i, j * v + (i + 1) % v; fs.append((a, b, b + v, a + v))
    me = bpy.data.meshes.new('torno'); me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new('torno', me); bpy.context.collection.objects.link(o); o.location = (x, y, z)
    return _fim(o, m, pai)

def tubo(pontos, r, m, pai=None, fechado=False):
    """Tubo suave passando pelos pontos."""
    c = bpy.data.curves.new('tubo', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.use_fill_caps = True
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(pontos) - 1); s.use_cyclic_u = fechado
    for p, q in zip(s.bezier_points, pontos): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('tubo', c); bpy.context.collection.objects.link(o); c.materials.append(M(m))
    if pai: o.parent = pai
    return o

def folha(x, y, z, comp, larg, ang, incl, m, curva=.5, pai=None):
    """Folha curva saindo de (x,y,z): ang em volta do caule, incl para cima."""
    n, vs, fs = 10, [], []
    for i in range(n + 1):
        t = i / n; w = larg * math.sin(math.pi * min(1, t * .93 + .05)) ** .75
        a = incl - curva * t * 1.6; px = comp * t * math.cos(incl - curva * t * .8); pz = comp * t * math.sin(incl - curva * t * .8)
        vs += [(px, -w / 2, pz + w * .16), (px, 0, pz), (px, w / 2, pz + w * .16)]
    for i in range(n):
        a = i * 3; fs += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    me = bpy.data.meshes.new('folha'); me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new('folha', me); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (0, 0, ang)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .025; sb = o.modifiers.new('sb', 'SUBSURF'); sb.levels = sb.render_levels = 1
    return _fim(o, m, pai)

def livro(x, y, z, comp, larg, alt, cor, rot=0, pai=None):
    """Livro deitado, centro (x,y), lombada para +x."""
    p = bpy.data.objects.new('livro', None); bpy.context.collection.objects.link(p); p.location = (x, y, z); p.rotation_euler = (0, 0, rot)
    if pai: p.parent = pai
    caixa(-larg / 2, -comp / 2, 0, larg, comp, alt * .16, cor, .015, p); caixa(-larg / 2, -comp / 2, alt * .84, larg, comp, alt * .16, cor, .015, p)
    caixa(larg / 2 - alt * .2, -comp / 2, 0, alt * .2, comp, alt, cor, .02, p); caixa(-larg / 2 + .02, -comp / 2 + .03, alt * .14, larg - .06, comp - .06, alt * .72, 'papel', .005, p)
    return p

def texto(s, x, y, z, tam, m, rot=(math.radians(90), 0, math.radians(90)), pai=None, esp=.01):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = tam; c.extrude = esp; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    try: c.font = bpy.data.fonts.load('C:/Windows/Fonts/arialbd.ttf', check_existing=True)
    except Exception: pass
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = rot; c.materials.append(M(m))
    if pai: o.parent = pai
    return o

# ---------------------------------------------------------------- cena
def nova_cena(w, h, alvo=(0, 0, 0), amostras=96, sombra='chao'):
    """Cena vazia; o ponto `alvo` fica no centro da imagem w x h."""
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear()
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: pr.compute_device_type = t; pr.get_devices(); break
        except Exception: continue
    for d in pr.devices: d.use = d.type != 'CPU'
    c.device = 'GPU'; c.samples = amostras; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    c.max_bounces = 6; c.transparent_max_bounces = 12
    sc.render.film_transparent = True; sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.use_persistent_data = True
    w0 = bpy.data.worlds.new('w'); sc.world = w0; w0.use_nodes = True; bg = w0.node_tree.nodes['Background']
    bg.inputs[0].default_value = hexa('#dfe9ff'); bg.inputs[1].default_value = .55
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h) / PPU; cam.clip_end = 200
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    co.rotation_euler = Euler((math.radians(60), 0, math.radians(135)))
    co.location = Vector(alvo) + co.rotation_euler.to_matrix() @ Vector((0, 0, 60))
    def sol(dirx, diry, dirz, forca, cor, ang):
        l = bpy.data.lights.new('sol', 'SUN'); l.energy = forca; l.color = hexa(cor)[:3]; l.angle = math.radians(ang)
        o = bpy.data.objects.new('sol', l); sc.collection.objects.link(o); o.rotation_euler = Vector((dirx, diry, dirz)).to_track_quat('-Z', 'Y').to_euler()
    sol(-.42, .34, -1.5, 2.9, '#fff0d8', 22)   # principal: da frente esquerda, de cima
    sol(-.5, -1.0, -.5, .7, '#cfe2ff', 40)
    sol(-1.0, -.1, -.45, .9, '#ffe9cf', 40)  # frente, para o rosto não ficar escuro   # preenchimento pela direita
    if sombra == 'chao': apanha((0, 0, 0), (0, 0, 0))
    elif sombra == 'parede': apanha((0, 0, 0), (0, math.radians(90), 0))
    return sc

def apanha(loc, rot):
    bpy.ops.mesh.primitive_plane_add(size=60, location=loc, rotation=rot); o = bpy.context.object; o.is_shadow_catcher = True; o.name = 'apanha'
    o.data.materials.append(mat('#d9b98c', .9)); return o

def render(caminho):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    bpy.context.scene.render.filepath = caminho; bpy.ops.render.render(write_still=True)
