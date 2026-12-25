// Downloads a CC0 model or HDRI from Poly Haven and optimizes it for the web.
//   node scripts/asset.mjs model <id> [1k|2k] [textureSize]   -> public/models/<id>.glb
//   node scripts/asset.mjs hdri <id> [1k|2k]                  -> public/hdri/<id>.hdr
//   node scripts/asset.mjs texture <id> [1k|2k]               -> public/textures/<id>/{diff,nor_gl,arm}.webp
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [kind, id, resolution = '2k', textureSize = '1536'] = process.argv.slice(2);
const headers = { 'User-Agent': 'landing-asset-script' };
const get = async (url) => {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
};
const bytes = async (url) => new Uint8Array(await (await get(url)).arrayBuffer());
const save = (file, data) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`${file}: ${Math.round(statSync(file).size / 1024)} KB`);
};

const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json();

if (kind === 'model') {
  const source = files.gltf[resolution].gltf;
  const resources = {};
  await Promise.all(
    Object.entries(source.include).map(async ([name, { url }]) => {
      resources[name] = await bytes(url);
    })
  );
  const json = await (await get(source.url)).json();
  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const document = await io.readJSON({ json, resources });
  const size = Number(textureSize);
  await document.transform(
    dedup(),
    prune(),
    weld(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  save(`public/models/${id}.glb`, await io.writeBinary(document));
} else if (kind === 'hdri') {
  save(`public/hdri/${id}.hdr`, await bytes(files.hdri[resolution].hdr.url));
} else if (kind === 'texture') {
  for (const [map, key] of [['diff', 'Diffuse'], ['nor_gl', 'nor_gl'], ['arm', 'arm']]) {
    const entry = files[key]?.[resolution]?.jpg;
    if (!entry) continue;
    const image = await sharp(await bytes(entry.url)).webp({ quality: 84 }).toBuffer();
    save(`public/textures/${id}/${map}.webp`, image);
  }
} else {
  console.log('usage: asset.mjs model|hdri|texture <id> [1k|2k]');
  process.exitCode = 1;
}
