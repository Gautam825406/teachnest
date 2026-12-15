import type { AuthUser } from "@/lib/api";

export const PERMISSIONS: string[] = [
  "View Course", "Manage Course", "View Videos", "Manage Videos",
  "View Students", "Manage Students", "View Coupons", "Manage Coupons",
  "View Users", "Manage Users", "Help Request", "Notification",
  "Banners", "Score Sheet", "Purchases", "Leads",
  "View Test Series", "Manage Test Series", "View Seminars", "Manage Seminars",
  "View Ebook", "Manage Ebook", "Manage OTP",
  "View Item Bundles", "Manage Item Bundles",
  "View Previous Paper", "Manage Previous Paper",
  "View PDFs/Notes", "Manage PDFs/Notes",
  "Current Affairs & Latest Jobs", "View Playlist", "Manage Playlist",
  "Transfer Order", "Refund Order", "Integrations",
  "View Teachers", "Manage Teachers",
];

/* ------------------------------------------------------------------ */
/* Page access (mirrors backend/app/access.py)                         */
/* ------------------------------------------------------------------ */


/** Any signed-in institute user. */
export const OPEN = "__open__";
/** Institute Admin only. */
export const ADMIN_ONLY = "__admin__";
/** Teachers and the Admin (the doubts inbox checks the role, not a permission). */
export const TEACHER_OR_ADMIN = "__teacher_or_admin__";

/** Page path prefix → what it takes to open the page. Longest prefix wins. */
const PAGE_RULES: [string, string][] = [
  ["/dashboard", OPEN],
  ["/dashboard/coming-soon", OPEN],
  ["/dashboard/courses", "View Course"],
  ["/dashboard/courses/new", "Manage Course"],
  ["/dashboard/courses/copy", "Manage Course"],
  ["/dashboard/courses/videos", "View Videos"],
  ["/dashboard/teachers", "View Teachers"],
  ["/dashboard/seminars", "View Seminars"],
  ["/dashboard/bundles", "View Item Bundles"],
  ["/dashboard/youtube-playlist", "View Playlist"],
  ["/dashboard/test-series", "View Test Series"],
  ["/dashboard/doubts", TEACHER_OR_ADMIN],
  ["/dashboard/ai-generator", "Manage Test Series"],
  ["/dashboard/video-assignments", "View Videos"],
  ["/dashboard/test-assignments", "View Test Series"],
  ["/dashboard/notes", "View PDFs/Notes"],
  ["/dashboard/previous-papers", "View Previous Paper"],
  ["/dashboard/score-sheet", "Score Sheet"],
  ["/dashboard/ebooks", "View Ebook"],
  ["/dashboard/students", "View Students"],
  ["/dashboard/leads", "Leads"],
  ["/dashboard/toppers", "View Students"],
  ["/dashboard/banners", "Banners"],
  ["/dashboard/notifications", "Notification"],
  ["/dashboard/current-affairs", "Current Affairs & Latest Jobs"],
  ["/dashboard/jobs", "Current Affairs & Latest Jobs"],
  ["/dashboard/orders", "Purchases"],
  ["/dashboard/coupons", "View Coupons"],
  ["/dashboard/otp-usage", "Manage OTP"],
  ["/dashboard/support", "Help Request"],
  ["/dashboard/integrations", "Integrations"],
  ["/dashboard/users", "View Users"],
  ["/dashboard/roles", "View Users"],
  ["/dashboard/logs", "View Course"],
  ["/dashboard/settings", ADMIN_ONLY],
  ["/dashboard/website", ADMIN_ONLY],
  ["/dashboard/website", ADMIN_ONLY],
];

/** What it takes to open a page (query string ignored). */
export function pageRequirement(href: string): string {
  const path = href.split("?")[0].replace(/\/$/, "") || "/";
  let best: [string, string] | null = null;
  for (const rule of PAGE_RULES) {
    const [prefix] = rule;
    if ((path === prefix || path.startsWith(prefix + "/")) && (!best || prefix.length > best[0].length)) best = rule;
  }
  // /dashboard/courses/<id>/edit changes a course
  if (/^\/dashboard\/courses\/[^/]+\/edit$/.test(path)) return "Manage Course";
  return best ? best[1] : ADMIN_ONLY;
}

export function hasPermission(user: AuthUser | null, permission: string): boolean {
  if (!user) return false;
  if (user.is_admin) return true;
  return (user.permissions ?? []).includes(permission);
}

export function canOpen(user: AuthUser | null, href: string): boolean {
  if (!user) return false;
  const need = pageRequirement(href);
  if (need === OPEN || user.is_admin) return true;
  if (need === ADMIN_ONLY) return false;
  if (need === TEACHER_OR_ADMIN) return (user.role || "").toLowerCase() === "teacher";
  return hasPermission(user, need);
}
