import type { Metadata, Viewport } from "next";
import { Titillium_Web, Fredoka, Geist, Geist_Mono, Orbitron, Rubik, Sora } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Rounded, friendly headings and a wide techno face (close to the logo lettering) for small labels.
const display = Fredoka({ variable: "--font-fredoka", subsets: ["latin"] });
const titillium = Titillium_Web({ variable: "--font-titillium", subsets: ["latin"], weight: ["400", "600", "700", "900"] });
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
  themeColor: "#0d0e12",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${titillium.variable} ${sora.variable} ${rubik.variable} ${pixel.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster theme="dark" position="top-center" richColors />
      </body>
    </html>
  );
}
