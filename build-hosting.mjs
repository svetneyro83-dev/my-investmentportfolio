import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const dist = new URL('./dist/', import.meta.url);
const assets = {
  '/index.html': { type: 'text/html; charset=utf-8', body: await readFile(new URL('index.html', dist), 'utf8') },
};
const types = new Map([['.js', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8']]);

for (const file of await readdir(new URL('assets/', dist))) {
  const type = types.get(extname(file));
  if (!type) throw new Error('Unsupported hosted asset: ' + file);
  const path = 'assets/' + file;
  assets['/' + path] = { type, body: await readFile(new URL(path, dist), 'utf8') };
}

await build({
  configFile: false,
  plugins: [{
    name: 'portfolio-hosted-assets',
    resolveId(id) {
      if (id === 'virtual:portfolio-assets') return '\0portfolio-assets';
    },
    load(id) {
      if (id === '\0portfolio-assets') return 'export default ' + JSON.stringify(assets) + ';';
    },
  }],
  build: {
    outDir: fileURLToPath(new URL('server/', dist)),
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: fileURLToPath(new URL('./hosting-worker.mjs', import.meta.url)),
      formats: ['es'],
      fileName: () => 'index.js',
    },
  },
});
