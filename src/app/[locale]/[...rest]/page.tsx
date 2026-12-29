import { notFound } from 'next/navigation';

// Unknown paths render the app's own not-found page inside the [locale] layout. That page is
// rendered per request, so its scripts carry the CSP nonce (src/proxy.ts); Next.js's built-in
// 404 is prerendered at build time and its scripts would have no nonce.
export default function UnknownPage() {
  notFound();
}
