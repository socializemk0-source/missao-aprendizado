"""Renderiza os móveis: blender -b --factory-startup -P arte/casa/render_moveis.py -- <pasta> [ids,separados|todos] [giros] [amostras]
Chão: 4 giros (0..3, de 90 em 90 graus). Parede: 0 = parede da direita, 1 = da esquerda.
O centro da imagem é o centro da base (chão) ou o canto de baixo da peça (parede)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moveis import *
a = sys.argv[sys.argv.index('--') + 1:]; pasta = a[0]
ids = list(CATALOGO) if len(a) < 2 or a[1] == 'todos' else a[1].split(',')
giros = [int(g) for g in a[2]] if len(a) > 2 else None; am = int(a[3]) if len(a) > 3 else 56
for i in ids:
    f, tipo, l, p, h = CATALOGO[i]
    for g in giros or ((0, 1, 2, 3) if tipo == 'chao' else (0, 1)):
        if os.path.exists(f'{pasta}/{i}_{g}.png'): continue
        lado = int(2 * max((l + p) * 32 + 110, h * 78.4 + (l + p) * 16 + 40) if tipo == 'chao' else 2 * max(l * 64 + 70, h * 78.4 + 60, l * 32 + 80))
        nova_cena(lado, lado, (0, 0, 0), am, tipo if tipo == 'chao' else 'parede'); antes = set(bpy.data.objects)
        f(); bpy.context.view_layer.update()
        raiz = bpy.data.objects.new('raiz', None); bpy.context.collection.objects.link(raiz)
        for o in set(bpy.data.objects) - antes - {raiz}:
            if o.parent is None: o.parent = raiz
        if tipo == 'chao':
            for o in list(raiz.children): o.location = o.location - Vector((p / 2, l / 2, 0))
            raiz.rotation_euler = (0, 0, math.radians(90 * g))
        elif g == 1:  # parede da esquerda: encosta em y=0 olhando para +y
            raiz.rotation_euler = (0, 0, math.radians(90)); raiz.location = (l, 0, 0)
            q = bpy.data.objects['apanha']; q.rotation_euler = (math.radians(-90), 0, 0)
        render(f'{pasta}/{i}_{g}.png')
