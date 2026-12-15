import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TeachNest — Admin Panel",
  description: "Admin panel for coaching institutes: courses, teachers, students, orders and settings.",
  // Installable on phones; institute sites (/s/<slug>) override these with their own.
  manifest: "/admin.webmanifest",
  applicationName: "TeachNest Admin",
  appleWebApp: { capable: true, title: "TeachNest", statusBarStyle: "default" },
  icons: { icon: "/admin-icon?size=192", apple: "/admin-icon?size=180" },
};

export const viewport: Viewport = {
  themeColor: "#263258",
  width: "device-width",
  initialScale: 1,
  // Lets the app use the full screen on notched phones (paired with safe-area padding).
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('cw_theme');if(location.pathname.indexOf('/s/')!==0&&(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches))){document.documentElement.classList.add('dark')}}catch(e){}})();`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
