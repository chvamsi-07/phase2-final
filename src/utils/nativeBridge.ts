/**
 * Honest Capacitor Android bridge helper for Campus Sync Phase-2 features.
 * Reports actual runtime capability instead of pretending browser previews have
 * Android NotificationListenerService permissions.
 */

export interface NotificationAccessStatus {
  available: boolean;
  granted: boolean;
  platform: 'android' | 'web';
  supportedPackages: string[];
}

interface CampusSyncDbPluginShape {
  getNotificationAccessStatus?: () => Promise<{
    granted: boolean;
    platform?: string;
    supportedPackages?: string[];
  }>;
  openNotificationListenerSettings?: () => Promise<{ opened: boolean }>;
}

function getNativePlugin(): CampusSyncDbPluginShape | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: { Plugins?: { CampusSyncDb?: CampusSyncDbPluginShape } } }).Capacitor;
  return cap?.Plugins?.CampusSyncDb ?? null;
}

export async function getNotificationAccessStatus(): Promise<NotificationAccessStatus> {
  const plugin = getNativePlugin();
  if (plugin?.getNotificationAccessStatus) {
    try {
      const res = await plugin.getNotificationAccessStatus();
      return {
        available: true,
        granted: Boolean(res.granted),
        platform: 'android',
        supportedPackages: res.supportedPackages ?? ['com.whatsapp', 'com.whatsapp.w4b'],
      };
    } catch {
      return {
        available: true,
        granted: false,
        platform: 'android',
        supportedPackages: ['com.whatsapp', 'com.whatsapp.w4b'],
      };
    }
  }
  return {
    available: false,
    granted: false,
    platform: 'web',
    supportedPackages: ['com.whatsapp', 'com.whatsapp.w4b'],
  };
}

export async function openAndroidNotificationSettings(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (plugin?.openNotificationListenerSettings) {
    const res = await plugin.openNotificationListenerSettings();
    return Boolean(res.opened);
  }
  return false;
}
