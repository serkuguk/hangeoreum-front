// Run: node scripts/check-dependency-patches.cjs
// Upstream fixes (remove patches once compatible releases include them):
// https://github.com/isaacs/minimatch/commit/77a0f5c4b80bdc641c3c930a1d9edf5ad2db57f8
// https://github.com/isaacs/node-glob/commit/4682e8c9babee1b385202ede36389634e12076d7
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

function installedPackage(...chain) {
  let from = createRequire(path.resolve('package.json'));
  let file;
  for (const name of chain) {
    file = from.resolve(`${name}/package.json`);
    from = createRequire(file);
  }
  return path.dirname(file);
}

const exclude = ['jest', '@jest/core', '@jest/transform', 'babel-plugin-istanbul', 'test-exclude'];
const globDir = installedPackage(...exclude, 'glob');
const minimatchDirs = new Set([
  installedPackage(...exclude, 'glob', 'minimatch'),
  installedPackage(...exclude, 'minimatch'),
  installedPackage('@angular/cli', 'pacote', 'npm-packlist', 'ignore-walk', 'minimatch'),
  installedPackage('@angular/cli', 'pacote', 'sigstore', '@sigstore/tuf', 'tuf-js', '@tufjs/models', 'minimatch'),
]);

async function check() {
  for (const dir of minimatchDirs) {
    for (const format of ['commonjs', 'esm']) {
      const { Minimatch } = await import(pathToFileURL(path.join(dir, 'dist', format, 'index.js')));
      const options = { optimizationLevel: 2 };
      const bounded = new Minimatch(Array(8).fill('**/../a/b').join('/'), { ...options, braceExpandMax: 64 });
      assert.equal(bounded.set.length, 64, `${dir}/${format}: expansion budget`);
      const small = new Minimatch('**/../a/b/**/../c/d', options);
      assert.equal(small.set.length, 4);
      assert.equal(small.match('../a/b/../c/d'), true);
      assert.equal(small.match('x/a/b/y/c/d'), true);
      const large = new Minimatch('{x,*}/{0..999}', options);
      assert.equal(large.set.length, 2000, `${dir}/${format}: skip quadratic deduplication`);
      assert.equal(large.match('y/999'), true);
      assert.equal(large.match('.y/5'), false);
    }
  }

  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hangeoreum-glob-check-'));
  try {
    for (const dir of ['a/a/a', 'a/b/b', 'b/a/a', 'b/b/b']) {
      fs.mkdirSync(path.join(cwd, dir), { recursive: true });
      fs.writeFileSync(path.join(cwd, dir, 'f'), '');
    }
    for (const format of ['commonjs', 'esm']) {
      const { glob, globStreamSync, globSync } = await import(pathToFileURL(path.join(globDir, 'dist', format, 'index.js')));
      assert.equal(globSync('**/f', { cwd }).length, 4);
      for (const sync of [false, true]) {
        const controller = new AbortController();
        const reason = new Error('security regression check');
        let reads = 0;
        const countedFs = { ...fs };
        const method = sync ? 'readdirSync' : 'readdir';
        countedFs[method] = (...args) => {
          if (++reads === 1) controller.abort(reason);
          return fs[method](...args);
        };
        const options = { cwd, signal: controller.signal, fs: countedFs };
        if (sync) {
          await new Promise((resolve, reject) => {
            const stream = globStreamSync('**', options);
            stream.on('error', error => {
              try { assert.equal(error, reason); resolve(); } catch (failure) { reject(failure); }
            });
            stream.on('end', () => reject(new Error('aborted stream completed without an error')));
            stream.resume();
          });
        } else {
          await assert.rejects(glob('**', options), error => error === reason);
        }
        await new Promise(resolve => setTimeout(resolve, 100));
        assert.equal(reads, 1, `${format}/${sync ? 'sync' : 'async'}: no filesystem reads after abort`);
      }
    }
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
  console.log('Dependency security backports: PASS (all installed affected versions, CommonJS and ESM)');
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
