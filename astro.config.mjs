import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  integrations: [svelte(), react()],
  vite: {
    plugins: [tailwindcss()],
    // bundle these when the dev server starts, so it never has to re-bundle them mid-session
    // (that caused "Outdated Optimize Dep" errors and pages that wouldn't load until a restart)
    optimizeDeps: {
      include: ['@noble/post-quantum/ml-kem.js', '@noble/curves/ed25519.js', 'chart.js', 'motion/react', 'lucide-react', 'clsx', 'tailwind-merge'],
    },
  },
});
