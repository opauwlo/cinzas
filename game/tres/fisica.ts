// Física do mundo 3D com Rapier 2D (WASM), como no globo da Shopify: colisão no plano do chão (x, y do mapa),
// altura fica por conta da cena. O jogador é um corpo cinemático com controlador de personagem (desliza nas paredes).
import RAPIER from '@dimforge/rapier2d-compat';
import { W, H, idx, T, type Zona } from '../zona';

export type Fisica = {
  mover(dx: number, dy: number): { x: number; y: number };
  pos(): { x: number; y: number };
  /** só para teste/depuração */
  teleportar(x: number, y: number): void;
  /** linha livre entre dois pontos (para não interagir através de parede) */
  livre(ax: number, ay: number, bx: number, by: number, ignorar?: (x: number, y: number) => boolean): boolean;
  liberar(): void;
};

let pronto: Promise<void> | null = null;
export const iniciarRapier = () => (pronto ??= RAPIER.init());

export const RAIO = 0.28;

export async function criarFisica(z: Zona, x0: number, y0: number): Promise<Fisica> {
  await iniciarRapier();
  const mundo = new RAPIER.World({ x: 0, y: 0 });
  // paredes e peças sólidas: junta casas vizinhas da mesma linha num retângulo só
  const solido = (x: number, y: number) => z.solido[idx(x, y)] === 1 && z.tipos[idx(x, y)] !== T.PORTA;
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
    if (!solido(x, y)) { x++; continue; }
    let n = 1; while (x + n < W && solido(x + n, y)) n++;
    const corpo = mundo.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x + n / 2, y + 0.5));
    mundo.createCollider(RAPIER.ColliderDesc.cuboid(n / 2, 0.5), corpo);
    x += n;
  }
  // borda do mapa
  for (const [cx, cy, hx, hy] of [[W / 2, -0.5, W / 2, 0.5], [W / 2, H + 0.5, W / 2, 0.5], [-0.5, H / 2, 0.5, H / 2], [W + 0.5, H / 2, 0.5, H / 2]]) {
    mundo.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy), mundo.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy)));
  }
  const corpo = mundo.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x0, y0));
  const col = mundo.createCollider(RAPIER.ColliderDesc.ball(RAIO), corpo);
  const ctl = mundo.createCharacterController(0.02);
  ctl.setSlideEnabled(true);
  mundo.step();

  return {
    mover(dx, dy) {
      ctl.computeColliderMovement(col, { x: dx, y: dy });
      const m = ctl.computedMovement(), p = corpo.translation();
      corpo.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y });
      mundo.step();
      return corpo.translation();
    },
    pos: () => corpo.translation(),
    teleportar(x, y) { corpo.setTranslation({ x, y }, true); corpo.setNextKinematicTranslation({ x, y }); mundo.step(); },
    livre(ax, ay, bx, by, ignorar) {
      // passo de meia casa pela grade (mesma regra do jogo 2D: parede, janela, porta fechada e peça sólida bloqueiam)
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
      for (let i = 1; i < n; i++) {
        const x = Math.floor(ax + (bx - ax) * (i / n)), y = Math.floor(ay + (by - ay) * (i / n));
        if (ignorar?.(x, y)) continue;
        const t = z.tipos[idx(x, y)];
        if (z.solido[idx(x, y)] && t !== T.PORTA) return false;
        if (t === T.PAREDE || t === T.JANELA) return false;
      }
      return true;
    },
    liberar() { mundo.free(); },
  };
}
