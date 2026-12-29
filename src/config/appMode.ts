/**
 * Phone (Android) build: every network AI call is disabled.
 * Chat, voice and video calls run fully on-device.
 */
export const OFFLINE_ONLY = true;

export function isNativeApp(): boolean {
  try {
    return Boolean((window as any).Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}
