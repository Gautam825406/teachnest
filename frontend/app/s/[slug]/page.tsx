import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteRenderer from "@/components/site/SiteRenderer";
import { fetchPublicSite } from "@/lib/site";

// Always render the latest saved content (the owner may have just published).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const site = await fetchPublicSite(params.slug, { cache: "no-store" }).catch(() => null);
  if (!site) return { title: "Institute not found" };
  const hero = site.sections.find((s) => s.type === "hero");
  const description = hero?.subtitle || `Courses, tests and classes from ${site.institute.name}.`;
  return {
    title: hero?.title ? `${hero.title} | ${site.institute.name}` : site.institute.name,
    description,
    openGraph: { title: site.institute.name, description, type: "website", siteName: site.institute.name },
  };
}

export default async function InstituteSitePage({ params }: { params: { slug: string } }) {
  const site = await fetchPublicSite(params.slug, { cache: "no-store" }).catch(() => null);
  if (!site) notFound();
  return <SiteRenderer site={site} base={`/s/${site.slug}`} />;
}
