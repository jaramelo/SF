// Gera o executável desktop (Tauri) do Soberania de Ferro.
// Uso: node tools/build-desktop.js [--debug|--dev]
//  Modelo distribuição (padrao): cargo release -> release/SoberaniaDeFerro/ (exe portatil para entregar)
//  Modelo instalador (--installer): cargo tauri build --bundles nsis -> release/Instalador/ (requer tauri-cli)
//  Modelo facilitador (--dev): sem cargo; copia o frontend atualizado para release/Dev/ (serve com python -m http.server)
// 1) compila os dados (data/ + mods/ do projeto) em js/data.bundle.js
// 2) copia index.html + js/ para desktop/dist
// 3) cargo build (release) → desktop/src-tauri/target/release/soberania-de-ferro.exe
// 4) monta a pasta distribuível release/SoberaniaDeFerro/ com exe + mods/ + saves/
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const debug = process.argv.includes('--debug');
const run = (cmd, cwd) => { console.log('> ' + cmd); cp.execSync(cmd, { cwd, stdio: 'inherit' }); };

run('node tools/build-data.js', root);

const dist = path.join(root, 'desktop', 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'js'), { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'index.html'));
for (const f of fs.readdirSync(path.join(root, 'js'))) if (f.endsWith('.js')) fs.copyFileSync(path.join(root, 'js', f), path.join(dist, 'js', f));
console.log('frontend copiado para desktop/dist');

if (process.argv.includes('--dev')) { // facilitator model: refresh the playable static copy without cargo
  const devOut = path.join(root, 'release', 'Dev');
  fs.rmSync(devOut, { recursive: true, force: true });
  fs.cpSync(dist, devOut, { recursive: true });
  fs.cpSync(path.join(root, 'mods'), path.join(devOut, 'mods'), { recursive: true });
  fs.writeFileSync(path.join(devOut, 'LEIA-ME.txt'), [
    'SOBERANIA DE FERRO — modelo facilitador (dev, sem recompilar o exe)',
    '',
    'Atualize o jogo a partir do codigo-fonte com:  node tools/build-desktop.js --dev',
    'Rode com:  python -m http.server 8791 --bind 127.0.0.1   (nesta pasta) e abra http://127.0.0.1:8791/',
    'Para entregar/buildar o executavel:  node tools/build-desktop.js',
  ].join('\r\n'));
  console.log(`\nPRONTO (dev): ${devOut} — sirva com python -m http.server 8791 --bind 127.0.0.1`);
  process.exit(0);
}

const tauriDir = path.join(root, 'desktop', 'src-tauri');
if (process.argv.includes('--installer')) { // NSIS installer via tauri-cli (cargo install tauri-cli)
  try { cp.execSync('cargo tauri --version', { cwd: tauriDir, stdio: 'inherit' }); }
  catch (e) { console.error('\nTauri CLI nao encontrado. Instale com: cargo install tauri-cli --version "^2"'); process.exit(1); }
  run('cargo tauri build --bundles nsis', tauriDir);
  const bundleDir = path.join(tauriDir, 'target', 'release', 'bundle', 'nsis');
  const out = path.join(root, 'release', 'Instalador');
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(bundleDir).filter(f => f.endsWith('.exe'))) fs.copyFileSync(path.join(bundleDir, f), path.join(out, f));
  console.log(`\nPRONTO (instalador): ${out}`);
  process.exit(0);
}
run(`cargo build ${debug ? '' : '--release'}`, tauriDir);

const exe = path.join(tauriDir, 'target', debug ? 'debug' : 'release', 'soberania-de-ferro.exe');
const out = path.join(root, 'release', 'SoberaniaDeFerro');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'saves'), { recursive: true });
fs.copyFileSync(exe, path.join(out, 'SoberaniaDeFerro.exe'));
fs.cpSync(path.join(root, 'mods'), path.join(out, 'mods'), { recursive: true });
fs.writeFileSync(path.join(out, 'LEIA-ME.txt'), [
  'SOBERANIA DE FERRO — A Era das Cidades-Estado',
  '',
  'Execute SoberaniaDeFerro.exe (requer o Microsoft Edge WebView2, já presente no Windows 10/11 atualizado).',
  '',
  'saves/  — jogos salvos (botão Salvar no jogo grava saves/principal.json)',
  'mods/   — mods carregados ao abrir o jogo. Cada mod: mods/<nome>/mod.json com "enabled": true',
  '          e arquivos <tabela>.json (buildings, weapons, research, regional...) mesclados sobre o jogo base.',
  '          Veja mods/exemplo/ (vem desativado).',
].join('\r\n'));
if (fs.existsSync(path.join(root, 'NOVIDADES.md'))) fs.copyFileSync(path.join(root, 'NOVIDADES.md'), path.join(out, 'NOVIDADES.txt'));
const mb = (fs.statSync(path.join(out, 'SoberaniaDeFerro.exe')).size / 1048576).toFixed(1);
console.log(`\nPRONTO: ${out}\\SoberaniaDeFerro.exe (${mb} MB)`);
