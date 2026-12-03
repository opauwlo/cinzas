// Monta uma zona do jogo (game/zona.ts) como cena three.js: chão assado, paredes instanciadas,
// portas, peças, flora e luzes. Tudo sai da mesma biblioteca procedural do jogo 2D.
import * as THREE from 'three/webgpu';
import { W, H, T, idx, type Zona, type Prop } from '../zona';
import { corChao, radiacao } from '../chao';
import { mix } from '../lib/cor';
import { estrVox, propVox, type RecEstr, type RecProp } from '../lib/props';
import { floraVox, type RecFlora } from '../lib/flora';
import { modelo, malhaDe, VOX, type Modelo } from './malha';

const cache = new Map<string, Modelo>();
function modeloDe(rec: RecEstr | RecProp | RecFlora): Modelo {
  const k = JSON.stringify(rec); let m = cache.get(k);
  if (!m) { m = modelo(rec.tipo === 'estr' ? estrVox(rec) : rec.tipo === 'prop' ? propVox(rec) : floraVox(rec)); cache.set(k, m); }
  return m;
}

export type Porta = { i: number; x: number; y: number; horiz: boolean; aberta: boolean; mesh: THREE.Mesh; grupo: THREE.Group };
export type PeçaProp = { p: Prop; grupo: THREE.Group; cx: number; cy: number };
export type Paredes = { mesh: THREE.InstancedMesh; tiles: number[] }[];
export type Mundo3D = {
  grupo: THREE.Group; paredes: Paredes; portas: Porta[]; props: PeçaProp[]; luzes: { luz: THREE.PointLight; noite: boolean; f: number }[];
  abrir(d: Porta, aberta: boolean): void;
  /** recorte: paredes perto do jogador e entre ele e a câmera ficam baixas */
  recortar(px: number, py: number): void;
};

/** chão: cada tile vira PX x PX pixels com a mesma função de cor do jogo 2D (inclui radiação) */
function chao(z: Zona, PX = 8): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = W * PX; c.height = H * PX;
  const g = c.getContext('2d')!, img = g.createImageData(c.width, c.height), d = img.data;
  const radiavel = (t: number) => t === T.TERRA || t === T.ENTULHO || t === T.GRAMA || t === T.AREIA || t === T.FLORESTA || t === T.LAMA || t === T.AGUA_RASA;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = z.tipos[idx(x, y)];
    for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
      const u = (i + 0.5) / PX, v = (j + 0.5) / PX, gx = x + u, gy = y + v;
      let col = corChao(z, t, gx, gy, x, y, u, v);
      const r = radiacao(z, gx, gy); if (r > 0.06 && radiavel(t)) col = mix(col, 0x7fae2c, Math.min(0.7, 0.25 + r * 0.5));
      const o = ((y * PX + j) * c.width + x * PX + i) * 4; d[o] = (col >> 16) & 255; d[o + 1] = (col >> 8) & 255; d[o + 2] = col & 255; d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.position.set(W / 2, 0, H / 2); m.receiveShadow = true;
  return m;
}

