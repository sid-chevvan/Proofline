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

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
