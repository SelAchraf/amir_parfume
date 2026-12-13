/**
 * The shop's phone and WhatsApp on error pages (D-094): those pages show when the api cannot be reached, so they
 * cannot read them from the settings. Same number as `server/prisma/seeds/settings.json` (a test keeps them
 * equal); if the shop's number changes, change both and redeploy.
 */
export const SHOP_PHONE = "+213540567653";
export const SHOP_WHATSAPP = "+213540567653";
