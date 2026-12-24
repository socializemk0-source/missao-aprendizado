"""O Tico em 3D: montado por código, com pose por parâmetros (sem esqueleto).
Medidas internas: 10 = altura do Tico. A raiz aplica a escala do quarto."""
import bpy, math, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *

ESCALA = .285
PELO, PELO_ESC, CREME, PATA = '#dc9544', '#c97a2c', '#f9d9a2', '#6b4535'

def vazio(nome, loc, pai=None):
    e = bpy.data.objects.new(nome, None); bpy.context.collection.objects.link(e); e.location = loc
    if pai: e.parent = pai
    return e

def _misc(a, b, t):
    t = max(0, min(1, t)); t = t * t * (3 - 2 * t); return tuple(x + (y - x) * t for x, y in zip(a, b))

def _elip(p, c, r):  # <1 dentro
    return math.sqrt(sum(((p[i] - c[i]) / r[i]) ** 2 for i in range(3)))

def pelagem(nome='pelo'):
    m = bpy.data.materials.new(nome); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'cor'; nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .75; b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.3, .12, .05); b.inputs['Subsurface Scale'].default_value = .15
    b.inputs['Sheen Weight'].default_value = .35; b.inputs['Sheen Roughness'].default_value = .4; b.inputs['Sheen Tint'].default_value = hexa('#ffdca0')
    tc = nt.nodes.new('ShaderNodeTexCoord'); n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3.2; n.inputs['Detail'].default_value = 5
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .25; bp.inputs['Distance'].default_value = .12
    nt.links.new(tc.outputs['Object'], n.inputs['Vector']); nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def massa(nome, bolas, cor, pai, voxel=.13, lisa=18):
    """Funde bolas (centro, raios) numa malha só e pinta cada vértice por `cor(p)`."""
    objs = []
    for (c, r) in bolas:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1, location=c); o = bpy.context.object; o.scale = r; objs.append(o)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel
    s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = lisa
    bpy.ops.object.convert(target='MESH')
    at = o.data.color_attributes.new('cor', 'FLOAT_COLOR', 'POINT')
    for v, d in zip(o.data.vertices, at.data): d.color = cor(v.co)[:3] + (1,)
    for p in o.data.polygons: p.use_smooth = True
    o.data.materials.append(pelagem(nome)); o.name = nome; o.parent = pai
    return o

