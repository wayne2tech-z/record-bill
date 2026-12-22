import { IonIcon, IonText } from '@ionic/react';

interface EmptyStateProps {
  icon: string;
  title: string;
  message: string;
}

/** Web counterpart of SwiftUI's ContentUnavailableView. */
export function EmptyState({ icon, title, message }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      <IonIcon icon={icon} aria-hidden="true" className="empty-state__icon" />
      <h2 className="empty-state__title">{title}</h2>
      <IonText color="medium">
        <p className="empty-state__message">{message}</p>
      </IonText>
    </div>
  );
}
