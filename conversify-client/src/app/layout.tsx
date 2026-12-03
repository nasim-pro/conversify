import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Conversify — Chat, Audio & Video Calls",
  description:
    "A real-time messaging workspace with audio and video calls, online presence, and conversation history.",
  applicationName: "Conversify",
  icons: {
    icon: "/window.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#020617",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
