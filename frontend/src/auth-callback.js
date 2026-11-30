export function authCallbackURL(currentUrl) {
  const current = new URL(currentUrl);
  if (current.protocol !== "https:" && current.protocol !== "http:") {
    throw new TypeError("Authentication callback must use HTTP or HTTPS.");
  }
  return new URL("/", current.origin).href;
}
