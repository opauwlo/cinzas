'use client';
// CINZAS em 3D (fatia 1 da migração): react-three-fiber + three.js (WebGPU, cai para WebGL2 sozinho) + Rapier 2D.
// Mesma zona, mesma biblioteca procedural e mesmas regras de interação do jogo 2D; só a camada de desenho é nova.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three/webgpu';
import { gerarZona, idx, type Zona, type Prop, type Interacao } from '../game/zona';
import { LOCAIS, localPorId } from '../game/dados/locais';
import { ITENS } from '../game/dados/itens';
import { gerarHumano } from '../game/lib/humano';
import { Rng } from '../game/lib/rng';
import { hoje } from '../game/store';
import { construirMundo, type Mundo3D } from '../game/tres/mundo';
import { criarFisica, type Fisica } from '../game/tres/fisica';
import { criarBoneco, type Boneco } from '../game/tres/jogador';

type Hora = 'dia' | 'tarde' | 'noite';
const HORAS: Hora[] = ['dia', 'tarde', 'noite'];
const CEU: Record<Hora, { sol: number; corSol: number; hemi: number; ceu: number; terra: number; nevoa: number; perto: number; longe: number; alt: number }> = {
  dia: { sol: 2.4, corSol: 0xfff0d2, hemi: 1.0, ceu: 0xcfd3d0, terra: 0x4a4234, nevoa: 0xa8a294, perto: 18, longe: 46, alt: 1 },
  tarde: { sol: 1.9, corSol: 0xff9a55, hemi: 0.55, ceu: 0xd08a60, terra: 0x3a2a22, nevoa: 0x7a5a4a, perto: 14, longe: 40, alt: 0.35 },
  noite: { sol: 0.7, corSol: 0x7088c0, hemi: 0.32, ceu: 0x3a4a70, terra: 0x0c0c10, nevoa: 0x0a0d14, perto: 12, longe: 34, alt: 0.8 },
};

/** câmera de cima: altura e recuo em tiles */
const CAM_Y = 17, CAM_Z = 10.5;

/** entrada compartilhada entre o joystick (DOM) e o loop da cena */
const entrada = { x: 0, y: 0, agir: false };
/** ganchos de teste (smoke): não usar em jogo */
const dev: { irPara?: (x: number, y: number) => void; interativos?: () => { x: number; y: number; w: number; h: number; rot: string }[] } = {};

type Alvo = { p: Prop; it: Interacao } | null;
type Ui = { alvo: string; progresso: number; aviso: string; fps: number; backend: string };

