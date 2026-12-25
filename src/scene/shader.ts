import type { IUniform, Material } from 'three';

interface Patch {
  uniforms?: Record<string, IUniform>;
  vertexHead?: string;
  fragmentHead?: string;
  /** Chunk name -> GLSL placed right after it (or instead of it with a leading '='). */
  vertex?: Record<string, string>;
  fragment?: Record<string, string>;
}

const inject = (source: string, head: string | undefined, chunks: Record<string, string> = {}) => {
  let code = head ? `${head}\n${source}` : source;
  for (const [name, glsl] of Object.entries(chunks)) {
    const include = `#include <${name}>`;
    code = code.replace(include, glsl.startsWith('=') ? glsl.slice(1) : `${include}\n${glsl}`);
  }
  return code;
};

/** Extends a built-in material while keeping its lighting model. */
export const patchMaterial = <T extends Material>(material: T, key: string, patch: Patch): T => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, patch.uniforms);
    shader.vertexShader = inject(shader.vertexShader, patch.vertexHead, patch.vertex);
    shader.fragmentShader = inject(shader.fragmentShader, patch.fragmentHead, patch.fragment);
  };
  material.customProgramCacheKey = () => key;
  return material;
};

export const noiseGlsl = /* glsl */ `
float hash31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){return noise3(p)*.55+noise3(p*2.1+3.)*.28+noise3(p*4.3+7.)*.17;}
`;
