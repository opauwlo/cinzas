// Personagem em voxel animado: cada quadro dos clipes do rig (game/lib/humano.ts) vira uma malha.
import * as THREE from 'three/webgpu';
import { montarHumano, poseHumano, CLIPES_HUMANO, CX, CY, type RecHumano } from '../lib/humano';
import { modelo, VOX, type Modelo } from './malha';

export type Boneco = { raiz: THREE.Group; mesh: THREE.Mesh; tocar(clip: string, dt: number, vel?: number): void };

export function criarBoneco(r: RecHumano, clipes = ['parado', 'andar', 'correr']): Boneco {
  const quadros: Record<string, Modelo[]> = {};
  for (const c of clipes) { const n = CLIPES_HUMANO[c]?.n ?? 1; quadros[c] = Array.from({ length: n }, (_, i) => modelo(montarHumano(r, poseHumano(c, i, r)))); }
  const raiz = new THREE.Group(), q0 = quadros[clipes[0]][0], mesh = new THREE.Mesh(q0.geo, q0.mat);
  // o rig olha para +x e tem o pé em (CX, CY); centraliza o pé na origem
  mesh.position.set(-CX * r.esc * VOX, 0, -CY * r.esc * VOX); mesh.scale.setScalar(VOX); mesh.castShadow = true; mesh.receiveShadow = true;
  raiz.add(mesh);
  let clipAtual = clipes[0], t = 0;
  return {
    raiz, mesh,
    tocar(clip, dt, vel = 1) {
      if (!quadros[clip]) clip = clipes[0];
      if (clip !== clipAtual) { clipAtual = clip; t = 0; }
      const fps = clip === 'parado' ? 2.5 : 8 * vel; t += dt * fps;
      const qs = quadros[clip], q = qs[Math.floor(t) % qs.length];
      if (mesh.geometry !== q.geo) { mesh.geometry = q.geo; mesh.material = q.mat; }
    },
  };
}
