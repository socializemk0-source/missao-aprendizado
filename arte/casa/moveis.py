"""Os móveis e enfeites da Casa do Tico. Cada função monta um item encostado na
parede da direita (x=0), olhando para +x, dentro de [0,p] x [0,l].
CATALOGO: id -> (função, tipo, l, p, altura). Medidas em quadrados do piso."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *

W = madeira
def pes(l, p, h, m, r=.09, rec=.14, x0=0, topo=None):
    for x in (x0 + rec, x0 + p - rec):
        for y in (rec, l - rec): cil(x, y, 0, r * .75, h, m, .02, topo or r)

# ---- chão
def cama():
    m = W('madeira', 'y'); caixa(.1, .15, .22, 4.65, 2.7, .42, m, .08)
    caixa(.02, .08, 0, .26, 2.84, 1.75, W('madeira', 'y'), .12); caixa(.0, .3, 1.55, .3, 2.4, .32, W('madeira', 'y'), .14); caixa(4.66, .08, 0, .24, 2.84, .98, m, .1)
    caixa(.28, .25, .55, 4.35, 2.5, .42, 'branco', .16)
    caixa(1.75, .16, .68, 2.92, 2.68, .4, 'teal', .17); caixa(1.55, .15, .74, .75, 2.7, .38, 'creme', .16)
    for i in range(3): caixa(2.75 + i * .62, .14, .72, .2, 2.72, .375, 'laranja' if i != 1 else 'amarelo', .1)
    for y in (.42, 1.58): caixa(.42, y, .9, .82, 1.0, .34, '#fffdf6', .16, rot=(0, -.18, 0))
def caixote():
    c = '#d59a5b'; caixa(.18, .15, 0, 1.6, 1.7, 1.15, c, .03); caixa(.16, .86, .02, 1.64, .28, 1.15, '#efd9a8', .02)
    for s, y in ((-1, .14), (1, 1.86)):
        o = caixa(.2, 0, 0, 1.56, .62, .05, '#c98b4c', .015); o.location = (1.0, y + s * .2, 1.3); o.rotation_euler = (s * .75, 0, 0)
    livro(.75, .8, 1.02, .8, .6, .2, 'vermelho', .4); livro(1.1, 1.1, 1.1, .75, .55, .18, 'azul', -.3); texto('LIVROS', 1.79, 1.0, .5, .3, 'barro_esc')
def escrivaninha():
    m = W('madeira', 'y'); caixa(0, 0, 1.52, 2, 4, .18, W('madeira_clara', 'y'), .07); caixa(.1, .1, .1, 1.75, 1.15, 1.44, m, .05); caixa(.1, 3.68, 0, 1.75, .2, 1.54, m, .05); caixa(.1, 1.2, .75, .1, 2.5, .78, m, .03)
    for i in range(3): caixa(1.83, .2, .2 + i * .45, .08, .95, .38, W('madeira_clara', 'y'), .04); bola(1.95, .67, .39 + i * .45, .07, 'dourado')
    for (x, y) in ((.2, .2), (1.65, .2)): caixa(x, y, 0, .12, .95, .12, m, .02)
def cadeira():
    m = W('madeira', 'z'); pes(1.4, 1.4, .92, m, .09, .16, .3); caixa(.3, 0, .88, 1.4, 1.4, .16, W('madeira_clara'), .07); caixa(.36, .07, 1.0, 1.28, 1.26, .16, 'laranja', .08)
    for y in (.14, 1.26): cil(.42, y, .95, .085, 1.35, m, .03)
    for z in (1.5, 1.95): caixa(.36, .1, z, .12, 1.2, .26, W('madeira_clara', 'y'), .06)
def tapete():
    for r, h, c in ((1.95, .05, 'laranja'), (1.6, .062, 'creme'), (1.25, .074, 'teal'), (.85, .086, 'creme'), (.5, .098, 'amarelo')): cil(2, 2, 0, r, h, mat(c, .95, bump=.6), .015, v=72)
def capacho():
    caixa(.2, .1, 0, 1.6, 2.8, .07, mat('#b97a3d', .95, bump=.9), .05); caixa(.34, .24, .03, 1.32, 2.52, .055, mat('#d29a58', .95, bump=.9), .03); texto('FOCO', 1.0, 1.5, .09, .72, 'madeira_esc', (0, 0, math.radians(90)))
def planta():
    torno(1, 1, 0, [(0, 0), (.5, 0), (.56, .05), (.72, .85), (.8, .87), (.8, 1.02), (.68, 1.02), (.66, .9), (0, .9)], 'barro'); cil(1, 1, .8, .64, .12, '#4a2f20', .02)
    for i in range(15):
        a = i * 2.4; folha(1, 1, .92, 1.25 + (i % 3) * .22, .5, a, 1.35 - (i % 4) * .2, mat('verde' if i % 2 else 'verde_esc', .45), .75)
def cacto():
    torno(.5, .5, 0, [(0, 0), (.27, 0), (.36, .42), (.4, .43), (.4, .52), (.32, .52), (0, .46)], 'teal'); cil(.5, .5, .4, .32, .08, '#e2c48c', .01)
    v = mat('#4fae58', .6); 
    for (x, y, z, r, e) in ((.5, .5, .85, .26, 1.8), (.5, .76, .95, .13, 1.6), (.5, .26, .8, .12, 1.5)): bola(x, y, z, r, v, (1, 1, e))
    bola(.5, .5, 1.34, .1, 'rosa'); bola(.5, .78, 1.17, .07, 'rosa')
def luminaria():
    cil(.5, .5, 0, .4, .1, 'madeira_esc', .04); cil(.5, .5, .1, .045, 2.75, 'dourado', .01); torno(.5, .5, 2.5, [(.5, 0), (.28, .72), (.26, .72), (.48, .0)], mat('#ffd98c', .6, emit=.55)); cil(.5, .5, 3.18, .27, .05, 'laranja', .02); rosca(.5, .5, 2.51, .49, .035, 'laranja')
def poltrona():
    c = mat('laranja', .8, bump=.25); caixa(.1, .1, .3, 1.8, 2.3, .55, c, .16); caixa(.05, .1, .55, .6, 2.3, 1.6, c, .26); caixa(.5, .42, .75, 1.38, 1.66, .36, mat('#ff9448', .8, bump=.25), .16)
    for y in (.0, 2.02): caixa(.15, y, .3, 1.75, .48, 1.02, c, .22)
    pes(2.5, 1.9, .34, 'madeira_esc', .1, .25); caixa(.62, .75, 1.05, .28, .95, .85, 'creme', .13, rot=(0, -.22, 0))
def sofa():
    c = mat('teal', .8, bump=.25); caixa(.1, .15, .3, 1.85, 4.7, .5, c, .16); caixa(.02, .15, .5, .62, 4.7, 1.45, c, .26)
    for y in (.52, 2.52): caixa(.5, y, .72, 1.42, 1.94, .38, mat('#35b9c8', .8, bump=.25), .16)
    for y in (0, 4.5): caixa(.12, y, .3, 1.8, .5, 1.05, c, .22)
    pes(5, 1.95, .34, 'madeira_esc', .1, .25); caixa(.6, .75, 1.05, .28, .95, .9, 'amarelo', .13, rot=(.1, -.25, 0)); caixa(.6, 3.35, 1.05, .28, .95, .9, 'laranja', .13, rot=(-.1, -.25, 0))
def estante():
    m, f = W('madeira', 'z'), W('madeira', 'y'); H = 4.7
    caixa(0, 0, 0, 1.1, .14, H, m, .04); caixa(0, 2.86, 0, 1.1, .14, H, m, .04); caixa(0, .05, .05, .08, 2.9, H - .1, W('madeira_esc', 'z'), .01)
    for z in (.08, 1.2, 2.32, 3.44, H - .14): caixa(0, .05, z, 1.1, 2.9, .13, f, .03)
    cs = ['vermelho', 'teal', 'amarelo', 'azul', 'verde', 'laranja', 'roxo', 'creme']; k = 0
    for z in (1.33, 2.45, 3.57):
        y = .22
        lim = 2.75 if z < 2 else (1.75 if z < 3 else 2.2)
        while y < lim:
            w = .15 + (k * 7 % 5) * .03; h = .68 + (k * 5 % 4) * .07
            caixa(.18, y, z, .72, w, h, cs[k * 3 % 8], .025); caixa(.9, y + w * .2, z + h * .7, .01, w * .6, .05, 'dourado', 0); y += w + .015; k += 1
    bola(.55, 2.3, 2.8, .33, 'azul'); cil(.55, 2.3, 2.45, .16, .06, 'dourado', .02); cil(.55, 2.52, 3.57, .16, .26, 'barro', .03)
    for i in range(7): folha(.55, 2.52, 3.8, .45, .2, i * .9, 1.0, 'verde', .7)
    for y in (.2, 1.53): caixa(1.02, y, .24, .1, 1.27, .92, W('madeira_clara', 'z'), .05); bola(1.15, y + (1.1 if y < 1 else .17), .7, .06, 'dourado')
def filtro():
    b = 'barro'; torno(.5, .5, .95, [(0, 0), (.38, 0), (.44, .08), (.46, .75), (.4, .84), (0, .84)], b); torno(.5, .5, 1.8, [(.0, 0), (.4, 0), (.45, .08), (.45, .72), (.48, .74), (.48, .84), (.2, 1.0), (0, 1.02)], b); bola(.5, .5, 2.86, .09, b)
    for z in (1.82, 2.5): rosca(.5, .5, z, .455, .03, 'barro_esc')
    cil(.98, .5, 1.17, .05, .2, 'azul_esc', .02, rot=(0, math.pi / 2, 0)); caixa(1.03, .46, 1.12, .08, .08, .12, 'azul_esc', .02)
    pes(1, 1, .88, W('madeira', 'z'), .08, .16); caixa(.04, .04, .84, .92, .92, .12, W('madeira'), .04)
def ventilador():
    cil(.5, .5, 0, .42, .1, 'branco', .04); cil(.5, .5, .1, .05, 1.8, 'cinza', .02); bola(.42, .5, 2.05, .19, 'branco', (1.4, 1, 1))
    r = (0, math.pi / 2, 0)
    for R in (.62, .48, .34, .2): rosca(.72, .5, 2.05, R, .014, 'cinza', r)
    rosca(.72, .5, 2.05, .64, .035, 'teal', r)
    for i in range(3): bola(.66, .5 + .27 * math.cos(i * 2.09), 2.05 + .27 * math.sin(i * 2.09), .28, mat('#7fd0dc', .3), (.08, .95, .5), rot=(i * 2.09, 0, 0))
    bola(.74, .5, 2.05, .11, 'teal', (.6, 1, 1))
def geladeira():
    c = mat('#f2f4ee', .3); caixa(.1, .1, .12, 1.65, 1.8, 3.75, 'teal', .2); caixa(1.7, .12, .2, .18, 1.76, 2.3, 'teal', .1); caixa(1.7, .12, 2.58, .18, 1.76, 1.2, 'teal', .1)
    for z, h in ((1.2, .95), (2.75, .6)): caixa(1.9, .28, z, .09, .1, h, c, .04)
    for (y, z, k) in ((1.2, 3.35, 'vermelho'), (1.5, 3.1, 'amarelo'), (.95, 2.95, 'verde')): bola(1.89, y, z, .08, k, (.4, 1, 1))
    caixa(1.88, 1.05, 1.55, .02, .55, .7, 'papel', .005, rot=(.08, 0, 0)); pes(2, 1.75, .16, 'preto', .09, .25); cil(.8, 1.0, 3.87, .24, .3, 'barro', .03)
    for i in range(8): folha(.8, 1.0, 4.12, .62, .22, i * .8, .9, 'verde', .9)
def globo():
    cil(.5, .5, 0, .34, .1, 'madeira_esc', .04); cil(.5, .5, .08, .05, .42, 'dourado', .02); o = bola(.5, .5, .98, .42, 'azul')
    for (a, e, r) in ((.3, .2, .24), (.9, -.35, .2), (-.5, .35, .22), (-.1, -.25, .16), (2.2, .2, .28), (3.4, 0, .25), (4.4, .3, .22)): bola(.5 + .27 * math.cos(a) * math.cos(e), .5 + .27 * math.sin(a) * math.cos(e), .98 + .27 * math.sin(e), r, 'verde', (.85, 1, .95))
    rosca(.5, .5, .98, .5, .03, 'dourado', (math.pi / 2, .4, .5))
def notebook():
    caixa(.22, .06, 0, .72, .98, .06, 'cinza_claro', .03); caixa(.3, .13, .055, .4, .84, .012, 'preto', .01); caixa(.76, .4, .056, .14, .3, .01, 'cinza', .005)
    p = bpy.data.objects.new('tela', None); bpy.context.collection.objects.link(p); p.location = (.24, .55, .05); p.rotation_euler = (0, -.25, 0)
    caixa(-.03, -.49, 0, .05, .98, .7, 'cinza_claro', .03, p); caixa(.022, -.44, .05, .008, .88, .6, mat('#1d6fc4', .3, emit=.6), .01, p)
    for i, (w, k) in enumerate(((.5, '#ffffff'), (.62, '#ffd35c'), (.38, '#8be0a0'))): caixa(.031, -.34, .48 - i * .14, .004, w, .06, mat(k, .4, emit=.9), 0, p)
def caneca():
    torno(.5, .5, 0, [(0, 0), (.17, 0), (.19, .03), (.2, .36), (.17, .36), (.16, .3), (0, .3)], 'laranja'); cil(.5, .5, .28, .165, .03, '#4b2a17', .005); rosca(.5, .73, .19, .1, .032, 'laranja', (0, math.pi / 2, 0))
def pilha():
    for i, (c, r, k) in enumerate(((.92, .1, 'azul_esc'), (.86, -.18, 'vermelho'), (.8, .22, 'amarelo'), (.72, -.05, 'verde'))): livro(.5, .5, i * .19, c, .66, .19, k, r)
def ampulheta():
    for z in (0, .82): cil(.5, .5, z, .3, .1, W('madeira', 'x'), .03)
    v = mat('#dff3ff', .05, alpha=.35); torno(.5, .5, .1, [(.2, 0), (.23, .12), (.18, .28), (.03, .37), (.18, .46), (.23, .6), (.2, .73)], v); cil(.5, .5, .11, .18, .14, 'amarelo', .02, .05); cil(.5, .5, .52, .04, .16, 'amarelo', .01, .15)
    for i in range(3): cil(.5 + .25 * math.cos(i * 2.09 + .5), .5 + .25 * math.sin(i * 2.09 + .5), .08, .025, .78, 'dourado', 0)
def vitrola():
    pes(2, 1.5, .75, W('madeira_esc', 'z'), .07, .2); caixa(.05, .05, .7, 1.4, 1.9, .72, W('madeira', 'y'), .08); caixa(1.42, .2, .85, .06, .7, .42, mat('#e8cf9e', .95, bump=1), .02); caixa(1.42, 1.1, .85, .06, .7, .42, mat('#e8cf9e', .95, bump=1), .02)
    cil(.72, .85, 1.42, .56, .05, '#1c1c22', .015); cil(.72, .85, 1.46, .2, .02, 'laranja', .005); tubo([(.35, 1.6, 1.55), (.6, 1.55, 1.62), (.85, 1.2, 1.52)], .03, 'metal'); cil(.35, 1.6, 1.42, .09, .14, 'metal', .02)
    caixa(-.02, .05, 1.45, .08, 1.9, 1.05, mat('#cfe8f5', .1, alpha=.4), .02, rot=(0, -.15, 0))
def tv():
    caixa(.1, .05, 0, 1.3, 2.9, .85, W('madeira', 'y'), .07); 
    for y in (.15, 1.55): caixa(1.38, y, .12, .06, 1.3, .6, W('madeira_clara', 'y'), .04)
    caixa(.35, .35, .85, .75, 2.3, 1.75, 'preto', .16); caixa(1.05, .5, 1.05, .08, 1.65, 1.35, mat('#5bc0eb', .2, emit=.7), .1); caixa(1.12, .62, 1.08, .02, 1.42, .4, mat('#62b445', .4, emit=.6), .02); bola(1.13, 1.0, 1.62, .14, mat('#f5721f', .4, emit=.8), (.2, 1, 1)); bola(1.13, 1.65, 2.05, .12, mat('#ffffff', .4, emit=.8), (.2, 1.7, .7))
    for z in (2.1, 1.75): cil(1.1, 2.4, z, .1, .06, 'cinza', .02, rot=(0, math.pi / 2, 0))
    for y in (-.4, .4): tubo([(.7, 1.5, 2.6), (.7, 1.5 + y * .6, 3.0), (.7, 1.5 + y * 1.4, 3.35)], .025, 'metal')
    caixa(.75, 1.2, .85, .01, .01, .01, 'preto', 0)
def fliperama():
    c = mat('azul_esc', .5); caixa(0, .1, 0, 1.5, 1.8, 1.55, c, .06); caixa(0, .1, 1.5, .95, 1.8, 2.3, c, .06); caixa(0, .1, 3.35, 1.25, 1.8, .62, 'laranja', .08); texto('TICO', 1.27, 1.0, 3.66, .46, mat('#fff3c4', .4, emit=1.2))
    for y in (.04, 1.82): caixa(0, y, 0, 1.45, .14, 1.7, 'amarelo', .05); caixa(0, y, 1.5, 1.1, .14, 2.45, 'amarelo', .05)
    caixa(.88, .3, 1.95, .1, 1.4, 1.3, '#111522', .05, rot=(0, -.12, 0)); caixa(.95, .4, 2.02, .06, 1.2, 1.12, mat('#1f2f7a', .2, emit=.5), .03, rot=(0, -.12, 0))
    for (y, z, k) in ((.6, 2.9, '#ffd35c'), (1.0, 2.9, '#ff6f91'), (1.4, 2.9, '#8be0a0'), (.8, 2.62, '#8be0a0'), (1.2, 2.62, '#ffd35c'), (1.0, 2.2, '#ffffff')): caixa(1.0 - (z - 2.5) * .12, y - .07, z, .05, .15, .12, mat(k, .4, emit=1.1), .01)
    caixa(.85, .2, 1.52, .72, 1.6, .16, 'preto', .04, rot=(0, .14, 0)); cil(1.2, .6, 1.64, .025, .24, 'metal', 0); bola(1.2, .6, 1.92, .09, 'vermelho')
    for i, k in enumerate(('amarelo', 'verde', 'rosa')): cil(1.15 + (i % 2) * .16, 1.05 + i * .2, 1.64, .07, .07, k, .02)
    caixa(1.48, .75, .5, .04, .5, .55, 'cinza', .02); caixa(1.51, .92, .7, .02, .16, .04, 'preto', 0)
def aquario():
    m = W('madeira', 'y'); pes(2.6, 1.3, .3, m, .08, .16); caixa(.05, .05, .28, 1.3, 2.7, .8, m, .06); caixa(1.33, .2, .38, .05, 1.15, .58, W('madeira_clara', 'y'), .03); caixa(1.33, 1.45, .38, .05, 1.15, .58, W('madeira_clara', 'y'), .03)
    caixa(.1, .12, 1.08, 1.2, 2.56, .2, '#eec886', .03); caixa(.12, .14, 1.2, 1.16, 2.52, 1.35, mat('#58c6ec', .08, emit=.18, alpha=.42), .03)
    for i in range(5): tubo([(.4 + (i % 2) * .4, .4 + i * .45, 1.25), (.45 + (i % 2) * .4, .5 + i * .45, 1.65), (.38 + (i % 2) * .4, .42 + i * .45, 2.0 + (i % 3) * .15)], .05, 'verde')
    for (x, y, z, k) in ((1.05, .85, 2.0, 'laranja'), (1.0, 1.85, 1.75, 'amarelo'), (.8, 1.4, 2.2, 'rosa')): bola(x, y, z, .17, mat(k, .4, emit=.2), (.45, 1.15, .75)); o = cil(x, y - .32, z - .1, .13, .18, mat(k, .4, emit=.2), .02, .02); o.location = (x, y - .24, z); o.rotation_euler = (-math.pi / 2, 0, 0); o.scale.x = .4; bola(x + .07, y + .1, z + .03, .03, 'preto')
    for (a, b, c, d, e, f) in ((.06, .08, 2.52, 1.28, 2.64, .1), (.06, .08, 1.04, 1.28, 2.64, .09)): caixa(a, b, c, d, e, f, 'preto', .03)
def rede():
    m = W('madeira_esc', 'z')
    for y in (.25, 4.75):
        s = 1 if y < 1 else -1; tubo([(1, y, .08), (1, y - s * .12, 1.3), (1, y - s * .05, 2.6)], .1, m); caixa(.35, y - .1, 0, 1.3, .2, .16, m, .05)
    caixa(.92, .3, 0, .16, 4.4, .14, m, .04)
    n, vs, fs = 26, [], []
    cs = ['laranja', 'creme', 'teal', 'creme', 'amarelo', 'creme']
    for i in range(n + 1):
        t = i / n; y = .75 + 3.5 * t; q = 4 * t * (1 - t); w = .12 + .72 * q ** .55
        for j in range(9):
            u = j / 8 * 2 - 1; vs.append((1 + u * w, y, 2.12 - 1.18 * q + (abs(u) ** 2) * .42 * q))
    for i in range(n):
        for j in range(8): a = i * 9 + j; fs.append((a, a + 1, a + 10, a + 9))
    me = bpy.data.meshes.new('rede'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('rede', me); bpy.context.collection.objects.link(o)
    for c in cs: me.materials.append(mat(c, .9, bump=.5))
    for k, f in enumerate(me.polygons): f.use_smooth = True; f.material_index = (k // 8) // 2 % 6
    sd = o.modifiers.new('s', 'SOLIDIFY'); sd.thickness = .05
    for (y, y2) in ((.3, .75), (4.7, 4.25)):
        for u in (-1, 0, 1): tubo([(1, y, 2.5), (1 + u * .08, y2, 2.14)], .02, 'creme')
def caramelo():
    c = mat('#d68f45', .85, bump=.4); torno(1, 1, 0, [(0, 0), (.86, 0), (.96, .1), (.98, .32), (.84, .44), (.72, .3), (.7, .16), (0, .14)], mat('azul_esc', .9, bump=.4)); cil(1, 1, .14, .7, .12, 'creme', .05)
    bola(.95, .98, .42, .5, c, (1.05, 1.15, .62)); bola(.72, .62, .4, .3, c, (1, 1, .8)); tubo([(.55, 1.2, .42), (.75, 1.55, .38), (1.15, 1.55, .36)], .085, c)
    bola(1.42, .92, .5, .29, c, (1.05, 1, .85)); bola(1.64, .84, .43, .16, mat('#f0c085', .85), (1.15, 1, .8)); bola(1.8, .79, .47, .06, 'preto'); 
    for y, r in ((.72, .5), (1.14, -.5)): bola(1.34, y, .56, .17, mat('#9b5a22', .85), (.8, .45, 1.1), rot=(r * 1.2, .3, 0))
    for y in (.8, 1.0): tubo([(1.6, y - .05, .56), (1.63, y, .53), (1.58, y + .05, .55)], .018, 'preto')
    for y in (.72, 1.12): bola(1.42, y, .33, .13, mat('#f0c085', .85), (1.6, .8, .6))
def mesa():
    cil(1, 1, .72, .95, .13, W('madeira_clara'), .05, v=64)
    for i in range(3): a = i * 2.09 + .5; o = tubo([(1 + .35 * math.cos(a), 1 + .35 * math.sin(a), .72), (1 + .72 * math.cos(a), 1 + .72 * math.sin(a), 0)], .07, W('madeira', 'z'))
def criado():
    caixa(.1, .08, .2, 1.3, 1.34, 1.1, W('madeira', 'y'), .07); pes(1.5, 1.45, .24, W('madeira_esc', 'z'), .07, .22)
    for z in (.3, .8): caixa(1.38, .18, z, .07, 1.14, .42, W('madeira_clara', 'y'), .04); bola(1.48, .75, z + .21, .06, 'dourado')
def pufe():
    torno(.75, .75, 0, [(0, 0), (.5, 0), (.66, .12), (.72, .35), (.66, .6), (.45, .72), (0, .74)], mat('roxo', .85, bump=.3)); rosca(.75, .75, .36, .7, .03, 'creme')
def lixeira():
    torno(.5, .5, 0, [(0, 0), (.27, 0), (.36, .82), (.39, .84), (.36, .87), (.32, .8), (.25, .1), (0, .1)], 'metal')
    for (x, y, r) in ((.45, .5, .2), (.6, .42, .16), (.5, .65, .15)): bola(x, y, .82, r, mat('papel', .9, bump=1.5))
def mala():
    c = mat('vermelho', .5); caixa(.12, .15, .1, .72, 1.7, 1.25, c, .15); caixa(.1, .45, .08, .76, .14, 1.29, 'madeira_esc', .03); caixa(.1, 1.4, .08, .76, .14, 1.29, 'madeira_esc', .03)
    tubo([(.48, .8, 1.33), (.48, .82, 1.52), (.48, 1.18, 1.52), (.48, 1.2, 1.33)], .045, 'madeira_esc'); bola(.86, 1.05, .8, .2, 'amarelo', (.08, 1, 1)); bola(.86, .75, .45, .14, 'teal', (.1, 1, 1))
    for y in (.3, 1.7): cil(.48, y, 0, .08, .12, 'preto', .02)
def viatura():
    a = '#f7f8fa'; caixa(.18, .12, .16, .74, 1.76, .32, a, .12); caixa(.24, .5, .4, .62, .95, .32, 'preto', .13); caixa(.27, .55, .6, .56, .85, .14, a, .06); caixa(.17, .12, .24, .76, 1.76, .1, 'azul_esc', .02)
    for y in (.45, 1.52):
        for x in (.18, .92): cil(x, y, .02, .19, .12, '#1c1f28', .03, rot=(0, math.pi / 2, 0)).location = (x, y, .19)
    caixa(.32, .82, .73, .2, .3, .1, mat('vermelho', .3, emit=.9), .04); caixa(.56, .82, .73, .2, .3, .1, mat('azul', .3, emit=.9), .04)
    for x in (.32, .76): bola(x, 1.87, .33, .07, mat('#fff3b0', .3, emit=.8), (1, .4, 1))
def balanca():
    d = mat('dourado', .28, .6); cil(.5, .5, 0, .28, .08, 'madeira_esc', .03); cil(.5, .5, .08, .035, .85, d, .01); bola(.5, .5, .98, .07, d); tubo([(.5, .1, .86), (.5, .5, .92), (.5, .9, .86)], .028, d)
    for y in (.1, .9):
        torno(.5, y, .32, [(0, 0), (.12, .02), (.2, .1), (.19, .11), (.1, .04), (0, .03)], d)
        for q in (-.15, .15): tubo([(.5, y, .86), (.5, y + q, .42)], .008, d)
def trofeu():
    d = mat('dourado', .22, .75); caixa(.12, .12, 0, .76, .76, .22, 'madeira_esc', .04); cil(.5, .5, .22, .22, .06, d, .02); cil(.5, .5, .27, .06, .25, d, .02); torno(.5, .5, .5, [(.05, 0), (.2, .08), (.32, .3), (.36, .62), (.38, .64), (.35, .64), (.3, .32), (0, .12)], d)
    for s in (-1, 1): rosca(.5, .5 + s * .38, .86, .16, .035, d, (0, math.pi / 2, 0))
    texto('1', .84, .5, .84, .3, 'vermelho')

# ---- parede (penduradas em x=0; origem no canto de baixo)
def p_relogio():
    r = (0, math.pi / 2, 0); cil(.06, .75, .75, .62, .14, 'laranja', .05, rot=r).location = (.07, .75, .75); cil(.1, .75, .75, .5, .1, 'papel', .02, rot=r).location = (.13, .75, .75)
    for i in range(12): a = i * math.pi / 6; bola(.19, .75 + .4 * math.sin(a), .75 + .4 * math.cos(a), .03, 'preto')
    caixa(.19, .73, .75, .02, .045, .3, 'preto', .01); o = caixa(.19, .73, .75, .02, .04, .22, 'preto', .01); o.location = (.2, .84, .8); o.rotation_euler = (-1.1, 0, 0); bola(.2, .75, .75, .045, 'vermelho')
def p_prateleira():
    caixa(0, 0, .2, .85, 3, .13, W('madeira', 'y'), .04)
    for y in (.35, 2.55): caixa(0, y, -.1, .5, .1, .32, W('madeira_esc'), .03)
    y = .25
    for i, k in enumerate(('teal', 'vermelho', 'amarelo', 'azul', 'verde', 'laranja')): w = .17 + (i % 3) * .03; caixa(.12, y, .33, .56, w, .72 + (i * 5 % 4) * .06, k, .03); y += w + .012
    o = caixa(.12, y, .33, .56, .17, .76, 'roxo', .03); o.location = (.4, y + .22, .7); o.rotation_euler = (.28, 0, 0); cil(.42, 2.4, .33, .2, .28, 'barro', .03)
    for i in range(8): folha(.42, 2.4, .58, .62, .2, i * .8, .8, 'verde', 1.0)
def morro(x, y0, y1, alt, cor):
    n = 24; vs = [(x, y0, .16)] + [(x, y0 + (y1 - y0) * i / n, .16 + (alt - .16) * math.sin(math.pi * i / n) ** .8) for i in range(n + 1)] + [(x, y1, .16)]
    me = bpy.data.meshes.new('morro'); me.from_pydata(vs, [], [tuple(range(len(vs)))]); o = bpy.data.objects.new('morro', me); bpy.context.collection.objects.link(o); me.materials.append(mat(cor, .7))
def p_quadro():
    caixa(0, 0, 0, .13, 2, 1.7, W('madeira', 'y'), .05); caixa(.09, .15, .15, .06, 1.7, 1.4, mat('#8fd3f5', .6), .01)
    morro(.152, .15, 1.45, .95, 'verde'); morro(.158, 1.05, 1.85, .62, 'verde_esc'); bola(.15, 1.4, 1.2, .16, mat('amarelo', .5, emit=.4), (.1, 1, 1)); caixa(.15, .79, .93, .02, .03, .3, 'madeira_esc', 0); caixa(.155, .82, 1.1, .02, .22, .13, 'laranja', .005); caixa(-.01, -.05, -.09, .15, 2.1, .16, W('madeira', 'y'), .05)
def p_mural():
    caixa(0, 0, 0, .1, 3, 1.9, W('madeira_esc', 'y'), .04); caixa(.05, .12, .12, .07, 2.76, 1.66, mat('#cf9a5e', .95, bump=1.2), .01)
    for i, (y, z, w, h, k, r) in enumerate(((.3, 1.0, .55, .6, '#ffe36e', .06), (1.0, .95, .6, .7, 'papel', -.05), (1.8, 1.05, .5, .55, '#ffb0c4', .1), (.4, .28, .6, .5, '#a7e0f2', -.06), (1.2, .25, .55, .55, '#c2ecae', .05), (2.05, .3, .6, .6, 'papel', -.08))): caixa(.125, y, z, .012, w, h, k, .004, rot=(r, 0, 0)); bola(.16, y + w / 2, z + h - .06, .05, ('vermelho', 'azul', 'laranja')[i % 3])
def p_calendario():
    caixa(0, 0, 0, .07, 1.2, 1.5, 'papel', .02); caixa(.02, 0, 1.12, .07, 1.2, .38, 'vermelho', .03)
    for i in range(4):
        for j in range(5): caixa(.07, .12 + j * .2, .12 + i * .24, .012, .13, .14, 'cinza_claro' if (i * 5 + j) % 7 else 'laranja', .004)
    for y in (.3, .9): rosca(.06, y, 1.5, .07, .02, 'preto', (math.pi / 2, 0, 0))
def p_lousa():
    caixa(0, 0, 0, .1, 4, 2.2, 'metal', .05); caixa(.05, .1, .1, .06, 3.8, 2.0, '#fdfefe', .01); caixa(.08, .4, -.04, .22, 1.6, .06, 'metal', .02)
    for i, k in enumerate(('vermelho', 'azul', 'verde')): cil(.2, .6 + i * .35, .02, .04, .28, k, .01, rot=(math.pi / 2, 0, 0)).location = (.2, .6 + i * .4, .06)
    texto('META: POSSE', .125, 2.0, 1.72, .36, 'azul_esc')
    for i, (w, k) in enumerate(((1.7, 'teal'), (1.2, 'laranja'), (1.5, 'verde'))): caixa(.115, .4, 1.12 - i * .34, .01, .16, .16, k, .003); caixa(.115, .7, 1.16 - i * .34, .008, w, .07, 'cinza', .003)
    tubo([(.13, 2.8, .4), (.13, 3.05, .8), (.13, 3.3, .7), (.13, 3.65, 1.25)], .028, 'vermelho')
def p_bandeirinhas():
    tubo([(.06, 0, 1.0), (.06, 1.2, .62), (.06, 2.5, .5), (.06, 3.8, .62), (.06, 5, 1.0)], .02, 'papel')
    for i, k in enumerate(('vermelho', 'amarelo', 'teal', 'laranja', 'verde', 'rosa', 'azul', 'amarelo')):
        y = .3 + i * .625; z = .5 + .5 * ((y - 2.5) / 2.5) ** 2; vs = [(.07, y - .22, z), (.07, y + .22, z), (.07, y + .22, z - .52), (.07, y, z - .36), (.07, y - .22, z - .52)]
        me = bpy.data.meshes.new('b'); me.from_pydata(vs, [], [(0, 1, 2, 3), (0, 3, 4)]); o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o); me.materials.append(mat(k, .8)); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02
def p_medalha():
    caixa(0, 0, 0, .13, 1.3, 1.5, W('madeira_esc', 'y'), .05); caixa(.08, .12, .12, .06, 1.06, 1.26, '#1d3f73', .01); d = mat('dourado', .25, .7); cil(.17, .65, .5, .26, .06, d, .02, rot=(0, math.pi / 2, 0)).location = (.17, .65, .52)
    for s in (-1, 1): caixa(.14, .56 + s * .1, .72, .02, .16, .5, 'laranja' if s > 0 else 'creme', .003, rot=(s * -.25, 0, 0))
    texto('A+', .21, .65, .52, .24, 'barro_esc')
def p_diploma():
    caixa(0, 0, 0, .13, 2, 1.45, mat('dourado', .35, .5), .06); caixa(.08, .14, .14, .06, 1.72, 1.17, 'papel', .01); texto('APROVADO', .145, 1.0, 1.02, .24, 'azul_esc')
    for i, w in enumerate((1.2, 1.0, .8)): caixa(.143, 1 - w / 2, .76 - i * .13, .006, w, .04, 'cinza', 0)
    cil(.15, 1.55, .34, .12, .03, 'vermelho', .01, rot=(0, math.pi / 2, 0)).location = (.16, 1.52, .36)
def p_arandela():
    cil(.06, .5, .5, .2, .08, 'dourado', .02, rot=(0, math.pi / 2, 0)).location = (.05, .5, .5); tubo([(.08, .5, .5), (.35, .5, .42), (.45, .5, .6)], .035, 'dourado'); torno(.45, .5, .6, [(.14, 0), (.3, .42), (.28, .42), (.12, .02)], mat('#ffdf98', .6, emit=.7))
def p_ar():
    c = mat('#f4f7f8', .35); caixa(0, 0, 0, .65, 2.8, .85, c, .16); caixa(.55, .15, .08, .14, 2.5, .12, 'cinza', .03); caixa(.62, 2.2, .5, .06, .3, .08, mat('#5fe08a', .3, emit=1.2), .02); caixa(.61, .2, .3, .06, 2.4, .03, 'cinza_claro', .005)

CATALOGO = {
    # chão: (função, 'chao', largura, profundidade, altura)
    'cama': (cama, 'chao', 3, 5, 1.9), 'caixote': (caixote, 'chao', 2, 2, 1.4), 'escrivaninha': (escrivaninha, 'chao', 4, 2, 1.7),
    'cadeira': (cadeira, 'chao', 1.4, 2, 2.3), 'tapete': (tapete, 'chao', 4, 4, .1), 'capacho': (capacho, 'chao', 3, 2, .08), 'planta': (planta, 'chao', 2, 2, 2.6),
    'luminaria': (luminaria, 'chao', 1, 1, 3.2), 'poltrona': (poltrona, 'chao', 2.5, 2, 2.2), 'sofa': (sofa, 'chao', 5, 2, 2.0), 'estante': (estante, 'chao', 3, 1.2, 4.7),
    'filtro': (filtro, 'chao', 1, 1, 2.9), 'ventilador': (ventilador, 'chao', 1, 1, 2.7), 'geladeira': (geladeira, 'chao', 2, 2, 4.4), 'vitrola': (vitrola, 'chao', 2, 1.5, 2.5),
    'tv': (tv, 'chao', 3, 1.5, 3.3), 'fliperama': (fliperama, 'chao', 2, 1.6, 4.0), 'aquario': (aquario, 'chao', 2.8, 1.4, 2.65), 'rede': (rede, 'chao', 5, 2, 2.7),
    'caramelo': (caramelo, 'chao', 2, 2, .9), 'mesa': (mesa, 'chao', 2, 2, .85), 'criado': (criado, 'chao', 1.5, 1.5, 1.32), 'pufe': (pufe, 'chao', 1.5, 1.5, .75),
    'lixeira': (lixeira, 'chao', 1, 1, 1.0), 'mala': (mala, 'chao', 2, 1, 1.5),
    # pequenos: vão no chão ou em cima de um móvel
    'cacto': (cacto, 'chao', 1, 1, 1.4), 'globo': (globo, 'chao', 1, 1, 1.45), 'computador': (notebook, 'chao', 1.1, 1, .75), 'cafe': (caneca, 'chao', 1, 1, .4), 'pilha': (pilha, 'chao', 1, 1, .8),
    'ampulheta': (ampulheta, 'chao', 1, 1, .95), 'viatura': (viatura, 'chao', 2, 1.1, .85), 'balanca': (balanca, 'chao', 1, 1, 1.05), 'trofeu': (trofeu, 'chao', 1, 1, 1.2),
    # parede: (função, 'parede', largura, 0, altura)
    'relogio': (p_relogio, 'parede', 1.5, 0, 1.5), 'livros': (p_prateleira, 'parede', 3, 0, 1.5), 'quadro': (p_quadro, 'parede', 2, 0, 1.7), 'mural': (p_mural, 'parede', 3, 0, 1.9),
    'calendario': (p_calendario, 'parede', 1.2, 0, 1.6), 'lousa': (p_lousa, 'parede', 4, 0, 2.2), 'bandeirinhas': (p_bandeirinhas, 'parede', 5, 0, 1.1), 'medalha': (p_medalha, 'parede', 1.3, 0, 1.5),
    'diploma': (p_diploma, 'parede', 2, 0, 1.45), 'arandela': (p_arandela, 'parede', 1, 0, 1.1), 'ar': (p_ar, 'parede', 2.8, 0, .9),
}
