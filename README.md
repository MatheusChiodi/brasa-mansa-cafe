# Brasa Mansa

Landing page de uma cafeteria que torra o próprio café. A página é uma cena 3D contínua: um punhado de grãos cai na madeira, passa do verde ao torrado, vira pó, e o café enche a xícara até a crema. Tudo é guiado pela rolagem e volta quando se rola para cima.

**A marca é fictícia.** Endereço, preços e pedido são de exemplo, e o formulário não envia nada. Site criado por [Matheus Chiodi](https://www.mchiodi.com).

## Rodar

```sh
npm ci
npm run dev      # desenvolvimento
npm run build    # confere os tipos e gera dist/
npm run preview  # serve dist/
```

## Stack

Vite, React 19, TypeScript, three.js, React Three Fiber, drei, postprocessing, GSAP ScrollTrigger e Lenis. CSS próprio, sem biblioteca de interface.

- `src/scene/journey.ts` transforma a rolagem em momentos da história, e a cena toda é função disso.
- `src/scene/Rig.tsx` guarda o roteiro da câmera, com enquadramento próprio para telas em pé.
- Sem WebGL ou com movimento reduzido, a página usa as imagens de `public/stills`, tiradas da própria cena.

## Modelos e texturas

Os modelos, as texturas e o HDR da sala foram feitos para este site, por código, em `scripts/blender` (Python com `bpy`, `scipy`, `scikit-image` e `pillow`). A queda dos grãos é uma simulação de corpos rígidos gravada em `public/models/spill.bin`. Para refazer:

```sh
export RAW_DIR="$PWD/.shots/raw"
cd scripts/blender
python bean.py && python spill.py && python textures.py && python bread.py && python room.py
python ceramics.py cup && python ceramics.py filter
python cloth.py bag && python cloth.py sack && python cloth.py linen
cd ../.. && node scripts/labels.mjs && node scripts/pack.mjs
```

`scripts/asset.mjs` baixa modelos, HDRIs e texturas CC0 do [Poly Haven](https://polyhaven.com). Nenhum arquivo de lá está em uso nesta versão.

## Fontes

[Sansita](https://fonts.google.com/specimen/Sansita) (Omnibus-Type) e [Familjen Grotesk](https://fonts.google.com/specimen/Familjen+Grotesk) (Familjen STHLM), ambas sob a SIL Open Font License 1.1, servidas de `public/fonts`.
