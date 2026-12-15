"use client";
import type { ReactNode } from "react";
import StudentShell from "@/components/site/StudentShell";

/* One shell for the whole student portal: it survives page changes, so the
 * site and session load once rather than on every click. */
export default function LearnLayout({ children, params }: { children: ReactNode; params: { slug: string } }) {
  return <StudentShell slug={params.slug}>{children}</StudentShell>;
}
