// Voxel da biblioteca (game/lib/vox.ts) -> malha 3D para o three.js.
// Malha "gulosa" só pela ocupação (poucos triângulos) + cor amostrada de uma textura 3D no shader:
// fica idêntico voxel a voxel, mas com custo de caixa. Mesma grade Vox, sem desenhar nada à mão.
import * as THREE from 'three/webgpu';
import { texture3D, positionGeometry, normalGeometry, vec3, step, float } from 'three/tsl';
import { Vox, FLAG, EMIS } from '../lib/vox';

/** 1 tile = 23 voxels (igual ao jogo 2D) */
export const VOX = 1 / 23;

export type Modelo = { geo: THREE.BufferGeometry; mat: THREE.MeshStandardNodeMaterial; w: number; d: number; h: number };

/** malha gulosa por ocupação. Coordenadas: voxel (x, y, z) -> three (X = x, Y = z, Z = y), em unidades de voxel */
export function malhaGulosa(v: Vox): THREE.BufferGeometry {
  const dims = [v.w, v.d, v.h], cheio = (a: number, b: number, c: number) => (v.get(a, b, c) & FLAG) !== 0;
  const pos: number[] = [], nor: number[] = [], ind: number[] = [];
  const P = [0, 0, 0], q = [0, 0, 0];
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, w = (d + 2) % 3, du = dims[u], dv = dims[w], mask = new Int8Array(du * dv);
    q[0] = q[1] = q[2] = 0; q[d] = 1;
    for (P[d] = -1; P[d] < dims[d];) {
      let n = 0;
      for (P[w] = 0; P[w] < dv; P[w]++) for (P[u] = 0; P[u] < du; P[u]++, n++) {
        const a = P[d] >= 0 && cheio(P[0], P[1], P[2]), b = P[d] < dims[d] - 1 && cheio(P[0] + q[0], P[1] + q[1], P[2] + q[2]);
        mask[n] = a === b ? 0 : a ? 1 : -1;
      }
      P[d]++;
      n = 0;
      for (let j = 0; j < dv; j++) for (let i = 0; i < du;) {
        const c = mask[n]; if (!c) { i++; n++; continue; }
        let wl = 1; while (i + wl < du && mask[n + wl] === c) wl++;
        let hl = 1; achar: for (; j + hl < dv; hl++) for (let k = 0; k < wl; k++) if (mask[n + k + hl * du] !== c) break achar;
        const base = [0, 0, 0]; base[d] = P[d]; base[u] = i; base[w] = j;
        const A = [0, 0, 0], B = [0, 0, 0]; A[u] = wl; B[w] = hl;
        const vs = [base, [base[0] + A[0], base[1] + A[1], base[2] + A[2]], [base[0] + A[0] + B[0], base[1] + A[1] + B[1], base[2] + A[2] + B[2]], [base[0] + B[0], base[1] + B[1], base[2] + B[2]]];
        const i0 = pos.length / 3, nn = [0, 0, 0]; nn[d] = c;
        for (const p of vs) { pos.push(p[0], p[2], p[1]); nor.push(nn[0], nn[2], nn[1]); }
        // a troca y<->z espelha o espaço: inverte o sentido de giro do triângulo
        if (c > 0) ind.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2); else ind.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
        for (let l = 0; l < hl; l++) for (let k = 0; k < wl; k++) mask[n + k + l * du] = 0;
        i += wl; n += wl;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(ind);
  return g;
}

/** cores da grade numa textura 3D (alfa marca voxel que brilha) */
export function texturaVox(v: Vox): THREE.Data3DTexture {
  const n = v.g.length, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const c = v.g[i]; if (!c) continue; data[i * 4] = (c >> 16) & 255; data[i * 4 + 1] = (c >> 8) & 255; data[i * 4 + 2] = c & 255; data[i * 4 + 3] = c & EMIS ? 255 : 128; }
  const t = new THREE.Data3DTexture(data, v.w, v.d, v.h);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

export function materialVox(v: Vox, tex = texturaVox(v)): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  // amostra o voxel logo "atrás" da face (meio voxel para dentro)
  const p = positionGeometry.sub(normalGeometry.mul(0.5));
  const uvw = vec3(p.x, p.z, p.y).div(vec3(v.w, v.d, v.h));
  const s = texture3D(tex, uvw);
  m.colorNode = s.rgb;
  m.emissiveNode = s.rgb.mul(step(float(0.9), s.a)).mul(1.6);
  return m;
}

export function modelo(v: Vox): Modelo { return { geo: malhaGulosa(v), mat: materialVox(v), w: v.w, d: v.d, h: v.h }; }

/** malha posicionada: pivô (px, py) em voxels no chão vira a origem; escala para tiles */
export function malhaDe(m: Modelo, px = m.w / 2, py = m.d / 2): THREE.Mesh {
  const mesh = new THREE.Mesh(m.geo, m.mat);
  mesh.position.set(-px * VOX, 0, -py * VOX); mesh.scale.setScalar(VOX);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
