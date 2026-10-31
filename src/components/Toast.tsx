import React from 'react';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

interface ToastContainerProps {
  toasts: ToastMessage[];
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          {t.type === 'success' && <CheckCircle2 size={16} color="#10b981" />}
          {t.type === 'info' && <Info size={16} color="#2563eb" />}
          {t.type === 'warning' && <AlertTriangle size={16} color="#f59e0b" />}
          {t.type === 'error' && <AlertTriangle size={16} color="#ef4444" />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
};
