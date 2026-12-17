import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Rethink_Sans } from "next/font/google";
import "./globals.css";

const rethink = Rethink_Sans({
  variable: "--font-rethink",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: { default: "À main levée — sondages en direct", template: "%s · À main levée" },
  description: "Sondages en direct pour la classe, propulsés par Redis.",
};

export const viewport: Viewport = {
  themeColor: "#1d3f95",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${rethink.variable} ${jetbrains.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-glaze text-ink">{children}</body>
    </html>
  );
}
