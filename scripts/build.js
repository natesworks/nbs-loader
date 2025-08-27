const esbuild = require('esbuild');

esbuild.build({
  entryPoints: ['src/loader.ts'],
  bundle: true,
  format: 'iife',
  platform: 'neutral',
  target: 'es2020',
  outfile: 'loader.js',
  logLevel: 'info',
}).catch((e) => {
  console.error(e);
  process.exit(1);
});