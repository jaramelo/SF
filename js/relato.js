'use strict';
// =====================================================================
// RELATO (0.29): contexto técnico, texto do relatório, URL de issue do
// GitHub e armazenamento local. Sem servidor: o jogador copia, baixa ou
// abre uma issue já preenchida.
// =====================================================================
const GAME_VERSION = '0.37'; // manter igual ao topo do NOVIDADES.md
const RELATO_REPO = 'https://github.com/jaramelo/SF';
const RELATO_EMAIL = ''; // preencha com seu e-mail para habilitar "Enviar por e-mail" no relato
const RELATO_TIPOS = { bug: 'Bug', ideia: 'Ideia', balanco: 'Balanço', outro: 'Feedback' };

function relatoContext() {
  const c = { versao: GAME_VERSION, quando: new Date().toISOString() };
  try {
    if (typeof G !== 'undefined' && G) {
      c.modo = G.mode; c.dia = Math.floor(G.time) + 1; c.seed = G.seed;
      c.populacao = Math.round(totalPop()); c.tesouro = Math.round(G.res.money);
      c.pesquisa = G.research && G.research.current ? G.research.current : null;
      c.regime = G.laws && G.laws.regime; c.dificuldade = G.rules && G.rules.diff;
      c.jogadores = G.mp && G.mp.active ? 'multiplayer' : 'single';
      c.predios = (G.buildings || []).length; c.unidades = (G.units || []).length;
      c.log = (G.log || []).slice(-20).map(l => (l && (l.msg || l.txt || l.text)) || String(l));
    }
  } catch (e) { c.erroContexto = String((e && e.message) || e); }
  c.tela = typeof navigator !== 'undefined' ? navigator.userAgent : 'sem navegador';
  c.tamanho = typeof window !== 'undefined' ? window.innerWidth + 'x' + window.innerHeight : '?';
  return c;
}
function relatoTexto(type, titulo, msg, contato, comContexto) {
  let t = `# ${RELATO_TIPOS[type] || 'Relato'}: ${titulo || '(sem título)'}\n\n${msg || '(sem descrição)'}\n`;
  if (contato) t += `\nContato: ${contato}\n`;
  if (comContexto) {
    const c = relatoContext();
    t += `\n## Contexto técnico\n\n- Versão: ${c.versao}\n- Modo: ${c.modo || '?'} · dia ${c.dia || '?'} · seed ${c.seed || '?'}\n- População: ${c.populacao || 0} · tesouro: ${c.tesouro || 0}₴ · regime: ${c.regime || '?'}\n- Dificuldade: ${c.dificuldade || '?'} · ${c.jogadores || '?'}\n- Prédios: ${c.predios || 0} · unidades: ${c.unidades || 0}\n- Tela: ${c.tamanho} · ${c.tela}\n`;
    if (c.log && c.log.length) t += `\n## Últimos eventos\n\n` + c.log.map(l => '- ' + l).join('\n') + '\n';
  }
  return t;
}
function relatoIssueUrl(type, titulo, texto) {
  const t = encodeURIComponent('[' + (RELATO_TIPOS[type] || 'Feedback') + '] ' + (titulo || 'Relato in-game'));
  const b = encodeURIComponent(texto.length > 7000 ? texto.slice(0, 7000) + '\n\n(truncado)' : texto);
  return RELATO_REPO + '/issues/new?title=' + t + '&body=' + b;
}
function relatoSalvar(entry) {
  try { const L = JSON.parse(localStorage.getItem('sdf_relatos') || '[]'); L.unshift(entry); localStorage.setItem('sdf_relatos', JSON.stringify(L.slice(0, 20))); return true; } catch (e) { return false; }
}
function relatoLista() { try { return JSON.parse(localStorage.getItem('sdf_relatos') || '[]'); } catch (e) { return []; } }
