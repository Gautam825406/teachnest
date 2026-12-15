import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fetchPublicSite } from "@/lib/site";

/* Every institute's site is installable as its own app ("Add to Home
 * Screen"): own name, icon and colour, opening straight into the portal. */

async function load(slug: string) {
  return fetchPublicSite(slug, { next: { revalidate: 60 } }).catch(() => null);
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const site = await load(params.slug);
  if (!site) return {};
  const base = `/s/${site.slug}`;
  return {
    manifest: `${base}/manifest.webmanifest`,
    applicationName: site.institute.name,
    appleWebApp: { capable: true, title: site.institute.name, statusBarStyle: "default" },
    icons: {
      icon: [{ url: `${base}/app-icon?size=192`, sizes: "192x192", type: "image/png" }],
      apple: [{ url: `${base}/app-icon?size=180`, sizes: "180x180", type: "image/png" }],
    },
    formatDetection: { telephone: false },
  };
}

export async function generateViewport({ params }: { params: { slug: string } }): Promise<Viewport> {
  const site = await load(params.slug);
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: site?.theme.primary_color || "#2f3f6e",
  };
}

export default function InstituteLayout({ children }: { children: ReactNode }) {
  return children;
}
