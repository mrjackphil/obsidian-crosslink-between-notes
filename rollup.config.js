import typescript from '@rollup/plugin-typescript';
import {nodeResolve} from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

const watch = !!process.env.ROLLUP_WATCH;

export default {
  input: 'main.ts',
  output: {
    dir: '.',
    sourcemap: watch ? 'inline' : false,
    format: 'cjs',
    exports: 'default'
  },
  external: ['obsidian'],
  plugins: [
    typescript({sourceMap: watch, inlineSources: watch}),
    nodeResolve({browser: true}),
    commonjs(),
  ]
};