function Cena({ zona, hora, setUi, aoPronto }: { zona: Zona; hora: Hora; setUi: (f: (u: Ui) => Ui) => void; aoPronto: () => void }) {
  const { scene, camera, gl } = useThree();
  const ref = useRef<{ mundo: Mundo3D; fis: Fisica; bon: Boneco; sol: THREE.DirectionalLight; hemi: THREE.HemisphereLight; lant: THREE.SpotLight; brilho: THREE.PointLight } | null>(null);
  const est = useRef({ rumo: 0, tile: -1, alvo: null as Alvo, tAlvo: 0, prog: 0, fps: [0, 0] as [number, number], cam: new THREE.Vector3() });
  const horaRef = useRef(hora); horaRef.current = hora;

  useEffect(() => {
    let vivo = true; const grupoLuzes = new THREE.Group();
    (async () => {
      const mundo = construirMundo(zona);
      const fis = await criarFisica(zona, zona.jogador.x + 0.5, zona.jogador.y + 0.5);
      if (!vivo) { fis.liberar(); return; }
      const bon = criarBoneco(gerarHumano(new Rng(zona.seed + '|jogador'), 'sobrevivente'));
      const sol = new THREE.DirectionalLight(0xffffff, 2); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
      Object.assign(sol.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 }); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.02;
      const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1);
      const brilho = new THREE.PointLight(0xffe0b0, 0, 4.5, 1.5); brilho.position.set(0, 1.6, 0); const lant = new THREE.SpotLight(0xfff2cc, 0, 13, 0.55, 0.55, 1.4); lant.castShadow = true; lant.shadow.mapSize.set(1024, 1024); lant.position.set(0, 1.25, 0);
      bon.raiz.add(lant, brilho); bon.raiz.add(lant.target); lant.target.position.set(4, 0, 0);
      grupoLuzes.add(sol, sol.target, hemi);
      scene.add(mundo.grupo, bon.raiz, grupoLuzes);
      ref.current = { mundo, fis, bon, sol, hemi, lant, brilho };
      dev.irPara = (x, y) => { fis.teleportar(x, y); est.current.tile = -1; };
      dev.interativos = () => mundo.props.filter(q => q.p.inters.some(i => !i.feito)).map(q => ({ x: q.cx, y: q.cy, w: q.p.w, h: q.p.h, rot: q.p.inters.find(i => !i.feito)!.rot }));
      const p = fis.pos(); est.current.cam.set(p.x, CAM_Y, p.y + CAM_Z);
      setUi(u => ({ ...u, backend: (gl as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2' }));
      aoPronto();
    })();
    return () => { vivo = false; const r = ref.current; if (r) { scene.remove(r.mundo.grupo, r.bon.raiz); r.fis.liberar(); } scene.remove(grupoLuzes); ref.current = null; };
  }, [zona]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = CEU[hora];
    scene.background = new THREE.Color(c.nevoa); scene.fog = new THREE.Fog(c.nevoa, c.perto, c.longe);
  }, [hora, scene]);

  useFrame((_, dtBruto) => {
    const r = ref.current; if (!r) return;
    const dt = Math.min(0.05, dtBruto), e = est.current, c = CEU[horaRef.current];
    // ---- movimento (força do empurrão = andar/correr, como no 2D)
    const mag = Math.min(1, Math.hypot(entrada.x, entrada.y)), corre = mag > 0.85, vel = mag < 0.12 ? 0 : (corre ? 4.6 : 2.4 * Math.max(0.45, mag));
    if (vel > 0) { e.rumo = Math.atan2(entrada.y, entrada.x); e.prog = 0; }
    const p = vel > 0 ? r.fis.mover(Math.cos(e.rumo) * vel * dt, Math.sin(e.rumo) * vel * dt) : r.fis.pos();
    r.bon.raiz.position.set(p.x, 0, p.y);
    // vira suave para onde anda (o rig olha para +x)
    const alvoRot = -e.rumo; let dr = alvoRot - r.bon.raiz.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); r.bon.raiz.rotation.y += dr * Math.min(1, dt * 14);
    r.bon.tocar(vel === 0 ? 'parado' : corre ? 'correr' : 'andar', dt, vel / 2.4);
    // ---- câmera de cima, seguindo com atraso curto
    e.cam.lerp(new THREE.Vector3(p.x, CAM_Y, p.y + CAM_Z), Math.min(1, dt * 5)); camera.position.copy(e.cam); camera.lookAt(e.cam.x, 0.6, e.cam.z - CAM_Z);
    // ---- luz do dia/noite
    r.sol.color.setHex(c.corSol); r.sol.intensity = c.sol; r.sol.position.set(p.x - 8, 14 * c.alt + 4, p.y - 6); r.sol.target.position.set(p.x, 0, p.y);
    r.hemi.color.setHex(c.ceu); r.hemi.groundColor.setHex(c.terra); r.hemi.intensity = c.hemi;
    const noite = horaRef.current === 'noite'; r.lant.intensity = noite ? 45 : 0; r.brilho.intensity = noite ? 3 : 0;
    for (const l of r.mundo.luzes) l.luz.intensity = (noite || !l.noite) ? 6 * l.f * (0.9 + Math.random() * 0.15) : 0;
    // ---- paredes baixam na frente do jogador; portas abrem ao chegar
    const tile = idx(Math.floor(p.x), Math.floor(p.y));
    if (tile !== e.tile) {
      e.tile = tile; r.mundo.recortar(p.x, p.y);
      for (const d of r.mundo.portas) r.mundo.abrir(d, Math.hypot(d.x + 0.5 - p.x, d.y + 0.5 - p.y) < 1.4 || (d.aberta && Math.hypot(d.x + 0.5 - p.x, d.y + 0.5 - p.y) < 1.8));
    }
    // ---- interação: alvo mais perto, alcançável sem atravessar parede
    e.tAlvo -= dt;
    if (e.tAlvo <= 0) {
      e.tAlvo = 0.15; let melhor: Alvo = null, md = 1e9;
      for (const q of r.mundo.props) {
        const it = q.p.inters.find(i => !i.feito); if (!it) continue;
        const dx = Math.max(Math.abs(q.cx - p.x) - q.p.w / 2, 0), dy = Math.max(Math.abs(q.cy - p.y) - q.p.h / 2, 0), d = Math.hypot(dx, dy);
        if (d > 1.1 || d >= md) continue;
        const dentroDa = (x: number, y: number) => x >= q.p.x && x < q.p.x + q.p.w && y >= q.p.y && y < q.p.y + q.p.h;
        if (!r.fis.livre(p.x, p.y, q.cx, q.cy, dentroDa)) continue;
        melhor = { p: q.p, it }; md = d;
      }
      if (melhor?.it !== e.alvo?.it) { e.alvo = melhor; e.prog = 0; setUi(u => ({ ...u, alvo: melhor ? melhor.it.rot : '', progresso: 0 })); }
    }
    if (entrada.agir && e.alvo) {
      e.prog += dt / Math.max(0.3, e.alvo.it.dur); setUi(u => ({ ...u, progresso: Math.min(1, e.prog) }));
      if (e.prog >= 1) {
        const { p: alvo, it } = e.alvo; it.feito = true; entrada.agir = false; e.prog = 0; e.alvo = null; e.tAlvo = 0;
        const achou = it.k === 'saque' && alvo.loot?.length ? 'Achou: ' + alvo.loot.map(i => ITENS[i]?.nome ?? i).join(', ') : it.k === 'saque' ? 'Vazio.' : `${it.rot}: feito`;
        if (it.k === 'saque') alvo.loot = [];
        setUi(u => ({ ...u, alvo: '', progresso: 0, aviso: achou }));
      }
    } else if (e.prog > 0 && !entrada.agir) { e.prog = 0; setUi(u => ({ ...u, progresso: 0 })); }
    // ---- fps
    e.fps[0] += dtBruto; e.fps[1]++; if (e.fps[0] > 0.6) { const f = Math.round(e.fps[1] / e.fps[0]); e.fps = [0, 0]; setUi(u => (u.fps === f ? u : { ...u, fps: f })); }
  });
  return null;
}

