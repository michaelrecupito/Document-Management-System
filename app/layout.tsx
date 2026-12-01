import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SDC Policy & Training",
  description: "Security Dynamics Corp. internal policy and training portal",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
