// Microsoft Store PWA target: the packaged build is served only from this
// hostname. It is Free with no ads and optional Microsoft add-ons
// (MS_IAP_ENABLED=true 29/12/2026). The regular web
// hostname keeps the existing shop behaviour unchanged.
export const MICROSOFT_HOST = 'lemoo-block-puzzle-ms.ptptptptc.workers.dev';

export function isMicrosoftBuild(hostname = globalThis.location?.hostname || '') {
  return String(hostname).toLowerCase() === MICROSOFT_HOST;
}

export function applyMicrosoftFreeAccess(profile) {
  if (profile && typeof profile === 'object') {
    profile.plus = true;
    profile.removeAds = true;
  }
  return profile;
}

// Billing env suy tu hostname: chi ban *-ms moi co env Microsoft.
// msIapEnabled(env) true tren hostname Microsoft (flag bat 29/12 sau
// khi add-on submit) -> shop/restore that render, main khong cap
// free-access nua; goi chua In Store thi purchase unavailable.
export function microsoftStoreEnv(hostname = globalThis.location?.hostname || '') {
  return isMicrosoftBuild(hostname)
    ? { VITE_STORE_TARGET: 'microsoft', VITE_MS_IAP_ENABLED: 'true' }
    : {};
}
