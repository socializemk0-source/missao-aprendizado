"""Transforma os PNG do Blender nos arquivos do app: recorta, clareia a sombra,
salva WebP em public/casa/ e escreve src/casa/arte.json (tamanho e ponto de
apoio de cada recorte, em pixels do quarto de 1660x1380).

Uso: python arte/casa/empacotar.py <pasta com moveis/ tico/ quarto/>
"""
import json, re, sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

ORIGEM = Path(sys.argv[1])
RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / 'public' / 'casa'
PE = (150, 280)  # onde o Tico pisa, no quadro de 300x340


def limpa(im):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    rgb, alfa = a[..., :3], a[..., 3]
    # Sombra: preto semitransparente. Vira marrom e mais leve, para assentar em qualquer piso.
    sombra = (rgb.max(-1) < 26) & (alfa < 235)
    alfa[sombra] *= .62
    rgb[sombra] = (48, 26, 14)
    alfa[alfa < 7] = 0
    return Image.fromarray(np.dstack([rgb, alfa]).astype(np.uint8), 'RGBA')


def salva(im, destino, q=86):
    destino.parent.mkdir(parents=True, exist_ok=True)
    im.save(destino, 'WEBP', quality=q, alpha_quality=90, method=5)


def movel(p):
    im = limpa(Image.open(p))
    x0, y0, x1, y1 = im.getchannel('A').getbbox()
    salva(im.crop((x0, y0, x1, y1)), SAIDA / 'moveis' / f'{p.stem}.webp')
    return p.stem, [x1 - x0, y1 - y0, round(im.width / 2 - x0, 1), round(im.height / 2 - y0, 1)]


def anima(item):
    nome, arquivos = item
    dirs, n = max(d for d, _ in arquivos) + 1, max(k for _, k in arquivos) + 1
    quadros = {c: limpa(Image.open(p)) for c, p in arquivos.items()}
    caixas = np.array([q.getchannel('A').getbbox() for q in quadros.values()])
    x0, y0 = caixas[:, :2].min(0) - 1
    x1, y1 = caixas[:, 2:].max(0) + 1
    x0, y0, w, h = int(x0), int(y0), int(x1 - x0), int(y1 - y0)
    folha = Image.new('RGBA', (w * n, h * dirs))
    for (d, k), q in quadros.items():
        folha.paste(q.crop((x0, y0, x0 + w, y0 + h)), (k * w, d * h))
    salva(folha, SAIDA / 'tico' / f'{nome}.webp')
    return nome, {'w': w, 'h': h, 'ox': PE[0] - x0, 'oy': PE[1] - y0, 'n': n, 'dirs': dirs}


def quarto(p):
    im = Image.open(p).convert('RGBA')
    assert im.size == (1660, 1380), (p, im.size)
    salva(im, SAIDA / 'quarto' / f'{p.stem.replace("_", "-")}.webp', 84)
    corte = (640, 760, 1020, 1000) if p.stem.startswith('piso') else (640, 130, 1020, 370)
    salva(im.crop(corte).resize((190, 120), Image.LANCZOS), SAIDA / 'quarto' / f'{p.stem.replace("_", "-")}-mini.webp', 80)


if __name__ == '__main__':
    anims = defaultdict(dict)
    for p in (ORIGEM / 'tico').glob('*_*_*.png'):
        m = re.fullmatch(r'(\w+?)_(\d)_(\d\d)', p.stem)
        if m: anims[m[1]][int(m[2]), int(m[3])] = p
    with ThreadPoolExecutor(4) as t:
        moveis = dict(t.map(movel, sorted((ORIGEM / 'moveis').glob('*_[0-3].png'))))
        tico = dict(t.map(anima, sorted(anims.items())))
        list(t.map(quarto, sorted((ORIGEM / 'quarto').glob('*.png'))))
    destino = RAIZ / 'src' / 'casa' / 'arte.json'
    destino.parent.mkdir(exist_ok=True)
    linhas = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(moveis.items()))
    anim = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(tico.items()))
    destino.write_text('{\n  "moveis": {\n' + linhas + '\n  },\n  "tico": {\n' + anim + '\n  }\n}\n', encoding='utf-8', newline='\n')
    total = sum(f.stat().st_size for f in SAIDA.rglob('*.webp'))
    print(len(moveis), 'móveis ·', len(tico), 'animações ·', round(total / 1e6, 2), 'MB')
