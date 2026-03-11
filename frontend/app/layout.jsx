import './globals.css';

export const metadata = {
  title: 'Clipzy — Viral Clips on Autopilot',
  description: 'Turn any long video into viral short clips automatically. AI-powered clipping for TikTok, Reels & Shorts.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="grain antialiased">{children}</body>
    </html>
  );
}