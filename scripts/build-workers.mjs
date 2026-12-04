import { build } from 'esbuild';

await Promise.all([
  build({
    entryPoints: ['src/background/index.ts'],
    bundle: true,
    format: 'esm',
    target: 'chrome120',
    outfile: 'dist/background.js',
    sourcemap: false,
  }),
  build({
    entryPoints: ['src/content/bridge.ts'],
    bundle: true,
    format: 'iife',
    target: 'chrome120',
    outfile: 'dist/content-bridge.js',
    sourcemap: false,
  }),
]);

console.log('Built dist/background.js and dist/content-bridge.js');
