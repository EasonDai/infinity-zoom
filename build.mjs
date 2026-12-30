import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'

const bundle = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true,
  target: 'es2021', write: false, legalComments: 'inline'
})
const html = await readFile('src/page.html', 'utf8')
const style = await readFile('src/style.css', 'utf8')
const license = await readFile('node_modules/three/LICENSE', 'utf8')
const topo = await readFile('node_modules/topojson-client/LICENSE', 'utf8')
const atlas = await readFile('node_modules/world-atlas/LICENSE', 'utf8')
const credits = [license,topo,atlas].join('\n')
await writeFile('index.html', html.replace('/* CSS */', () => style)
  .replace('/* SCRIPT */', () => bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replace('<!-- licenses -->', () => '<!--\n'+credits+'\n-->'))
