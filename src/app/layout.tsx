
import type { Metadata } from "next";
import { Inter as FontSans } from "next/font/google";
import "@/app/globals.css";
import { AuthProvider } from '@/components/auth/AuthProvider';
import { CondominioProvider } from '@/contexts/CondominioContext';
import { PaletteProvider } from '@/contexts/PaletteContext';
import { Toaster } from '@/components/ui/toaster';
import { cn } from '@/lib/utils';
import { ThemeProvider } from "@/components/theme-provider";
import { cookies } from 'next/headers'; 

const fontSans = FontSans({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'CorperuOne', 
  description: 'Sistema de Gestión de Condominios por CorperuOne', 
};

const PALETTE_STORAGE_KEY = 'corperuone_selected_palette_id'; // Updated key
const VALID_PALETTE_IDS = ['kossli-default', 'oceanic', 'forest', 'sunset', 'mono-blue', 'high-contrast', 'warm-cozy', 'cool-modern'];
const DEFAULT_PALETTE_ID = 'cool-modern'; 
const THEME_COOKIE_NAME = "kosslisoft-theme"; 


const InitializePaletteThemeScript = () => (
  <script
    dangerouslySetInnerHTML={{
      __html: `
(function() {
  try {
    var storageKey = '${PALETTE_STORAGE_KEY}';
    var validPaletteIds = ${JSON.stringify(VALID_PALETTE_IDS)};
    var defaultPaletteId = '${DEFAULT_PALETTE_ID}';
    var docEl = document.documentElement;
    var storedPaletteId = localStorage.getItem(storageKey);
    var targetPaletteId = defaultPaletteId;

    if (storedPaletteId && validPaletteIds.includes(storedPaletteId)) {
      targetPaletteId = storedPaletteId;
    }

    validPaletteIds.forEach(function(id) {
      docEl.classList.remove('theme-' + id);
    });

    docEl.classList.add('theme-' + targetPaletteId);
  } catch (e) {
    console.error('CorperuOne Initial Palette Script Error:', e); 
  }
})();
      `,
    }}
  />
);

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <InitializePaletteThemeScript />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body
        className={cn(
          "min-h-screen bg-background font-sans antialiased",
          fontSans.variable
        )}
      >
        <ThemeProvider 
          attribute="class" 
          defaultTheme="light" 
          enableSystem
        >
          <PaletteProvider>
            <AuthProvider>
              <CondominioProvider>
                {children}
                <Toaster />
              </CondominioProvider>
            </AuthProvider>
          </PaletteProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
