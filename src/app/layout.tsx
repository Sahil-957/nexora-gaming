import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Fredoka, Geist, Geist_Mono, Orbitron, Rubik, Sora } from "next/font/google";
import { ThemePicker } from "@/components/site/theme-picker";
import { Toaster } from "@/components/ui/sonner";
import { THEME_INIT_SCRIPT } from "@/lib/themes";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Rounded, friendly headings and a wide techno face (close to the logo lettering) for small labels.
const display = Fredoka({ variable: "--font-fredoka", subsets: ["latin"] });
// Heading faces for the other candidate themes (see globals.css and lib/themes.ts).
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["600", "700", "800"], style: ["italic"] });
const sora = Sora({ variable: "--font-sora", subsets: ["latin"] });
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin"] });
const pixel = Orbitron({ variable: "--font-pixel-face", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Nexora Gaming — PS5 gaming and racing sim in Koparkhairane, Navi Mumbai",
    template: "%s · Nexora Gaming",
  },
  description:
    "Nexora Gaming: PS5 gaming, racing sim and multiplayer sessions in Koparkhairane, Navi Mumbai. See what is free and book your station online.",
};

export const viewport: Viewport = {
  themeColor: "#f6f3fd",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${barlow.variable} ${sora.variable} ${rubik.variable} ${pixel.variable} h-full antialiased`}
      // The inline script below may set data-theme before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <ThemePicker />
        <Toaster theme="light" position="top-center" richColors />
      </body>
    </html>
  );
}
