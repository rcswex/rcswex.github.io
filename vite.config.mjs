import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/postcss';
import {fileURLToPath} from 'node:url';
export default defineConfig({
 root:fileURLToPath(new URL('./src/diatonic',import.meta.url)),
 base:'/diatonic/',
 publicDir:false,
 plugins:[react()],
 resolve:{alias:{'@':fileURLToPath(new URL('./src/diatonic',import.meta.url))}},
 css:{postcss:{plugins:[tailwindcss()]}},
 build:{outDir:fileURLToPath(new URL('./diatonic',import.meta.url)),emptyOutDir:true}
});
