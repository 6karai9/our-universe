import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import {
  requestShieldDismiss,
  type ShieldEventDetail,
  type ShieldReason,
} from '../../utils/securityShield';

export function PrivacyShield() {
  const [reason, setReason] = useState<ShieldReason>('blur');

  useEffect(() => {
    const onShieldEvent = (e: Event) => {
      const detail = (e as CustomEvent<ShieldEventDetail>).detail;
      if (detail) {
        setReason(detail.reason);
      }
    };
    window.addEventListener('universe:shield', onShieldEvent);
    return () => window.removeEventListener('universe:shield', onShieldEvent);
  }, []);

  return (
    <div
      className="privacy-shield"
      onClick={requestShieldDismiss}
      role="presentation"
      aria-hidden="true"
    >
      <div className="privacy-shield__card">
        <ShieldAlert size={28} strokeWidth={1.6} className="privacy-shield__icon" />
        <p className="privacy-shield__title">Защита приватности</p>
        <p className="privacy-shield__desc">
          {reason === 'shortcut'
            ? 'Скриншоты и сохранение отключены для защиты личных фотографий'
            : 'Просмотр приостановлен для защиты фотографий — нажмите или вернитесь в окно'}
        </p>
      </div>
    </div>
  );
}
