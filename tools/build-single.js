// Builds a single-file copy of the game: single/index.html with every
// js/*.js script from index.html inlined in order. No build step needed
// to play it: open the file in any modern browser (WebGL2 required).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let out = html, n = 0;
out = out.replace(/<script src="(js\/[^"]+\.js)"><\/script>/g, (m, src) => {
  const code = fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  n++;
  return '<script>\n' + code + '\n</script>';
});
fs.mkdirSync(path.join(root, 'single'), { recursive: true });
fs.writeFileSync(path.join(root, 'single', 'index.html'), out);
console.log(`single/index.html: ${n} scripts embutidos, ${(out.length / 1024).toFixed(0)} KB`);
