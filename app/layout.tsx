import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://moment-ledger-timestamps.samwrite032.chatgpt.site'),
  title: 'Moment Ledger — Timestamp Recorder',
  description: 'Fast timestamp recording, filtering, analysis, and Excel export.',
  openGraph: {
    title: 'Moment Ledger — Timestamp Recorder',
    description: 'Capture, organize, and understand every timestamp.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Moment Ledger timestamp dashboard' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Moment Ledger — Timestamp Recorder',
    description: 'Capture, organize, and understand every timestamp.',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