export function construirMundo(z: Zona): Mundo3D {
  const grupo = new THREE.Group();
  grupo.add(chao(z));

  // ---- paredes, janelas e ruínas: uma malha instanciada por variante
  const porVar = new Map<string, { rec: RecEstr; tiles: number[] }>();
  for (let i = 0; i < W * H; i++) {
    const t = z.tipos[i]; if (t !== T.PAREDE && t !== T.JANELA && t !== T.RUINA) continue;
    const n = t === T.JANELA ? 'janela' : t === T.RUINA ? 'ruina' : 'parede', estilo = z.estilo[i] % 4, sem = n === 'ruina' ? i % 5 : 1;
    const k = `${n}|${estilo}|${sem}`; let e = porVar.get(k); if (!e) porVar.set(k, e = { rec: { tipo: 'estr', n, estilo, alto: 'a', sem }, tiles: [] });
    e.tiles.push(i);
  }
  const paredes: Paredes = [], mtx = new THREE.Matrix4();
  for (const { rec, tiles } of porVar.values()) {
    const m = modeloDe(rec), mesh = new THREE.InstancedMesh(m.geo, m.mat, tiles.length);
    tiles.forEach((i, k) => { mtx.makeScale(VOX, VOX, VOX).setPosition(i % W, 0, Math.floor(i / W)); mesh.setMatrixAt(k, mtx); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
    grupo.add(mesh); paredes.push({ mesh, tiles });
  }

  // ---- portas
  const portas: Porta[] = [];
  for (let i = 0; i < W * H; i++) {
    if (z.tipos[i] !== T.PORTA) continue;
    const x = i % W, y = Math.floor(i / W), horiz = z.tipos[idx(x - 1, y)] === T.PAREDE || z.tipos[idx(x + 1, y)] === T.PAREDE;
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, y + 0.5); if (!horiz) g.rotation.y = Math.PI / 2;
    const mesh = malhaDe(modeloDe({ tipo: 'estr', n: 'porta', estilo: 0, alto: 'a', sem: 0 })); g.add(mesh); grupo.add(g);
    portas.push({ i, x, y, horiz, aberta: false, mesh, grupo: g });
  }

  // ---- peças (móveis, carros, baú, bancada…)
  const props: PeçaProp[] = [], luzes: Mundo3D['luzes'] = [];
  for (const p of z.props) {
    const m = modeloDe(p.rec), g = new THREE.Group(), cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    g.position.set(cx, 0, cy); if (p.rec.o === 1) g.rotation.y = -Math.PI / 2;
    g.add(malhaDe(m)); grupo.add(g); props.push({ p, grupo: g, cx, cy });
    if (p.luz && luzes.length < 8) { const l = new THREE.PointLight(p.luz.cor, 0, p.luz.r * 1.6, 1.6); l.position.set(cx, 1.1, cy); grupo.add(l); luzes.push({ luz: l, noite: p.luz.noite, f: p.luz.f }); }
  }

  // ---- flora
  for (const f of z.flora) {
    if (f.cortada) continue;
    const g = new THREE.Group(); g.position.set(f.x, 0, f.y); g.rotation.y = ((f.id * 2654435761) % 4) * (Math.PI / 2);
    g.add(malhaDe(modeloDe(f.rec))); grupo.add(g);
  }

  // ---- itens soltos: um brilho pequeno no chão
  const matSolto = new THREE.MeshStandardMaterial({ color: 0xd8c27a, emissive: 0x6a5a20, roughness: 0.6 });
  const geoSolto = new THREE.BoxGeometry(0.22, 0.12, 0.22);
  for (const s of z.soltos) { const m = new THREE.Mesh(geoSolto, matSolto); m.position.set(s.x, 0.06, s.y); m.castShadow = true; grupo.add(m); }

  const portaAberta = modeloDe({ tipo: 'estr', n: 'portaA', estilo: 0, alto: 'a', sem: 0 }), portaFechada = modeloDe({ tipo: 'estr', n: 'porta', estilo: 0, alto: 'a', sem: 0 });
  let baixas = new Set<string>();
  return {
    grupo, paredes, portas, props, luzes,
    abrir(d, aberta) { if (d.aberta === aberta) return; d.aberta = aberta; const m = aberta ? portaAberta : portaFechada; d.mesh.geometry = m.geo; d.mesh.material = m.mat; z.opaco[d.i] = aberta ? 0 : 1; },
    recortar(px, py) {
      const agora = new Set<string>();
      paredes.forEach(({ mesh, tiles }, a) => {
        let mudou = false;
        tiles.forEach((i, k) => {
          const x = i % W + 0.5, y = Math.floor(i / W) + 0.5, dx = x - px, dy = y - py;
          // na frente do jogador (lado da câmera) ou colado nele
          const baixa = (dy > -0.6 && dy < 5 && Math.abs(dx) < 3.5 + dy * 0.4) || Math.hypot(dx, dy) < 1.6;
          const key = `${a}|${k}`;
          if (baixa) agora.add(key);
          if (baixa !== baixas.has(key)) { mtx.makeScale(VOX, VOX * (baixa ? 0.24 : 1), VOX).setPosition(i % W, 0, Math.floor(i / W)); mesh.setMatrixAt(k, mtx); mudou = true; }
        });
        if (mudou) mesh.instanceMatrix.needsUpdate = true;
      });
      baixas = agora;
    },
  };
}
