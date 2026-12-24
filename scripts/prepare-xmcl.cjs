const fs = require('node:fs/promises');
const path = require('node:path');

const packagesDirectory = path.resolve(__dirname, '..', 'vendor', 'xmcl', 'packages');

async function main() {
  const entries = await fs.readdir(packagesDirectory, { withFileTypes: true });
  let patched = 0;

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(packagesDirectory, entry.name, 'package.json');
    let manifest;

    try {
      manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }

    const publish = manifest.publishConfig || {};
    let changed = false;
    for (const field of ['main', 'module', 'browser']) {
      const publishedEntry = publish[field];
      if (typeof publishedEntry === 'string' && manifest[field] !== publishedEntry) {
        manifest[field] = publishedEntry;
        changed = true;
      }
    }

    if (changed) {
      await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
      patched += 1;
    }
  }

  console.log('Prepared ' + patched + ' XMCL workspace package entry points.');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
