import { isValidNonce } from '@/lib/csp';
import { serializeJsonLd } from '@/lib/structured-data';

/**
 * A JSON-LD data block. The JSON is the script's only child, a plain string: React 19 writes a
 * script's string child as is (no HTML escaping; it only breaks up "<script" sequences), so no
 * raw-HTML prop is needed, and `serializeJsonLd` leaves no "<" in it anyway.
 *
 * A data block never runs, but it carries the page's CSP nonce (from the request, `x-nonce`) so
 * every script tag on the page has one (`tests/e2e/csp.spec.ts`). The browser hides the nonce
 * attribute after parsing, hence `suppressHydrationWarning`.
 */
export default function JsonLd({ data, nonce }: { data: object; nonce?: string | null }) {
  return (
    <script type="application/ld+json" nonce={isValidNonce(nonce) ? nonce : undefined} suppressHydrationWarning>
      {serializeJsonLd(data)}
    </script>
  );
}
