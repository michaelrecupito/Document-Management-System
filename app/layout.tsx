import type { Metadata } from "next";
import { Frank_Ruhl_Libre, Public_Sans } from "next/font/google";
import "./globals.css";

const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans", display: "swap" });
const frankRuhl = Frank_Ruhl_Libre({ subsets: ["latin"], weight: ["700"], variable: "--font-frank-ruhl", display: "swap" });

export const metadata: Metadata = {
  title: "SDC Policy & Training",
  description: "Security Dynamics Corp internal policy and training portal",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased ${publicSans.variable} ${frankRuhl.variable}`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
