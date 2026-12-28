import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  optimizeDeps: { include: ['three'] },
  build: {
    target: ['es2020', 'safari15'],
    assetsInlineLimit: 2048,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js/, priority: 20 },
            { name: 'reef-engine', test: /node_modules[\\/]three[\\/]/ },
          ],
        },
      },
    },
  },
})
