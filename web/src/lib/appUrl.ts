/** Public link base for QR codes and shares. Inside the iPhone app the page is capacitor://localhost, which no one else can open. */
export const appBase = () => location.protocol === 'capacitor:'
  ? (import.meta.env.VITE_APP_URL as string | undefined) ?? 'https://bberikulu-itbil.github.io/key-to-life/'
  : location.origin + location.pathname
