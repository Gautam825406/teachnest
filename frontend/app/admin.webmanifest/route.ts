/** Web app manifest for the admin panel, so staff can add it to a phone's
 *  home screen and open it full-screen like an app. Institute websites use
 *  their own manifest (app/s/[slug]/manifest.webmanifest). */
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: "TeachNest Admin",
    short_name: "TeachNest",
    description: "Manage your coaching institute: courses, students, tests, orders and website.",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f5f4",
    theme_color: "#263258",
    icons: [
      { src: "/admin-icon?size=192", sizes: "192x192", type: "image/png" },
      { src: "/admin-icon?size=512", sizes: "512x512", type: "image/png" },
      { src: "/admin-icon?size=512&maskable=1", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
