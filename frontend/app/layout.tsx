import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { CookieNotice } from "@/components/legal/CookieNotice";

const THEME_INIT_SCRIPT = `(function(){try{var k='theme',s=localStorage.getItem(k)||'system',d=window.matchMedia('(prefers-color-scheme: dark)').matches,r=s==='system'?(d?'dark':'light'):s,e=document.documentElement;e.classList.remove('light','dark');e.classList.add(r==='dark'?'dark':'light');e.style.colorScheme=r==='dark'?'dark':'light';}catch(_){}})();`;

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ShiftSync · Intelligent Timetable Management",
    template: "ShiftSync · %s",
  },
  description: "Constraint-aware CP-SAT scheduling and resource management platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${jakarta.variable} font-sans antialiased`} suppressHydrationWarning>
        <Script id="shiftsync-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider>
            {children}
            <Toaster position="bottom-right" closeButton />
            <CookieNotice />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
