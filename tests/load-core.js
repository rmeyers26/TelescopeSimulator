/* Test helper: loads js/01-core-astro.js into Node.
 *
 * The app files are "classic scripts": they run in a browser and share global variables instead of using
 * import/export. Node can't import them directly, so we run the file inside a `vm` context (a sandboxed
 * global scope) that has just enough fake browser objects for the file to start up.
 *
 * Usage:  const { run, ctx } = loadCore();   run('norm360(-10)')  ->  350
 *          loadCore({ files: ['01-core-astro.js', '02-catalogs.js'] })  loads more files, in order.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCore({ localStorage, files = ['01-core-astro.js'] } = {}) {
  // Fake browser objects. The core file only checks that THREE exists and defines $ / $$ lazily.
  const ctx = vm.createContext({
    window: { THREE: {} },
    document: { querySelector: () => null, querySelectorAll: () => [], body: { insertAdjacentHTML() {} } },
    localStorage, // undefined unless a test supplies one (then the store helper must cope)
    Math,
    JSON
  });
  // Files run in order inside the same sandbox, just like the <script> tags in index.html.
  for (const name of files) {
    const file = path.join(__dirname, '..', 'js', name);
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  // `const` declarations in a script are not properties of the context, so evaluate expressions to reach them.
  const run = code => vm.runInContext(code, ctx);
  return { ctx, run };
}

module.exports = { loadCore };
