import { fetchPublicSite } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Web-app manifest for one institute, so students can install its portal. */
export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  const site = await fetchPublicSite(params.slug, { cache: "no-store" }).catch(() => null);
  if (!site) return new Response("Not found", { status: 404 });
  const base = `/s/${site.slug}`;
  const manifest = {
    id: `${base}/learn`,
    name: site.institute.name,
    short_name: site.institute.name.length > 12 ? site.institute.name.split(/\s+/)[0] : site.institute.name,
    description: `Learn with ${site.institute.name}: courses, tests, notes and live classes.`,
    start_url: `${base}/learn`,
    scope: `${base}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f7fb",
    theme_color: site.theme.primary_color,
    icons: [
      { src: `${base}/app-icon?size=192`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}/app-icon?size=512`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${base}/app-icon?size=512&maskable=1`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
}
