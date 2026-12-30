import './style.css';

export const metadata = {
  metadataBase: new URL('https://proofline.iexdevs.com'),
  title: 'Proofline',
  applicationName: 'Proofline',
  description:
    'A local, AI-free writing app. Paste text to see which English clichés Proofline underlines. Everything stays on your device.',
  openGraph: {
    title: 'Proofline',
    description: 'A local, AI-free writing app that underlines AI clichés.',
    url: 'https://proofline.iexdevs.com',
    siteName: 'Proofline',
    type: 'website',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="ff-skip" href="#main">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
