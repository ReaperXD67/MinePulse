// A hosted demo has no Minecraft server behind it. When this is on, the site lists
// the seeded worlds, says that they are samples, and refuses every change.
export const SAMPLE_SITE = process.env.NEXT_PUBLIC_SAMPLE_SITE === "true";

// These only touch the visitor's own session or cookie.
export const SAMPLE_SITE_ACTIONS: ReadonlySet<string> = new Set([
  "/api/auth/login",
  "/api/auth/logout",
  "/api/marketplace/shuffle"
]);
