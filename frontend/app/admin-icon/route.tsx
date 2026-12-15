import { ImageResponse } from "next/og";

// Edge runtime: the Node build of the image renderer can't load its font on Windows.
export const runtime = "edge";

const SIZES = new Set([180, 192, 512]);

/** PNG app icon for the admin panel (brand gradient + "TN"). */
export function GET(req: Request) {
  const url = new URL(req.url);
  const requested = Number(url.searchParams.get("size"));
  const size = SIZES.has(requested) ? requested : 192;
  const maskable = url.searchParams.get("maskable") === "1";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(140deg, #2f3f6e, #17213c)",
          color: "white",
          fontSize: Math.round(size * (maskable ? 0.3 : 0.38)),
          fontWeight: 700,
          letterSpacing: -1,
          borderRadius: maskable ? 0 : Math.round(size * 0.22),
        }}
      >
        TN
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
