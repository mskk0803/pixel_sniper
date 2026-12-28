import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

function resolveSiteUrl(): string {
  const explicit = env?.VITE_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const prodHost = env?.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodHost) return `https://${prodHost.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  const previewHost = env?.VERCEL_URL?.trim();
  if (previewHost) return `https://${previewHost.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  return '';
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-og-url',
      transformIndexHtml(html) {
        const siteUrl = resolveSiteUrl();
        return html.replace(/%OG_BASE_URL%/g, siteUrl);
      },
    },
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    watch: {
      usePolling: env?.CHOKIDAR_USEPOLLING === 'true',
    },
  },
});
