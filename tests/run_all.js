// Roda todas as suítes headless e resume. Uso: node tests/run_all.js  (da raiz do jogo)
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.resolve(__dirname, '..'), skip = ['test_cidade.body.js', 'test_mp_e2e.js']; // e2e precisa do relay rodando
let bad = 0;
for (const f of fs.readdirSync(__dirname).filter(f => /^(test_|check_).*\.js$/.test(f) && !skip.includes(f))) {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, f), root], { encoding: 'utf8', timeout: 900000 });
  const out = (r.stdout || '') + (r.stderr || ''), fails = (out.match(/^FALHA/gm) || []).length, oks = (out.match(/^OK/gm) || []).length;
  const pass = r.status === 0 && !fails && oks > 0;
  if (!pass) bad++;
  console.log((pass ? 'ok    ' : 'FALHOU') + ' ' + f.padEnd(22) + oks + ' ok' + (fails ? ', ' + fails + ' falha(s)' : '') + (r.status ? ' (saída ' + r.status + ')' : ''));
  if (!pass) console.log(out.split('\n').filter(l => /^FALHA|Error/.test(l)).slice(0, 5).join('\n'));
}
console.log(bad ? bad + ' suíte(s) com problema' : 'TODAS AS SUÍTES PASSARAM');
process.exit(bad ? 1 : 0);
