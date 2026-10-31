import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RSCR — Recruitment Sourcing and Client Research",
  description:
    "Recruitment Sourcing and Client Research (RSCR) is a simple, self-hostable Applicant Tracking System built by Ankur Singh Rawat. Manage jobs, candidates, pipeline, interviews, and hiring analytics.",
  keywords: [
    "ATS",
    "Applicant Tracking System",
    "Recruitment",
    "Recruitment Sourcing and Client Research",
    "RSCR",
    "Ankur Singh Rawat",
  ],
  authors: [{ name: "Ankur Singh Rawat" }],
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "RSCR — Recruitment Sourcing and Client Research",
    description: "Recruitment Sourcing and Client Research — built by Ankur Singh Rawat",
    siteName: "Recruitment Sourcing and Client Research",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#06a2f5",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
