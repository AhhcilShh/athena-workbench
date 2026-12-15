// Build the local PDF reader/writer without a runtime CDN, dynamic eval, or an npm install for end users.
// Run from the repository root using the exact libraries listed in THIRD_PARTY.md.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const versions = {
  'pdf-lib': ['1.17.1','LICENSE.md'],
  '@pdf-lib/standard-fonts': ['1.0.0','LICENSE.md'],
  '@pdf-lib/upng': ['1.0.1','LICENSE'],
  'pako': ['1.0.11','LICENSE'],
  'tslib': ['1.14.1','CopyrightNotice.txt','LICENSE.txt']
};
const modules = new Map();
const notices = ['# Third-party software', '', 'The PDF tools use a local JavaScript bundle built from the following packages.'];
const packagePaths = [];
for(const [pkg,[version,...files]] of Object.entries(versions)) {
  let dir = path.dirname(require.resolve(pkg));
  while(!fs.existsSync(path.join(dir,'package.json'))) {
    if (path.dirname(dir) === dir) throw Error('Missing package manifest');
    dir = path.dirname(dir);
  }
  const metadata = JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
  if (metadata.version !== version || metadata.name !== pkg) throw Error('Unexpected package: ' + pkg);
  notices.push('', '## ' + pkg + ' ' + version, '', '~~~');
  for (const file of files) notices.push(fs.readFileSync(path.join(dir,file),'utf8').replace(/\r\n/g, '\n').trim());
  notices.push('~~~');
  packagePaths.push(dir + path.sep);
}
// Resolve static CommonJS dependencies and retain module boundaries (including cycles).
function include(file) {
  if (modules.has(file)) return modules.get(file).id;
  if (!packagePaths.some(dir=>file.startsWith(dir))) throw Error('Unexpected dependency: ' + file);
  const entry = {id: modules.size};
  modules.set(file, entry);
  const resolve = createRequire(file).resolve;
  const source = fs.readFileSync(file,'utf8');
  const body = file.endsWith('.json') ? 'module.exports=' + source.trim() + ';'
    : source.replace(/^\/\/# sourceMappingURL=.*$/gm,'')
      .replace(/\brequire\(['"]([^'"]+)['"]\)/g, (_,id) => 'require(' + include(resolve(id)) + ')');
  entry.code = 'function(module, exports, require) {\n' + body + '\n}';
  return entry.id;
}
include(require.resolve('pdf-lib'));
const output = [
  '/*! pdf-lib 1.17.1 and dependencies. See THIRD_PARTY.md for license notices. */',
  '(function(modules){',
  '  const cache = [];',
  '  function load(id) {',
  '    if (cache[id]) return cache[id].exports;',
  '    const mod = cache[id] = {exports:{}};',
  '    modules[id].call(mod.exports, mod, mod.exports, load);',
  '    return mod.exports;',
  '  }',
  '  globalThis.PDFLib = load(0);',
  '})([',
  Array.from(modules.values(), mod => mod.code).join(',\n'),
  ']);',''
].join('\n');
fs.mkdirSync('src/vendor', {recursive:true});
fs.writeFileSync('src/vendor/pdf-lib.js',output);
fs.writeFileSync('THIRD_PARTY.md',notices.join('\n')+'\n');
