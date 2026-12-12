import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { apiRequest } from '@/lib/auth';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function projectId(): string | null {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

/** Account-wide preference. This phone still has to register its own token. */
export async function pushPreference(): Promise<boolean> {
  const response = await apiRequest('/notifications/preferences/');
  if (!response.ok) return false;
  const body = (await response.json()) as { push_enabled?: boolean };
  return Boolean(body.push_enabled);
}

/** Ask the system, register this phone, and turn the account preference on. */
export async function enablePush(): Promise<string | null> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Beedero',
      importance: 5,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const next =
    current.status === 'granted' ? current : await Notifications.requestPermissionsAsync();
  if (next.status !== 'granted') {
    return 'Allow notifications for Beedero in the system settings.';
  }
  const id = projectId();
  if (!id) {
    return 'This build has no EAS project yet, so it cannot receive push.';
  }
  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  } catch {
    return 'Push needs a development build. Expo Go on Android cannot register a phone.';
  }
  const registered = await apiRequest('/notifications/push-token/', {
    method: 'POST',
    body: { token },
  });
  if (!registered.ok) return 'Could not register this phone.';
  const pref = await apiRequest('/notifications/preferences/', {
    method: 'PATCH',
    body: { push_enabled: true },
  });
  if (!pref.ok) return 'Could not turn notifications on.';
  return null;
}

/** Turns push off for the account, the same switch as on the website. */
export async function disablePush(): Promise<string | null> {
  const removed = await apiRequest('/notifications/push-token/', { method: 'DELETE', body: {} });
  if (!removed.ok && removed.status !== 204) return 'Could not turn notifications off.';
  const pref = await apiRequest('/notifications/preferences/', {
    method: 'PATCH',
    body: { push_enabled: false },
  });
  if (!pref.ok) return 'Could not turn notifications off.';
  return null;
}
