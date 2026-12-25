// Turns the raw output of scripts/blender into web assets.
//   RAW_DIR=<dir> node scripts/pack.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const raw = process.env.RAW_DIR ?? '.shots/raw';
const report = (file) => console.log(`${file}: ${Math.round(statSync(file).size / 1024)} KB`);
for (const dir of ['models', 'textures', 'hdri']) mkdirSync(`public/${dir}`, { recursive: true });

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const models = { beans: ['bean'], props: ['cup', 'tools', 'bag', 'sack', 'linen', 'bread'] };
for (const [name, parts] of Object.entries(models)) {
  const doc = await io.read(path.join(raw, `${parts[0]}.glb`));
  for (const part of parts.slice(1)) mergeDocuments(doc, await io.read(path.join(raw, `${part}.glb`)));
  const [scene, ...rest] = doc.getRoot().listScenes();
  for (const other of rest) {
    other.listChildren().forEach((node) => scene.addChild(node));
    other.dispose();
  }
  await doc.transform(unpartition(), dedup(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14 }));
  await io.write(`public/models/${name}.glb`, doc);
  report(`public/models/${name}.glb`);
}

const textures = {
  bean_nor: [1024, 80], bean_mask: [1024, 78], wood_diff: [2048, 82], wood_nor: [2048, 76], wood_rough: [1024, 72], fibre: [512, 80],
  plaster_nor: [1024, 72], plaster_tone: [512, 70], grounds_nor: [1024, 76], grounds_tone: [1024, 70],
  burlap_diff: [1024, 74], burlap_nor: [1024, 74], crema: [1024, 78], bread_diff: [512, 80], bread_nor: [512, 80],
  label_faisca: [1024, 70], label_mansa: [1024, 70], label_ticao: [1024, 70], label_sack: [768, 66],
};
for (const [name, [size, q]] of Object.entries(textures)) {
  const file = `public/textures/${name}.webp`;
  await sharp(path.join(raw, `${name}.png`)).resize({ width: size }).webp({ quality: q, effort: 6 }).toFile(file);
  report(file);
}

// Spill: u16 frames, beans, first pour, unused | f32 extent | scales u8 | positions i16 | rotations i8.
const dump = `
import numpy as np, sys
d = np.load(sys.argv[1]); pos, rot, scale, first = d['pos'], d['rot'], d['scale'], int(d['first'])
keep = np.hypot(pos[:, :, 0], pos[:, :, 2]).max(0) < 17
first = int(keep[:first].sum()); pos, rot, scale = pos[:, keep], rot[:, keep], scale[keep]
sign = np.sign((rot[1:] * rot[:-1]).sum(-1)); sign[sign == 0] = 1
rot[1:] *= np.cumprod(sign, 0)[..., None]
ext = float(np.abs(pos).max())
sys.stdout.buffer.write(np.array([pos.shape[0], pos.shape[1], first, 0], '<u2').tobytes() + np.array([ext], '<f4').tobytes()
  + (scale * 200).round().astype('u1').tobytes() + b'\\0' * (-pos.shape[1] % 4)
  + (pos / ext * 32767).round().astype('<i2').tobytes() + (rot * 127).round().astype('i1').tobytes())
`;
const python = process.env.PYTHON ?? 'python3';
writeFileSync('public/models/spill.bin', execFileSync(python, ['-c', dump, path.join(raw, 'spill.npz')], { maxBuffer: 1e8 }));
report('public/models/spill.bin');
if (existsSync(path.join(raw, 'room.hdr'))) {
  execFileSync(python, ['scripts/blender/pack_hdr.py', path.join(raw, 'room.hdr'), 'public/hdri']);
  for (const f of ['room.hdr', 'room-small.hdr']) report(`public/hdri/${f}`);
}
