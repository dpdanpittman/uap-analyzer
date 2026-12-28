import { defineConfig } from 'astro/config';

// Deployment target: uap.mabus.ai via Caddy → k8s nginx pod (hostPort 3404)
// See site/k8s/uap-website.yaml for the deployment manifest.
export default defineConfig({
  compressHTML: true, // keep the spaces between inline elements as they were before Astro 7
  site: 'https://uap.mabus.ai',
});
