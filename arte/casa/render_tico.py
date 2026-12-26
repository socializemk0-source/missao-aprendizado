"""Quadros das animações do Tico: blender -b --factory-startup -P arte/casa/render_tico.py -- <pasta> [anims|todas] [amostras]
Direções: 0 = para baixo e à esquerda (+x), 1 = para baixo e à direita (+y), 2 e 3 = de costas.
Quadro de 300x340; os pés ficam no pixel (150, 280)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tico import *
LG, AT = 300, 340
S, C, PI2 = math.sin, math.cos, math.pi * 2
T = Tico
def mist(a, b, t): return tuple(tuple(x + (y - x) * t for x, y in zip(p, q)) for p, q in zip(a, b))
def suave(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)

def andar(t, _):
    a = t * PI2; k = S(a)
    f = lambda v: ((.05 + v * .35, 2.0, 1.55), (.25 + v * 1.15, 1.95, .55 + abs(v) * .25), (0, .5 - v * .4, 0))
    return dict(pernaE=-.62 * k, pernaD=.62 * k, peE=.35 * max(0, C(a)) + .3 * k, peD=.35 * max(0, -C(a)) - .3 * k, E=f(-k), D=f(k), sobe=.24 * abs(C(a)), lado=.05 * k, cab=(-.05 * k, -.1, 0), incl=.05, orelha=.1 * S(2 * a))
def parado(t, _):
    a = t * PI2; pisca = .1 if .70 < t < .80 else 1
    return dict(estica=1 + .018 * S(a), cab=(.03 * S(a), -.12 + .03 * C(a), 0), abre=pisca, orelha=.12 if .3 < t < .42 else 0)
def frente(d, m, o): return dict(E=m, D=o) if d == 0 else dict(D=m, E=o)  # o braço de perto da câmera
def aceno(t, d):
    a = t * PI2; v = S(2 * a); m = ((.3, 2.35, 2.75), (.55, 2.6 + v * .55, 4.25), (v * .35, -1.2, 0))
    return dict(frente(d, m, T.SOLTO), boca=1, cab=(.08, -.14, .05 * v), sobe=.08 * abs(v), estica=1 + .02 * v)
def festa(t, _):
    p = t; h = S(math.pi * (p - .2) / .6) if .2 < p < .8 else 0; ag = suave(p / .2) if p < .2 else (suave((1 - p) / .2) if p > .8 else 0)
    b = mist(T.SOLTO, T.FESTA, suave(p / .3) if p < .3 else (1 if p < .75 else suave((1 - p) / .25)))
    return dict(E=b, D=b, boca=1, sobe=1.5 * h, estica=1 - .13 * ag + .06 * h, pernaE=-.35 * h, pernaD=.35 * h, cab=(0, -.16 - .12 * h, 0), abre=1 if h < .6 else .1)
SENTA = dict(pernaE=-1.35, pernaD=-1.35, peE=-.1, peD=.0, sobe=-1.28)
def ler(t, _):
    a = t * PI2; pisca = .1 if .55 < t < .65 else 1
    return dict(SENTA, E=T.LIVRO, D=T.LIVRO, cab=(0, .16, .16 * S(a)), abre=pisca, estica=1 + .012 * S(a))
def dormir(t, _):
    a = t * PI2; m = ((.35, 1.95, 1.3), (1.2, .55, .9), (0, 0, -.9))
    return dict(SENTA, E=m, D=m, abre=0, cab=(.2, .22 + .05 * S(a), 0), estica=1 + .03 * S(a))
def cafe(t, d):
    g = suave(t / .3) if t < .3 else (1 if t < .6 else suave((.95 - t) / .3)); m = mist(((.45, 2.0, 1.3), (1.65, 1.35, 1.6), (0, 0, -.5)), ((.75, 1.95, 1.9), (2.35, .55, 3.35), (0, -.5, -.6)), g)
    return dict(frente(d, m, T.SOLTO), cab=(0, -.12 - .16 * g, 0), abre=.1 if g > .8 else 1, estica=1 + .01 * S(t * PI2))
def olhar(t, _):
    v = S(t * PI2); return dict(cab=(0, -.16, .55 * v), D=T.ALCA, E=T.ALCA, abre=.1 if abs(v) < .2 else 1, orelha=.1 * abs(v))
ANIMS = {'andar': (andar, 8, 4), 'parado': (parado, 10, 2), 'aceno': (aceno, 8, 2), 'festa': (festa, 10, 2), 'ler': (ler, 8, 2), 'dormir': (dormir, 8, 2), 'cafe': (cafe, 10, 2), 'olhar': (olhar, 8, 2)}

def acessorios(t, nome, lado='E'):
    if nome == 'ler':
        l = vazio('livro', (2.15, 0, 1.95), t.tronco); l.rotation_euler = (0, -.95, 0)
        for s in (1, -1):
            f = vazio('aba', (0, 0, 0), l); f.rotation_euler = (s * .22, 0, 0)
            caixa(-.75, 0 if s > 0 else -1.05, -.09, 1.5, 1.05, .1, '#2478d8', .03, f); caixa(-.68, .03 if s > 0 else -.99, 0, 1.36, .96, .1, 'papel', .02, f)
    if nome == 'cafe':
        m = vazio('caneca', (.45, 0, .1), t.bracos[lado][2]); torno(0, 0, 0, [(0, 0), (.36, 0), (.4, .05), (.42, .85), (.35, .85), (.33, .7), (0, .7)], mat('#fff7e6', .4), m); cil(0, 0, .66, .34, .05, '#4b2a17', 0, pai=m); rosca(.0, -.5, .42, .22, .07, mat('#fff7e6', .4), (0, math.pi / 2, 0), m)
    if nome == 'dormir':
        g = vazio('gorro', (-.35, .1, 3.35), t.cabeca); g.rotation_euler = (-.12, -.3, 0); rosca(0, 0, 0, 1.12, .24, mat('creme', .9, bump=.6), None, g)
        o = tubo([(0, 0, 0), (-.15, 0, 1.0), (-.8, .6, 1.55), (-1.0, 1.5, 1.05)], 1.12, mat('#3b6fc4', .85), g)
        for p, r in zip(o.data.splines[0].bezier_points, (1, .72, .4, .14)): p.radius = r
        bola(-1.02, 1.62, .85, .3, 'creme', pai=g)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; pasta = a[0]; quais = list(ANIMS) if len(a) < 2 or a[1] == 'todas' else a[1].split(','); am = int(a[2]) if len(a) > 2 else 64
    for nome in quais:
        f, n, dirs = ANIMS[nome]
        nova_cena(LG, AT, (0, 0, 0), am, None)
        # pés em (150, 280): centro da imagem 110 px acima do chão
        cam = bpy.context.scene.camera; cam.location += Vector((0, 0, 110 / PPU / C(math.radians(30))))
        t = Tico(mochila=nome not in ('dormir', 'ler'))
        if nome != 'cafe': acessorios(t, nome)
        for d in range(dirs):
            if nome == 'cafe':
                for o in [o for o in bpy.data.objects if o.name.startswith('caneca')]:
                    for q in list(o.children): bpy.data.objects.remove(q)
                    bpy.data.objects.remove(o)
                acessorios(t, nome, 'ED'[d])
            t.raiz.rotation_euler = (0, 0, math.radians(90 * d))
            for k in range(n): t.pose(**f(k / n, d)); render(f'{pasta}/{nome}_{d}_{k:02d}.png')
