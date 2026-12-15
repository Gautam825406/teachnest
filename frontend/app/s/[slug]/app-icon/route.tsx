import { ImageResponse } from "next/og";
import { fetchPublicSite, initials } from "@/lib/site";

export const dynamic = "force-dynamic";
// Edge runtime: the Node build of the image renderer can't load its font on Windows.
export const runtime = "edge";

const SIZES = new Set([180, 192, 512]);

/** PNG app icon in the institute's brand colour with its initials. */
export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const url = new URL(req.url);
  const requested = Number(url.searchParams.get("size"));
  const size = SIZES.has(requested) ? requested : 192;
  const maskable = url.searchParams.get("maskable") === "1";
  const site = await fetchPublicSite(params.slug, { cache: "no-store" }).catch(() => null);
  if (!site) return new Response("Not found", { status: 404 });
  const color = site.theme.primary_color;
  // Maskable icons get cropped to a circle/squircle by the OS: keep text in the safe zone.
  const font = Math.round(size * (maskable ? 0.3 : 0.38));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: `linear-gradient(140deg, ${color}, ${color}cc)`,
          color: "white",
          fontSize: font,
          fontWeight: 700,
          letterSpacing: -1,
          borderRadius: maskable ? 0 : Math.round(size * 0.22),
        }}
      >
        {initials(site.institute.name)}
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=300" } },
  );
}
