// Shared rendering helpers: every lit material goes through fx() so that lamps
// stay inside their own room (cheap light blocking) and walls get corner shading + grime.
import * as THREE from 'three';
export const NP = 5; // lamps lit at once
export const shared = {
  uCamW: { value: new THREE.Matrix4() },
  uRMin: { value: Array.from({ length: NP }, () => new THREE.Vector3(-99, -99, -99)) },
  uRMax: { value: Array.from({ length: NP }, () => new THREE.Vector3(99, 99, 99)) },
  uTime: { value: 0 },
};
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /getPointLightInfo\( pointLight, geometryPosition, directLight \);/,
  `getPointLightInfo( pointLight, geometryPosition, directLight );
   directLight.color *= roomMask( uRMin[ i ], uRMax[ i ] );`);
THREE.ShaderChunk.lights_pars_begin = `
uniform mat4 uCamW;
#if NUM_POINT_LIGHTS > 0
uniform vec3 uRMin[NUM_POINT_LIGHTS]; uniform vec3 uRMax[NUM_POINT_LIGHTS];
float roomMask( vec3 a, vec3 b ){ vec3 p=( uCamW * vec4( -vViewPosition, 1. ) ).xyz; vec3 d=max(a-p,p-b); return 1.-smoothstep(.02,.4,max(d.x,max(d.y,d.z))); }
#endif
` + THREE.ShaderChunk.lights_pars_begin;
const NOISE = `
float h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.1)*.27+n3(p*4.3)*.15+n3(p*9.)*.08;}`;
export function fx(mat, o = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uCamW = shared.uCamW; s.uniforms.uRMin = shared.uRMin; s.uniforms.uRMax = shared.uRMax; s.uniforms.uTime = shared.uTime;
    if (o.arch) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoom; varying vec4 vRoom; varying vec3 vN0;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom=aRoom; vN0=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRoom; varying vec3 vN0;\n' + NOISE)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wp=( uCamW * vec4( -vViewPosition, 1. ) ).xyz; vec3 an=abs(vN0);
        float yy=wp.y+3.; yy-=3.*floor((yy+.02)/3.); float occ=1.;
        float dx=min(wp.x-vRoom.x,vRoom.z-wp.x), dz=min(wp.z-vRoom.y,vRoom.w-wp.z), dy=min(yy,2.7-yy);
        if(an.x<.5) occ*=mix(.38,1.,smoothstep(-.02,.6,dx)); if(an.z<.5) occ*=mix(.38,1.,smoothstep(-.02,.6,dz)); if(an.y<.5) occ*=mix(.42,1.,smoothstep(-.02,.5,dy));
        float gr=fbm(wp*1.3+vN0*7.), g2=fbm(wp*vec3(5.,1.1,5.)+3.);
        float dirt=smoothstep(.42,.72,gr)*.5;
        if(an.y<.5) dirt=max(dirt,smoothstep(.35,.75,g2)*(.35+.6*smoothstep(1.2,0.,yy)+.55*smoothstep(1.8,2.7,yy)));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.34,.27,.19),dirt*${(o.grime ?? 1).toFixed(2)}); diffuseColor.rgb*=occ;`);
    } else {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (o.frag ? NOISE + (o.pars || '') : ''));
      if (o.frag) s.fragmentShader = s.fragmentShader.replace(o.at || '#include <color_fragment>', (o.at || '#include <color_fragment>') + '\n' + o.frag);
      if (o.vert) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\n').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + o.vert);
    }
  };
  mat.customProgramCacheKey = () => JSON.stringify([o.arch, o.grime, o.frag, o.vert]);
  return mat;
}
const TL = new THREE.TextureLoader();
export let loading = [];
export function tex(file, { srgb = true, rep = null, aniso = 8 } = {}) {
  let t;
  loading.push(new Promise((ok) => { t = TL.load('assets/' + file, ok, undefined, () => { console.warn('texture failed', file); ok(); }); }));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (rep) t.repeat.set(...rep);
  return t;
}
