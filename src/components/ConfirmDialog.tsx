import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Download, Trash2 } from 'lucide-react';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';

export interface ConfirmDialogProps {
  isOpen: boolean;
  modalId: string;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isConfirming?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  modalId,
  title,
  description,
  confirmLabel = 'نعم، حذف',
  cancelLabel = 'تراجع',
  variant = 'danger',
  isConfirming = false,
  onConfirm,
  onCancel,
}) => {
  useModalBackHandler(isOpen, () => {
    if (!isConfirming) onCancel();
  }, modalId);
  useScrollLock(isOpen);

  const isDanger = variant === 'danger';
  const isPrimary = variant === 'primary';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${modalId}-title`}
          aria-describedby={`${modalId}-desc`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-black/45 backdrop-blur-sm"
            onClick={() => {
              if (!isConfirming) onCancel();
            }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="relative glass bg-white/95 dark:bg-slate-900/95 p-6 sm:p-7 rounded-[28px] card-shadow max-w-sm w-full text-center border border-slate-200/70 dark:border-slate-700/60"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 ${
                isDanger
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : isPrimary
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              {isDanger ? (
                <Trash2 size={26} />
              ) : isPrimary ? (
                <Download size={26} />
              ) : (
                <AlertTriangle size={26} />
              )}
            </div>

            <h3
              id={`${modalId}-title`}
              className="text-lg font-black text-slate-900 dark:text-slate-100 mb-2"
            >
              {title}
            </h3>
            <p
              id={`${modalId}-desc`}
              className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-6"
            >
              {description}
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                disabled={isConfirming}
                className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm active:scale-95 transition-all disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isConfirming}
                data-testid={`${modalId}-confirm`}
                className={`flex-1 py-3 rounded-2xl text-white font-bold text-sm shadow-lg active:scale-95 transition-all disabled:opacity-60 ${
                  isDanger
                    ? 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/20'
                    : isPrimary
                      ? 'bg-primary dark:bg-emerald-500 hover:opacity-95 shadow-emerald-500/20'
                      : 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                }`}
              >
                {isConfirming ? 'جارٍ التنفيذ...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
