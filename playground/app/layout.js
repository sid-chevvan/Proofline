import './style.css';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

// Web analytics + speed insights only on Vercel deployments. Local and desktop
// builds never beacon anywhere (the app promises on-device privacy).
const onVercel = Boolean(process.env.NEXT_PUBLIC_VERCEL_ENV) && process.env.NEXT_PUBLIC_VERCEL_ENV !== 'development';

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
        {onVercel && <><Analytics /><SpeedInsights /></>}
      </body>
    </html>
  );
}