class Tico:
    def __init__(s, escala=ESCALA, mochila=True):
        P, E, C, K = (hexa(c) for c in (PELO, PELO_ESC, CREME, PATA))
        s.raiz = vazio('tico', (0, 0, 0)); s.raiz.scale = (escala,) * 3
        s.corpo = vazio('corpo', (0, 0, 0), s.raiz)
        s.tronco = vazio('tronco', (0, 0, 2.0), s.corpo)
        # tronco: pera, barriga creme
        def ct(p):
            t = _elip(p, (1.55, 0, 1.45), (1.35, 1.32, 1.95)); return _misc(C, P, (t - .82) / .3)
        massa('tronco', [((0, 0, .9), (1.55, 1.75, 1.5)), ((.02, 0, 2.3), (1.32, 1.5, 1.6)), ((0, 0, 3.1), (1.0, 1.15, .9))], ct, s.tronco)
        # cabeça
        s.cabeca = vazio('cabeca', (0, 0, 3.35), s.tronco)
        def cc(p):
            t = _elip(p, (1.75, 0, .62), (1.62, 2.05, 1.32)); base = _misc(C, P, (t - .8) / .35)
            n = _elip(p, (2.35, 0, 1.62), (1.0, 1.08, .98)); return _misc(K, base, (n - .93) / .1)
        massa('cabeca', [((0, 0, 1.75), (1.95, 2.2, 1.95)), ((-.1, 0, 2.5), (1.6, 1.75, 1.6)), ((.55, .95, .95), (1.25, 1.2, 1.0)), ((.55, -.95, .95), (1.25, 1.2, 1.0)),
              ((1.35, 0, .95), (1.25, 1.25, .85)), ((2.0, 0, 1.6), (.98, 1.02, .92)), ((1.4, 0, 1.75), (1.1, 1.0, .9))], cc, s.cabeca, .11, 14)
        for lado in (1, -1):
            # narina, orelha, topete, sobrancelha
            bola(2.86, lado * .38, 1.86, .15, mat('#3a2018', .5), (.6, 1, .8), s.cabeca, (0, 0, lado * .4))
            o = vazio('orelha', (-.35, lado * 1.55, 3.45), s.cabeca); o.rotation_euler = (lado * -.45, 0, lado * .25)
            bola(0, 0, .2, .62, mat('#7a4a30', .75), (.55, .9, 1), o); bola(.16, 0, .2, .42, mat('#f08a7a', .7), (.55, .85, 1), o)
            setattr(s, 'orelha' + ('E' if lado > 0 else 'D'), o)
            tubo([(1.2, lado * .72, 3.3), (1.0, lado * 1.0, 3.42), (.78, lado * 1.22, 3.34)], .09, mat('#9a5a25', .8), s.cabeca)
        for (a, comp, inc) in ((-.75, 1.0, 1.0), (-.3, 1.25, 1.2), (.15, 1.35, 1.35), (.6, 1.15, 1.15), (1.0, .9, .95)):
            t = tubo([(.35, a * .4, 3.5), (.62, a * .72, 3.62 + comp * .5), (.3, a * 1.12, 3.55 + comp * .82)], .3, mat('#e8a24c', .75), s.cabeca)
            for bp, r in zip(t.data.splines[0].bezier_points, (1, .85, .12)): bp.radius = r
        # olhos: globo preto brilhante, brilhos e pálpebra (escala z abre/fecha)
        s.olhos, s.palpebras = [], []
        for lado in (1, -1):
            g = vazio('olho', (1.52, lado * 1.12, 2.42), s.cabeca); g.rotation_euler = (0, -.12, lado * .52)
            bola(0, 0, 0, .58, mat('#0d0d12', .12), (.42, .84, 1.06), g)
            bola(.2, .14, .26, .19, mat('#ffffff', .2, emit=1.2), (.5, 1, 1), g); bola(.23, -.16, -.24, .085, mat('#ffffff', .2, emit=1.0), (.5, 1, 1), g)
            f = vazio('fechado', (1.68, lado * 1.12, 2.42), s.cabeca); f.rotation_euler = (0, -.12, lado * .52)
            s.olhos.append(g); s.palpebras.append((f, lado))
            tubo([(.12, -.4, .02), (.2, 0, -.18), (.12, .4, .02)], .075, mat('#4a2a1c', .7), f)
        # boca: sorriso fechado e boca aberta
        s.sorriso = vazio('sorriso', (0, 0, 0), s.cabeca)
        tubo([(2.02, -.85, .78), (2.38, -.42, .58), (2.52, 0, .66), (2.38, .42, .58), (2.02, .85, .78)], .055, mat('#6b3a22', .7), s.sorriso)
        s.boca = vazio('boca', (2.2, 0, .42), s.cabeca)
        bola(0, 0, 0, .62, mat('#7c2420', .5), (.6, 1.1, .85), s.boca); bola(.16, 0, -.18, .42, mat('#f2757a', .5), (.6, 1, .55), s.boca)
        # lenço
        L = mat('#f3661a', .7); rosca(.02, 0, 3.25, 1.18, .33, L, None, s.tronco, (1, 1.08, .95))
        bola(1.38, 0, 2.86, .4, L, (.85, 1.05, .95), s.tronco)
        for lado in (1, -1):
            t = cil(1.42, lado * .1, 2.86, .1, .95, L, .02, .42, s.tronco); t.scale = (.4, 1, 1); t.location = (1.5, lado * .33, 2.35); t.rotation_euler = (lado * (math.pi - .55), .1, 0)
        # mochila
        s.mochila = vazio('mochila', (0, 0, 0), s.tronco)
        T, TE, AZ = mat('#1593a6', .7), mat('#0f7485', .7), mat('#2478d8', .75)
        if mochila:
            caixa(-2.5, -1.3, .15, 1.5, 2.6, 2.75, T, .55, s.mochila); caixa(-2.95, -.85, .35, .8, 1.7, 1.3, TE, .3, s.mochila)
            caixa(-2.62, -1.2, 2.0, 1.5, 2.4, 1.05, TE, .4, s.mochila); caixa(-3.02, -.22, 1.35, .16, .44, .55, mat('#fbc02d', .35), .07, s.mochila)
            o = cil(-1.75, 0, 3.35 - 1.5, .62, 3.0, AZ, .12, pai=s.mochila, rot=(math.pi / 2, 0, 0)); o.location = (-1.75, 0, 3.5)
            for y in (-1.51, 1.51): rosca(-1.75, y, 3.5, .33, .07, mat('#1a5cb0', .7), (math.pi / 2, 0, 0), s.mochila)
            for lado in (1, -1):
                tubo([(-1.1, lado * 1.0, 2.9), (.35, lado * 1.22, 3.2), (1.22, lado * 1.12, 2.2), (.85, lado * 1.42, .9), (-1.0, lado * 1.35, .5)], .2, T, s.mochila)
        # braços e pernas
        s.bracos = {}
        for nome, lado in (('E', 1), ('D', -1)):
            c = bpy.data.curves.new('braco', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 8; c.use_fill_caps = True; c.resolution_u = 16
            sp = c.splines.new('BEZIER'); sp.bezier_points.add(2); o = bpy.data.objects.new('braco', c); bpy.context.collection.objects.link(o); o.parent = s.tronco; c.materials.append(mat(PELO, .75, sss=.1))
            mao = vazio('mao', (0, 0, 0), s.tronco); bola(0, 0, 0, .52, mat(PATA, .7), (1, .92, 1.02), mao)
            for k in (-1, 0, 1): bola(.36, k * .26, -.12, .2, mat(PATA, .7), (1.1, 1, 1), mao)
            s.bracos[nome] = (lado, sp, mao)
        s.pernas = {}
        for nome, lado in (('E', 1), ('D', -1)):
            q = vazio('perna', (0, lado * .85, 2.1), s.corpo)
            massa('coxa', [((0, 0, -.5), (.95, .85, 1.1)), ((.02, 0, -1.2), (.72, .68, .75))], lambda p: P, q, .13, 8)
            pe = vazio('pe', (0, 0, -1.72), q); bola(.22, 0, 0, .7, mat(PATA, .7), (1.22, .95, .55), pe)
            for k in (-1, 0, 1): bola(.86, k * .36, -.08, .27, mat(PATA, .7), (.95, .95, .95), pe)
            s.pernas[nome] = (q, pe)
        s.pose()

    def braco(s, nome, cotovelo, mao, giro=(0, 0, 0)):
        """Pontos em medidas do tronco, para o lado esquerdo (y > 0); o direito espelha."""
        lado, sp, m = s.bracos[nome]; ombro = (.05, 1.15, 2.55)
        for p, q, r in zip(sp.bezier_points, (ombro, cotovelo, mao), (.62, .56, .42)):
            p.co = (q[0], q[1] * lado, q[2]); p.radius = r; p.handle_left_type = p.handle_right_type = 'AUTO'
        m.location = (mao[0], mao[1] * lado, mao[2]); m.rotation_euler = (giro[0] * lado, giro[1], giro[2] * lado)

    # poses de braço: (cotovelo, mão, giro)
    ALCA = ((.35, 2.05, 1.35), (1.35, 1.35, 1.75), (0, 0, -.6))
    SOLTO = ((.05, 2.0, 1.55), (.25, 2.05, .45), (0, .5, 0))
    ACENO = ((.3, 2.35, 2.75), (.55, 2.65, 4.3), (0, -1.2, 0))
    FESTA = ((.1, 2.4, 3.2), (.2, 2.45, 4.9), (0, -1.4, 0))
    LIVRO = ((.6, 1.9, 1.35), (1.85, .95, 1.75), (0, 0, -.9))

    def pose(s, *, abre=1.0, boca=0.0, E=ALCA, D=ALCA, pernaE=0.0, pernaD=0.0, sobe=0.0, incl=0.0, lado=0.0, cab=(0, -.12, 0), estica=1.0, orelha=0.0, peE=0.0, peD=0.0, vira=0.0):
        s.corpo.location = (0, 0, sobe); s.corpo.scale = (1 / math.sqrt(estica), 1 / math.sqrt(estica), estica)
        s.tronco.rotation_euler = (lado, incl, 0); s.cabeca.rotation_euler = cab
        s.braco('E', *E); s.braco('D', *D)
        for n, a, b in (('E', pernaE, peE), ('D', pernaD, peD)):
            q, pe = s.pernas[n]; q.rotation_euler = (0, a, 0); pe.rotation_euler = (0, b, 0)
        for g in s.olhos: g.scale = (1, 1, max(.02, abre)) if abre > .15 else (0, 0, 0)
        for f, _ in s.palpebras: f.scale = (1, 1, 1) if abre <= .15 else (0, 0, 0)
        s.boca.scale = (1, 1, boca) if boca > .05 else (0, 0, 0); s.sorriso.scale = (0, 0, 0) if boca > .05 else (1, 1, 1)
        s.orelhaE.rotation_euler.x = -.45 - orelha; s.orelhaD.rotation_euler.x = .45 + orelha

if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--') + 1]
    nova_cena(1200, 420, (0, 0, 1.1), 64)
    for i, (rz, kw) in enumerate(((0, {}), (90, dict(boca=1, D=Tico.ACENO)), (180, {}), (270, {}))):
        t = Tico(); t.raiz.location = ((1.5 - i) * 2.05, (i - 1.5) * 2.05, 0); t.raiz.rotation_euler = (0, 0, math.radians(rz)); t.pose(**kw)
    render(out)
