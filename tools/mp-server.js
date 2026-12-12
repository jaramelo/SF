// Minimal zero-dependency WebSocket relay for PvP lockstep duels.
// Usage: node tools/mp-server.js [port]   (default 7777)
// Rooms by URL path (ws://host:7777/sala1), two players each: first is the host (side 0), second joins (side 1).
// Messages are relayed verbatim to the other peer; when both are in, server sends {type:'start'} to both.
const http = require('http'), crypto = require('crypto');
const PORT = +(process.argv[2] || 7777);
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const rooms = new Map(); // path → [client, client]

function sendFrame(sock, str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let head;
  if (len < 126) { head = Buffer.from([0x81, len]); }
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  sock.write(Buffer.concat([head, payload]));
}
function parseFrames(state, chunk) {
  let buf = Buffer.concat([state.buf, chunk]);
  const msgs = [];
  for (;;) {
    if (buf.length < 2) break;
    const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
    let len = buf[1] & 0x7f, off = 2;
    if (len === 126) { if (buf.length < off + 2) break; len = buf.readUInt16BE(off); off += 2; }
    else if (len === 127) { if (buf.length < off + 8) break; len = Number(buf.readBigUInt64BE(off)); off += 8; }
    if (masked) { if (buf.length < off + 4) break; off += 4; }
    if (buf.length < off + len) break;
    let payload = buf.subarray(off, off + len);
    if (masked) {
      const mask = buf.subarray(off - 4, off);
      payload = Buffer.from(payload);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    }
    buf = buf.subarray(off + len);
    if (op === 8) { msgs.push({ op: 'close' }); break; }
    if (op === 9) { msgs.push({ op: 'ping' }); continue; }
    if (op === 1 || op === 0) {
      state.frag += payload.toString('utf8');
      if (fin) { msgs.push({ op: 'text', data: state.frag }); state.frag = ''; }
    }
  }
  state.buf = buf;
  return msgs;
}

const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Soberania de Ferro MP relay. Conecte pelo jogo.\n'); });
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const room = (req.url || '/').split('?')[0] || '/';
  const clients = rooms.get(room) || []; rooms.set(room, clients);
  if (clients.length >= 2) { sendFrame(socket, JSON.stringify({ type: 'full' })); socket.end(); return; }
  const side = clients.some(c => c.side === 0) ? 1 : 0;
  const client = { sock: socket, side, state: { buf: Buffer.alloc(0), frag: '' } };
  clients.push(client);
  sendFrame(socket, JSON.stringify({ type: 'side', side }));
  console.log(`[${room}] jogador ${side + 1} conectado (${clients.length}/2)`);
  if (clients.length === 2) for (const c of clients) sendFrame(c.sock, JSON.stringify({ type: 'start' }));
  socket.on('data', chunk => {
    let msgs;
    try { msgs = parseFrames(client.state, chunk); } catch (e) { return; }
    for (const m of msgs) {
      if (m.op === 'close') { socket.end(); return; }
      if (m.op === 'ping') { const pong = Buffer.from([0x8a, 0]); socket.write(pong); continue; }
      for (const other of clients) if (other !== client) sendFrame(other.sock, m.data);
    }
  });
  let gone = false;
  const drop = () => {
    if (gone) return; gone = true;
    const i = clients.indexOf(client);
    if (i >= 0) clients.splice(i, 1);
    if (!clients.length) rooms.delete(room);
    for (const other of clients) sendFrame(other.sock, JSON.stringify({ type: 'peer-off' }));
    console.log(`[${room}] jogador ${side + 1} desconectou (${clients.length}/2)`);
  };
  socket.on('close', drop);
  socket.on('error', drop);
});
server.listen(PORT, () => console.log(`MP relay ouvindo em ws://localhost:${PORT} — abra o jogo, modo PvP, botao MP.`));
