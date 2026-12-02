export function registerServiceWorker(): void {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Offline SW registration fails silently on insecure non-localhost HTTP origins (e.g. LAN HTTP)
      })
    })
  }
}
