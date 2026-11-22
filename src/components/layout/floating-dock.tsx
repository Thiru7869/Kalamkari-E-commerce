'use client';

import { usePathname } from 'next/navigation';
import { WhatsAppFloat } from './whatsapp-float';

/**
 * The one fixed control in the bottom-right corner, and only where it belongs.
 *
 * It used to be a cluster: a chat assistant, a back-to-top button and this.
 * The assistant and back-to-top were removed — a buyer on a product page does
 * not need a chat launcher sitting on the cloth, and the browser already has a
 * gesture for "go to the top" — which leaves WhatsApp, and WhatsApp earns its
 * place only where the next step is a conversation rather than a purchase: the
 * journal, contact, and a commission. It is not on the shop, a product page,
 * the bag or checkout, where a fixed button would cover what is being bought.
 *
 * It renders nothing at all until the store publishes a number (see
 * `whatsappHref()`), like every other contact channel on this site.
 *
 * On a phone it sits above the tab bar and clears the safe area.
 */
const WHATSAPP_ROUTES = ['/journal', '/contact', '/custom'];

export function FloatingDock() {
  const pathname = usePathname();
  if (!WHATSAPP_ROUTES.some((prefix) => pathname.startsWith(prefix))) return null;

  return (
    <div className="pointer-events-none fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex flex-col items-end md:bottom-6 md:right-6">
      <WhatsAppFloat />
    </div>
  );
}
