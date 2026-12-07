/**
 * Optional device notifications. The in-app banner is the primary reminder channel;
 * browser notifications may be blocked or dismissed (report Section 5.2.1), so they are a bonus only.
 */
export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window;

export const notificationPermission = () => (notificationsSupported() ? Notification.permission : 'unsupported');

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function notifyDevice(title, body) {
  if (notificationPermission() !== 'granted') return;
  try {
    new Notification(title, { body, tag: 'akl-seat-demo', renotify: true });
  } catch {
    // Some mobile browsers only allow notifications from a service worker; the in-app banner still shows.
  }
}
