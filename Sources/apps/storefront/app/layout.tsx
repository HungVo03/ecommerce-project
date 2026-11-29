import type { Metadata, Viewport } from 'next';
import { Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { CartProvider } from '../context/CartContext';
import { StaffAuthProvider } from '../context/StaffAuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import CustomCursor from '../components/CustomCursor';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import Overlays from '../components/Overlays';

const newsreader = Newsreader({
  subsets: ['latin', 'vietnamese'],
  style: ['normal', 'italic'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-brand',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-ui',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Trà Sữa Cưng (Cưng Tea) · Korean Aesthetic Cafe & Tea Atelier',
  description: 'Trà Sữa Cưng (Cưng Tea) - Thương hiệu trà sữa nướng, trà trái cây tươi và cà phê phong cách Hàn Quốc ấm cúng & hiện đại.',
  applicationName: 'Cưng Tea',
  appleWebApp: {
    capable: true,
    title: 'Cưng Tea',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAF8F5' },
    { media: '(prefers-color-scheme: dark)', color: '#12110F' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`dark scroll-smooth ${newsreader.variable} ${plusJakartaSans.variable}`}
      data-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="bg-swiss-canvas text-swiss-dark antialiased min-h-screen flex flex-col justify-between font-ui">
        <StaffAuthProvider>
          <ThemeProvider>
            <CartProvider>
              {/* Custom magnetic cursor on desktop */}
              <CustomCursor />

              {/* Navigation */}
              <Navbar />

              {/* Main content view */}
              <main className="flex-1 pb-20 md:pb-0">
                {children}
              </main>

              {/* Footer */}
              <Footer />

              {/* Client-side dynamic overlays */}
              <Overlays />
            </CartProvider>
          </ThemeProvider>
        </StaffAuthProvider>
      </body>
    </html>
  );
}
