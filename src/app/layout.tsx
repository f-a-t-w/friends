import type { Metadata, Viewport } from "next";
import { Karla, Young_Serif } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const karla = Karla({
  subsets: ["latin", "latin-ext"],
  variable: "--font-karla",
});

const youngSerif = Young_Serif({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--font-young-serif",
});

export const metadata: Metadata = {
  title: {
    default: "friends around the World",
    template: "%s · friends",
  },
  description:
    "Get your friends on one map. It shows roughly where everyone is, give or take 25 km, and never an exact spot.",
};

export const viewport: Viewport = {
  themeColor: "#cfe3da",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn(
        "h-full antialiased font-sans",
        karla.variable,
        youngSerif.variable,
      )}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
