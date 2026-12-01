/* Portable bundler for SwipeScrubber's two entrypoints.
 * Run: npm install --no-save typescript && node scripts/build.cjs
 * Or use Bun: bun build ./src/backend.ts ./src/frontend.ts --outdir dist --target browser
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const slash = p => p.replace(/\\/g, '/');
function build(entry) {
  const modules = new Map();
  const visit = rel => {
    rel = slash(rel);
    if (modules.has(rel)) return;
    const source = fs.readFileSync(path.join(root, rel), 'utf8');
    const imports = [...source.matchAll(/(?:from\s*|require\s*\()['"](\.[^'"]+)['"]/g)].map(m=>m[1]);
    const resolved = Object.fromEntries(imports.map(spec =>
      [spec, slash(path.normalize(path.join(path.dirname(rel), spec + '.ts')))]));
    modules.set(rel, null);
    for (const dep of Object.values(resolved)) visit(dep);
    let js = ts.transpileModule(source, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
    for (const [spec, dep] of Object.entries(resolved)) {
      js = js.replaceAll(`require("${spec}")`, `__require(${JSON.stringify(dep)})`)
        .replaceAll(`require('${spec}')`, `__require(${JSON.stringify(dep)})`);
    }
    if (/(^|[^\w$])require\(["']/.test(js)) throw new Error(`Unexpected external or unhandled import in ${rel}`);
    modules.set(rel, js);
  };
  visit(entry);
  const body = [...modules].map(([name, js]) => `${JSON.stringify(name)}: function(module, exports, __require){\n${js}\n}`).join(',\n');
  const exportNames = entry.endsWith('/frontend.ts')
    ? ['setup','cleanups','deleteObserver','pendingRequests','swipeScrubberState','updateObserver','userSettings']
    : ['backendSetup','checkAndCatchGenEvents','checkPermissions','dispatchToFront','reportPermissions','returnErrorToFront','returnInfoToFront','swipescrubberBEState','userSettingsBE'];
  const out = `// SwipeScrubber locally bundled distribution (TypeScript ${ts.version})\n`+
    `const __entry = (()=>{\nconst __modules={\n${body}\n};\nconst __cache=Object.create(null);\n`+
    `function __require(id){ if (__cache[id]) return __cache[id].exports; const fn=__modules[id]; if (!fn) throw Error('Missing module '+id); const module={exports:{}}; __cache[id]=module; fn(module,module.exports,__require); return module.exports;}\n`+
    `return __require(${JSON.stringify(entry)});\n})();\n`+
    exportNames.map(name=>`export const ${name} = __entry.${name};`).join('\n') + '\n';
  fs.mkdirSync(path.join(root,'dist'), {recursive:true});
  const dest = path.join(root, 'dist', path.basename(entry).replace(/\.ts$/,'.js'));
  fs.writeFileSync(dest, out);
  console.log(`Built ${dest} (${out.length.toLocaleString()} bytes, ${modules.size} modules)`);
}
build('src/backend.ts');
build('src/frontend.ts');