function Joystick() {
  const base = useRef<HTMLDivElement>(null), [pos, setPos] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null), id = useRef<number | null>(null);
  const R = 56;
  return (
    <div className="j3-stick-area"
      onPointerDown={ev => { id.current = ev.pointerId; (ev.target as HTMLElement).setPointerCapture(ev.pointerId); setPos({ x: ev.clientX, y: ev.clientY, ox: ev.clientX, oy: ev.clientY }); }}
      onPointerMove={ev => { if (id.current !== ev.pointerId || !pos) return; let dx = ev.clientX - pos.ox, dy = ev.clientY - pos.oy; const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; } entrada.x = dx / R; entrada.y = dy / R; setPos({ ...pos, x: pos.ox + dx, y: pos.oy + dy }); }}
      onPointerUp={() => { id.current = null; entrada.x = entrada.y = 0; setPos(null); }} onPointerCancel={() => { id.current = null; entrada.x = entrada.y = 0; setPos(null); }}>
      {pos && <div ref={base} className="j3-stick" style={{ left: pos.ox - R, top: pos.oy - R, width: R * 2, height: R * 2 }}><i style={{ transform: `translate(${pos.x - pos.ox}px, ${pos.y - pos.oy}px)` }} /></div>}
      {!pos && <div className="j3-dica">arraste para andar · empurre até a borda para correr</div>}
    </div>
  );
}

