# Créditos e licenças de terceiros

## Ícones — game-icons.net (CC BY 3.0)

Ícones de https://game-icons.net, sob [Creative Commons BY 3.0](https://creativecommons.org/licenses/by/3.0/). Arquivos em `public/icons/<autor>/`; licença original em `public/icons/LICENSE-game-icons.txt`. Esta atribuição precisa aparecer também numa tela de créditos dentro do jogo.

- **Caro Asercion**: fridge
- **DarkZaitzev**: hooded-figure
- **Delapouite**: backpack, bread, canned-fish, car-door, cardboard-box, cpu, crafting, crowbar, first-aid-kit, flashlight, heart-beats, lockers, rat, share, stomach, toolbox, walkie-talkie, water-bottle, wood-pile
- **John Colburn**: pistol-gun
- **Lorc**: bandage-roll, bottle-vapors, bowie-knife, bullets, campfire, gas-mask, gears, hammer-nails, machete, meat, metal-bar, molotov, radar-sweep, radioactive, skull-crossed-bones, sprint, trophy, wolf-head
- **Sbed**: battery-pack, shotgun, syringe, water-drop
- **Skoll**: footsteps

## Fontes (SIL Open Font License 1.1)

- **Black Ops One** — James Grieshaber, Eben Sorkin. `public/fonts/OFL-BlackOpsOne.txt`
- **Share Tech Mono** — Carrois Type Design. `public/fonts/OFL-ShareTechMono.txt`

## Código (npm, em uso)

Next.js, React, Phaser 4.2.1, simplex-noise, alea, zustand, ZzFX (MIT; usamos o `buildSamples` com barramentos de áudio próprios); rot-js (BSD-3-Clause, FOV e A*). Fontes via @fontsource: Silkscreen, VT323 e Pixelify Sans (OFL). Ícones convertidos em pixel art em tempo de execução (`components/Ico.tsx`). Todo o resto da arte (personagens, criaturas, flora, props, paredes) é gerado por código próprio: a biblioteca procedural em `game/lib/` (voxel → sprite isométrico em 8 direções). `app/icon.svg` é o ícone radioactive (Lorc, CC BY 3.0); os ícones do PWA em `public/pwa/` são gerados dele por `tools/icones.mjs`.

**Versão 3D (`/3d/`, migração em andamento):** three.js 0.187 (MIT; `WebGPURenderer` com recuo para WebGL2 e TSL), @react-three/fiber 9 (MIT), @dimforge/rapier2d-compat 0.21 (Apache-2.0; física 2D em WASM). As malhas 3D saem da mesma biblioteca `game/lib/` (malha gulosa + textura 3D de cores em `game/tres/malha.ts`).

## Código (a ser incluído — ver HANDOFF.md §5)

Phaser (MIT), Box2D v3 (MIT), walloc (MIT), Trystero (MIT), @noble/secp256k1 (MIT), ZzFX (MIT), simplex-noise (MIT), alea (MIT), PathFinding.js e heap.js (MIT). Ao vendorizar qualquer um, copiar o arquivo de licença junto.

## Ícones próprios

`public/icons/cinzas/` (bagas, cogumelo, erva, bilhete): desenhados para este projeto em pixel art, sem terceiros (domínio público / CC0).

## Algoritmos publicados e libs do sprint 1

- Campo de radiação (`game/lib/radiacao/`): advecção semi-lagrangiana segundo Jos Stam, "Stable Fluids" (SIGGRAPH 1999). O algoritmo é publicado e a implementação é própria. Usa simplex-noise (MIT) e alea (MIT), que já estão no projeto.
- web-vitals 6.2.3 (Apache-2.0, Google Chrome team): medição de INP (latência de toque) no diagnóstico `?diag=1`. Carregado só quando o Diag abre.
- Telemetria (`game/lib/producao/`): fila local própria, desligada por padrão; se um dia houver servidor, será Umami (MIT) auto-hospedado, sem o script de rastreio dele.
- Escuta (`game/lib/escuta/`): sem terceiros novos (usa alea, MIT, e as fontes VT323 e Pixelify Sans, OFL).
- Texto (rascunho): lib de Narrativa (`game/lib/narrativa/`), sprint 1 — rascunho de IA, aguardando revisão e assinatura humana (ver `game/lib/narrativa/PEDIDO.md`). i18n próprio sobre `Intl.PluralRules` (nativo).
- Trilha adaptativa (`game/lib/musica/`): motor e síntese próprios sobre Web Audio; semente via alea (MIT). Viola por Karplus-Strong (algoritmo de 1983, domínio público) e passa-tudo fracionário de Jaffe & Smith (1983). Partitura provisória da direção de áudio, a ser substituída pela obra do(a) compositor(a) contratado(a). Nenhuma IA generativa de som.
