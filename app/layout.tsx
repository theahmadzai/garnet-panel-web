import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "garnet panel",
  description: "Self-service container platform",
};

export default function RootLayout({ children }:
    { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
