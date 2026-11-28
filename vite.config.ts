import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { marketDataPlugin } from './market-data.mjs';
export default defineConfig({ plugins: [react(), marketDataPlugin()], base: './' });
