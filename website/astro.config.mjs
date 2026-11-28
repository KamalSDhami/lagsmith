import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// SITE is the public URL (Vercel project + the owner's subdomain). Change it in one place.
export const SITE = process.env.SITE_URL || "https://lagsmith.kamaldhami.in";

export default defineConfig({
  site: SITE,
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [sitemap()],
});
