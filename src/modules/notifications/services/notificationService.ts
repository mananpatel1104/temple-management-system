import { functionsClient } from '@shared/lib/functionsClient';
import type { NotificationListResult } from '../types/notification.types';

export interface NotificationIdentity {
  sessionToken?: string | null;
  memberId?: string | null;
  notificationCredential?: string | null;
}

function credentials(identity: NotificationIdentity) {
  // An editor request must never carry a fallback devotee credential.
  return identity.sessionToken ? {} : { memberId: identity.memberId, notificationCredential: identity.notificationCredential };
}

export const notificationService = {
  list(identity: NotificationIdentity, limit = 50): Promise<NotificationListResult> {
    return functionsClient.post<NotificationListResult>('notifications', { action: 'list', ...credentials(identity), limit }, identity.sessionToken);
  },
  async markRead(identity: NotificationIdentity, notificationId: string): Promise<void> {
    await functionsClient.post('notifications', { action: 'markRead', id: notificationId, ...credentials(identity) }, identity.sessionToken);
  },
};
