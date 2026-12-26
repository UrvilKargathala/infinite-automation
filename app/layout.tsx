import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { ConfirmHost } from "@/components/ui/ConfirmDialog";
import "./globals.css";
import { LayoutShell } from "@/components/layout/LayoutShell";
import { ReactQueryProvider } from "@/components/providers/ReactQueryProvider";

// 400 for text, 500 for titles and numbers, 600 for key totals only.
const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Infinite Automation Dashboard",
  description: "Internal operations dashboard for Infinite Automation",
  icons: {
    icon: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={dmSans.variable}>
      <body>
        <ReactQueryProvider>
          <LayoutShell>{children}</LayoutShell>
        </ReactQueryProvider>
        <ConfirmHost />
        <Toaster
          position="top-right"
          richColors
          // sonner styles toasts through these variables.
          style={
            {
              "--normal-bg": "#FFFFFF",
              "--normal-border": "#E5E7EB",
              "--normal-text": "#16181D",
              "--success-bg": "#ECFDF5",
              "--success-border": "#A7F3D0",
              "--success-text": "#047857",
              "--error-bg": "#FEF2F2",
              "--error-border": "#FECACA",
              "--error-text": "#B91C1C",
              "--warning-bg": "#FFFBEB",
              "--warning-border": "#FDE68A",
              "--warning-text": "#B45309",
              "--info-bg": "#EAF1FC",
              "--info-border": "#BFD3F5",
              "--info-text": "#1C5FCC",
              "--border-radius": "16px",
            } as React.CSSProperties
          }
          toastOptions={{
            classNames: {
              toast: "!font-sans glass-pop",
            },
          }}
        />
      </body>
    </html>
  );
}
