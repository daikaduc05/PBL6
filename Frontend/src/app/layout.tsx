import type { Metadata } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import { Providers } from "@/components/providers";
import "@/styles/globals.css";

// Clay world type: Baloo 2 (round, heavy) for display and headings, Nunito
// for reading. Both ship the Vietnamese subset, so diacritics stay in-font.
const nunito = Nunito({ subsets: ["latin", "vietnamese"], variable: "--font-nunito" });
const baloo = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-baloo",
});

export const metadata: Metadata = {
  title: "English Self-Study",
  description: "Nền tảng tự học tiếng Anh",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${nunito.variable} ${baloo.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