export default function Jogo3D() {
  const [zonaId, setZonaId] = useState('base'), [hora, setHora] = useState<Hora>('dia'), [pronto, setPronto] = useState(false), [erro, setErro] = useState('');
  const [ui, setUi] = useState<Ui>({ alvo: '', progresso: 0, aviso: '', fps: 0, backend: '' });
  useEffect(() => { const q = new URLSearchParams(location.search); const z = q.get('zona'); if (z && LOCAIS.some(l => l.id === z)) setZonaId(z); const h = q.get('hora') as Hora; if (HORAS.includes(h)) setHora(h); }, []);
  const zona = useMemo(() => { const l = localPorId(zonaId); return gerarZona(l.id, l.bioma, hoje(), l.nome, l.tema); }, [zonaId]);
  useEffect(() => { setPronto(false); }, [zona]);
  useEffect(() => { if (!ui.aviso) return; const t = setTimeout(() => setUi(u => ({ ...u, aviso: '' })), 2600); return () => clearTimeout(t); }, [ui.aviso]);
  useEffect(() => { // teclado (computador): WASD/setas + E
    const k = new Set<string>(), sinc = () => { entrada.x = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0); entrada.y = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0); if (!k.has('shift')) { entrada.x *= 0.6; entrada.y *= 0.6; } entrada.agir = k.has('e'); };
    const dn = (e: KeyboardEvent) => { k.add(e.key.toLowerCase()); sinc(); }, up = (e: KeyboardEvent) => { k.delete(e.key.toLowerCase()); sinc(); };
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
  }, []);
  useEffect(() => { (window as unknown as { __cinzas3d?: unknown }).__cinzas3d = { entrada, ui, pronto, zonaId, dev }; }, [ui, pronto, zonaId]);

  return (
    <div className="j3">
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 42, near: 0.1, far: 120, position: [48, 11, 92] }}
        gl={async props => { const r = new THREE.WebGPURenderer({ ...(props as object), antialias: true }); await r.init(); r.toneMapping = THREE.ACESFilmicToneMapping; return r as never; }}
        fallback={<div className="j3-carga">Seu navegador não abriu o 3D.</div>}>
        <Cena key={zonaId} zona={zona} hora={hora} setUi={setUi} aoPronto={() => setPronto(true)} />
      </Canvas>
      <div className="j3-topo">
        <div className="j3-titulo">CINZAS <b>3D</b><span>{zona.nome} · {ui.backend} · {ui.fps} fps</span></div>
        <div className="j3-botoes">
          <select aria-label="Zona" value={zonaId} onChange={e => setZonaId(e.target.value)}>{LOCAIS.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>
          <button onClick={() => setHora(h => HORAS[(HORAS.indexOf(h) + 1) % 3])}>{hora === 'dia' ? '☀ Dia' : hora === 'tarde' ? '🌇 Tarde' : '🌙 Noite'}</button>
        </div>
      </div>
      <Joystick />
      {ui.alvo && <button className="j3-agir" onPointerDown={() => { entrada.agir = true; }} onPointerUp={() => { entrada.agir = false; }} onPointerLeave={() => { entrada.agir = false; }}>
        <span>{ui.alvo}</span>{ui.progresso > 0 && <i style={{ width: `${Math.round(ui.progresso * 100)}%` }} />}<small>segure</small>
      </button>}
      {ui.aviso && <div className="j3-aviso">{ui.aviso}</div>}
      {(!pronto || erro) && <div className="j3-carga"><div>CINZAS · 3D</div><small>{erro || 'Montando o ermo em voxels…'}</small></div>}
      <a className="j3-voltar" href="../">← jogo 2D</a>
      <ErroGlobal aoErro={setErro} />
    </div>
  );
}

function ErroGlobal({ aoErro }: { aoErro: (s: string) => void }) {
  useEffect(() => { const f = (e: ErrorEvent | PromiseRejectionEvent) => aoErro('Erro: ' + String('reason' in e ? e.reason : e.message).slice(0, 160)); window.addEventListener('error', f); window.addEventListener('unhandledrejection', f); return () => { window.removeEventListener('error', f); window.removeEventListener('unhandledrejection', f); }; }, [aoErro]);
  return null;
}
