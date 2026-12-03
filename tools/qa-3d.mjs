// Uso: npm run build && node tools/qa-3d.mjs [pasta-de-capturas] [zonas,separadas,por,vírgula]
// QA da rota /3d/: abre cada zona, espera montar, anda, testa interação e tira capturas.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import puppeteer from 'puppeteer-core';
const OUT = path.resolve('out'), PASTA = process.argv[2] ?? 'docs/capturas/3d'; fs.mkdirSync(PASTA, { recursive: true });
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(OUT, p); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': tipos[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }).listen(4317);
const nav = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const falhas = []; let ok = 0; const conf = (c, m) => { if (c) ok++; else falhas.push(m); console.log((c ? 'ok   ' : 'FALHA ') + m); };
const zonas = (process.argv[3] ?? 'base,cidade').split(',');
for (const z of zonas) {
  const pg = await nav.newPage(); await pg.setViewport({ width: 412, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const erros = []; pg.on('pageerror', e => erros.push(String(e))); pg.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  const t0 = Date.now(); await pg.goto(`http://localhost:4317/3d/?zona=${z}`, { waitUntil: 'load' });
  const pronto = await pg.waitForFunction(() => window.__cinzas3d?.pronto, { timeout: 120000 }).then(() => true).catch(() => false);
  conf(pronto, `${z}: mundo montado (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  await new Promise(r => setTimeout(r, 2500));
  const info = await pg.evaluate(() => ({ fps: window.__cinzas3d.ui.fps, backend: window.__cinzas3d.ui.backend }));
  console.log(`     backend=${info.backend} fps=${info.fps} (GL por software)`);
  await pg.screenshot({ path: `${PASTA}/${z}-1.png` });
  // anda para cima por 1,5 s
  await pg.evaluate(() => { window.__cinzas3d.entrada.y = -0.7; }); await new Promise(r => setTimeout(r, 1500)); await pg.evaluate(() => { window.__cinzas3d.entrada.y = 0; });
  await new Promise(r => setTimeout(r, 600)); await pg.screenshot({ path: `${PASTA}/${z}-2.png` });
  const texto = await pg.evaluate(() => document.querySelector('.j3-carga')?.textContent ?? '');
  conf(!/Erro/.test(texto), `${z}: sem erro na tela`);
  conf(erros.length === 0, `${z}: console limpo ${erros.slice(0, 3).join(' | ')}`);
  await pg.close();
}
// interação: vai até uma peça, segura o botão e confere o aviso
for (const z of ['base', 'cidade']) {
  const pg = await nav.newPage(); await pg.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
  const erros = []; pg.on('pageerror', e => erros.push(String(e)));
  await pg.goto(`http://localhost:4317/3d/?zona=${z}`); await pg.waitForFunction(() => window.__cinzas3d?.pronto, { timeout: 120000 }); await new Promise(r => setTimeout(r, 800));
  let alvo = '';
  const lista = await pg.evaluate(() => window.__cinzas3d.dev.interativos());
  for (const q of lista.slice(0, 12)) {
    for (const [dx, dy] of [[0, q.h / 2 + 0.45], [q.w / 2 + 0.45, 0], [-(q.w / 2 + 0.45), 0], [0, -(q.h / 2 + 0.45)]]) {
      await pg.evaluate((x, y) => window.__cinzas3d.dev.irPara(x, y), q.x + dx, q.y + dy); await new Promise(r => setTimeout(r, 500));
      alvo = await pg.evaluate(() => window.__cinzas3d.ui.alvo); if (alvo) break;
    }
    if (alvo) break;
  }
  conf(!!alvo, `${z}: botão de agir aparece perto de peça ("${alvo}")`);
  await pg.screenshot({ path: `${PASTA}/${z}-perto.png` });
  await pg.evaluate(() => { window.__cinzas3d.entrada.agir = true; });
  const aviso = await pg.waitForFunction(() => window.__cinzas3d.ui.aviso, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => '');
  await pg.evaluate(() => { window.__cinzas3d.entrada.agir = false; });
  conf(!!aviso, `${z}: ação concluída ("${aviso}")`); await pg.screenshot({ path: `${PASTA}/${z}-acao.png` });
  conf(erros.length === 0, `${z}: sem erro na interação ${erros.slice(0, 2).join(' | ')}`); await pg.close();
}
// noite no abrigo
{ const pg = await nav.newPage(); await pg.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true }); await pg.goto('http://localhost:4317/3d/?zona=base&hora=noite'); await pg.waitForFunction(() => window.__cinzas3d?.pronto, { timeout: 120000 }); await new Promise(r => setTimeout(r, 2500)); await pg.screenshot({ path: `${PASTA}/base-noite.png` }); await pg.close(); }
console.log(`\n${ok} ok, ${falhas.length} falha(s)`); await nav.close(); srv.close(); process.exit(falhas.length ? 1 : 0);
