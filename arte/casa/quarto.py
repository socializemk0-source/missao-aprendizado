"""O quarto vazio, em camadas do mesmo tamanho (1660x1380): paredes e pisos.
blender -b --factory-startup -P arte/casa/quarto.py -- <pasta> [paredes,pisos ids|todos] [amostras]
A quina de trás (x=0, y=0, z=0) cai no pixel (830, 540). Quarto de 12x12, parede de 6.
Janela vazada (o céu é desenhado pela tela): parede da direita, y 6.4 a 9.2, z 2 a 4.5."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
N, H, E = 12, 6, .32
JAN = (6.4, 9.2, 2.0, 4.5); PORTA = (7.8, 10.2, 4.75)
TELA = (1660, 1380, (2.34375, 2.34375, 0))

def nos(m): return m.node_tree, m.node_tree.nodes['Principled BSDF']
def textura(tipo, rough=.6, **kw):
    """Material com textura em coordenadas do mundo. kw: escala, cores, giro, valores da textura."""
    m = bpy.data.materials.new(tipo); m.use_nodes = True; nt, b = nos(m); b.inputs['Roughness'].default_value = rough
    g = nt.nodes.new('ShaderNodeNewGeometry'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = kw.get('giro', (0, 0, 0)); nt.links.new(g.outputs['Position'], mp.inputs['Vector'])
    if kw.get('plano'):  # parede: usa (comprimento, altura) como coordenada da textura
        sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cb = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(g.outputs['Position'], sp.inputs[0])
        nt.links.new(sp.outputs[1 if kw['plano'] == 'D' else 0], cb.inputs[0]); nt.links.new(sp.outputs[2], cb.inputs[1]); nt.links.new(cb.outputs[0], mp.inputs['Vector'])
    t = nt.nodes.new(tipo); nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
    for k, v in kw.get('val', {}).items(): t.inputs[k].default_value = v
    for k, v in kw.get('attr', {}).items(): setattr(t, k, v)
    return m, nt, b, t
def tijolos(c1, c2, junta, larg, alt, jt, desloca=.5, plano=None, rough=.55, relevo=.25):
    m, nt, b, t = textura('ShaderNodeTexBrick', rough, plano=plano, val={'Color1': hexa(c1), 'Color2': hexa(c2), 'Mortar': hexa(junta), 'Scale': 1, 'Mortar Size': jt, 'Mortar Smooth': .2, 'Brick Width': larg, 'Row Height': alt}, attr={'offset': desloca})
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if relevo:
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = relevo; bp.inputs['Distance'].default_value = .04; bp.invert = True; nt.links.new(t.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m
R = math.radians
def piso(i):
    if i == 'madeira': return tijolos('#c98a4c', '#b87839', '#8d5727', 3.4, .5, .018, .37)
    if i == 'claro': return tijolos('#d9b985', '#cfa972', '#a98352', 3.4, .5, .016, .37)
    if i == 'lajota': return tijolos('#cf6f42', '#c4633a', '#efd9bb', 1, 1, .05, 0)
    if i == 'mosaico': return tijolos('#c4d6d3', '#6fb3ba', '#dfe6e2', .5, .5, .03, 0)
    if i == 'xadrez': 
        m, nt, b, t = textura('ShaderNodeTexChecker', .3, val={'Color1': hexa('#d9d2c2'), 'Color2': hexa('#3f4a5c'), 'Scale': 1}); nt.links.new(t.outputs['Color'], b.inputs['Base Color']); return m
    if i == 'carpete': return mat('#2f8fa3', .95, bump=1.2)
    if i == 'grama': 
        m, nt, b, t = textura('ShaderNodeTexNoise', .95, val={'Scale': 2.2, 'Detail': 8}); r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = hexa('#5aa63a'); r.color_ramp.elements[1].color = hexa('#93d357'); r.color_ramp.elements[0].position = .4; r.color_ramp.elements[1].position = .62
        nt.links.new(t.outputs[0], r.inputs['Fac']); nt.links.new(r.outputs['Color'], b.inputs['Base Color']); n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 60; bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .7; nt.links.new(n.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal']); return m
    if i == 'pedra': return tijolos('#b9c0c6', '#a3acb4', '#7f8992', 1.6, .8, .04, .5, rough=.8, relevo=.5)
PISOS = ['madeira', 'claro', 'lajota', 'mosaico', 'xadrez', 'carpete', 'grama', 'pedra']
PAREDES = {'creme': '#f6e3bd', 'azul': '#a9d6ee', 'verde': '#b9d9a4', 'rosa': '#f6c3bf', 'listras': '#fdf3dc', 'tijolo': None, 'noite': '#28386b', 'tropical': '#d8efd9'}

def parede_mat(i, lado):
    if i == 'tijolo': return tijolos('#c9684a', '#b95a3e', '#ead9c4', .9, .38, .035, plano=lado, rough=.85, relevo=.6)
    return mat(PAREDES[i], .85)
def corta(o, c):
    bpy.ops.mesh.primitive_cube_add(size=1, location=[(c[k] + c[k + 3]) / 2 for k in range(3)]); q = bpy.context.object; q.scale = [c[k + 3] - c[k] for k in range(3)]; bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new('h', 'BOOLEAN'); b.object = q; b.operation = 'DIFFERENCE'; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='h'); bpy.data.objects.remove(q)

def paredes(i):
    esc = '#7a4a2b'
    d = caixa(-E, -E, -.35, E, N + E, H + .35, parede_mat(i, 'D'), 0); corta(d, (-1, JAN[0], JAN[2], 1, JAN[1], JAN[3]))
    e = caixa(0, -E, -.35, N, E, H + .35, parede_mat(i, 'E'), 0)
    # topo, quinas e rodapé
    caixa(-E - .04, -E - .04, H, E + .08, N + E + .08, .2, esc, .05); caixa(-E - .04, -E - .04, H, N + E + .08, E + .08, .2, esc, .05)
    caixa(-E - .03, N - .02, -.35, E + .06, .16, H + .4, esc, .04); caixa(N - .02, -E - .03, -.35, .16, E + .06, H + .4, esc, .04)
    rod = 'branco' if i not in ('noite', 'tijolo') else '#e9dcc3'
    caixa(0, 0, 0, .07, N, .32, rod, .02); caixa(0, 0, 0, PORTA[0] - .18, .07, .32, rod, .02); caixa(PORTA[1] + .18, 0, 0, N - PORTA[1] - .18, .07, .32, rod, .02)
    if i in ('creme', 'verde', 'rosa', 'azul'):  # meia parede
        m2 = mat({'creme': '#efd3a0', 'verde': '#9cc583', 'rosa': '#eda7a4', 'azul': '#8cc3e2'}[i], .8)
        caixa(0, 0, .3, .035, N, 1.35, m2, 0); caixa(0, 0, .3, PORTA[0] - .18, .035, 1.35, m2, 0); caixa(PORTA[1] + .18, 0, .3, N - PORTA[1] - .18, .035, 1.35, m2, 0)
        caixa(0, 0, 1.62, .1, N, .1, 'branco', .03); caixa(0, 0, 1.62, PORTA[0] - .18, .1, .1, 'branco', .03); caixa(PORTA[1] + .18, 0, 1.62, N - PORTA[1] - .18, .1, .1, 'branco', .03)
    if i == 'listras':
        for k in range(N):
            y = .1 + k; m2 = mat('#f7b98a', .85)
            if y + .5 <= JAN[0] or y >= JAN[1]: caixa(0, y, .3, .012, .5, H - .3, m2, 0)
            else: caixa(0, y, .3, .012, .5, JAN[2] - .3, m2, 0); caixa(0, y, JAN[3], .012, .5, H - JAN[3], m2, 0)
            if y + .5 <= PORTA[0] - .15 or y >= PORTA[1] + .15: caixa(y, 0, .3, .5, .012, H - .3, m2, 0)
            else: caixa(y, 0, PORTA[2], .5, .012, H - PORTA[2], m2, 0)
    if i in ('noite', 'tropical'):
        import random; random.seed(4)
        for lado in 'DE':
            k = 0; feitos = []
            while k < (60 if i == 'noite' else 52):
                u, z = random.uniform(.35, N - .35), random.uniform(.7, H - .35); k += 1
                if lado == 'D' and JAN[0] - .5 < u < JAN[1] + .5 and JAN[2] - .5 < z < JAN[3] + .4: continue
                if lado == 'E' and PORTA[0] - .5 < u < PORTA[1] + .5 and z < PORTA[2] + .5: continue
                if any((u - a) ** 2 + (z - b) ** 2 < (.3 if i == 'noite' else .75) for a, b in feitos): continue
                feitos.append((u, z)); pos = (.01, u, z) if lado == 'D' else (u, .01, z)
                if i == 'noite': r = random.choice((.03, .04, .06, .085)); bola(*pos, r, mat('#ffe9a8', .5, emit=1.0), (.15, 1, 1) if lado == 'D' else (1, .15, 1))
                else:
                    a = random.uniform(0, 6.28); c = random.choice(('#7fc08a', '#58a86e', '#a3d3a0'))
                    for s in (-.55, 0, .55):
                        o = bola(*pos, .34, mat(c, .85), (.03, .36, 1) if lado == 'D' else (.36, .03, 1)); g = a + s; o.rotation_euler = (g, 0, 0) if lado == 'D' else (0, g, 0)
                        d2 = (0, -math.sin(g) * .3, math.cos(g) * .3) if lado == 'D' else (math.sin(g) * .3, 0, math.cos(g) * .3); o.location = Vector(pos) + Vector(d2)
    # porta
    md = madeira('madeira', 'z'); a, b, h = PORTA
    caixa(a, 0, 0, b - a, .1, h, md, .02)
    for z0, z1 in ((.35, 2.1), (2.4, h - .35)): caixa(a + .3, .08, z0, b - a - .6, .07, z1 - z0, madeira('madeira_clara', 'z'), .05)
    for x in (a - .2, b): caixa(x, -.02, 0, .2, .26, h + .2, 'branco', .04)
    caixa(a - .2, -.02, h, b - a + .4, .26, .22, 'branco', .04); bola(b - .3, .26, 2.25, .12, 'dourado'); cil(b - .3, .14, 2.2, .05, .1, 'dourado', .01, rot=(R(90), 0, 0))
    # janela
    y0, y1, z0, z1 = JAN; w = 'branco'
    for (y, z, dy, dz) in ((y0 - .16, z0 - .02, .18, z1 - z0 + .16), (y1 - .02, z0 - .02, .18, z1 - z0 + .16), (y0 - .16, z1 - .02, y1 - y0 + .32, .18)): caixa(-E * .8, y, z, E * .8 + .12, dy, dz, w, .04)
    caixa(-E * .8, y0 - .28, z0 - .16, E * .8 + .36, y1 - y0 + .56, .17, w, .05); caixa(-.18, (y0 + y1) / 2 - .05, z0, .12, .1, z1 - z0, w, .02); caixa(-.18, y0, (z0 + z1) / 2 + .2, .12, y1 - y0, .1, w, .02)
    # cortina
    tubo([(.2, y0 - .55, z1 + .32), (.2, y1 + .55, z1 + .32)], .045, 'dourado')
    for s, y in ((1, y0 - .45), (-1, y1 + .45)):
        for k in range(4): caixa(.12, y + s * k * .17 - .11, z0 - .45, .13, .22, z1 - z0 + .75, mat('laranja' if i not in ('tijolo', 'rosa', 'listras') else 'teal', .85), .07)

def cena_piso(i): return caixa(0, 0, -.35, N, N, .35, piso(i), 0)
def borda(): 
    a = caixa(N, 0, -.36, .14, N + .14, .36, '#7a4a2b', 0); b = caixa(0, N, -.36, N, .14, .36, '#7a4a2b', 0); return [a, b]

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; pasta = a[0]; quais = None if len(a) < 2 or a[1] == 'todos' else a[1].split(','); am = int(a[2]) if len(a) > 2 else 128
    for i in PAREDES:
        if quais and i not in quais: continue
        nova_cena(*TELA, am, None); paredes(i); o = cena_piso('madeira'); o.is_holdout = True
        render(f'{pasta}/parede_{i}.png')
    for i in PISOS:
        if quais and i not in quais: continue
        nova_cena(*TELA, am, None); paredes('creme')
        for o in bpy.data.objects: o.visible_camera = False
        cena_piso(i); borda(); render(f'{pasta}/piso_{i}.png')
