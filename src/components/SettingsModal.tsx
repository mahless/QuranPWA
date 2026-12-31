import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings, Sun, Moon, Type, Monitor, Download, Upload, HardDrive, CheckCircle2, AlertCircle, Smartphone, RefreshCw } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAudioStore } from '../store/useAudioStore';
import { useUpdateStore } from '../store/useUpdateStore';
import { formatBytesArabic } from '../utils/quranAudioUtils';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BackupMeta,
  exportBackupToSingleFile,
  getStoredBackupMeta,
  importBackupFromFile,
} from '../utils/backupUtils';
import { getAppVersion } from '../utils/pwaUpdate';
import { isWakeLockSupported, NavigatorWithWakeLock } from '../utils/wakeLockUtils';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { 
    theme, setTheme, 
    uiFontSize, setUiFontSize,
    keepScreenAwake, setKeepScreenAwake,
  } = useStore();
  const updateStatus = useUpdateStore((state) => state.status);
  const availableVersion = useUpdateStore((state) => state.availableVersion);
  const triggerApplyUpdate = useUpdateStore((state) => state.triggerApplyUpdate);
  const appVersion = React.useMemo(() => getAppVersion(), []);

  const wakeLockSupported = React.useMemo(
    () =>
      typeof window !== 'undefined' &&
      isWakeLockSupported(window.navigator as NavigatorWithWakeLock),
    []
  );

  const [backupMeta, setBackupMeta] = React.useState<BackupMeta | null>(() => getStoredBackupMeta());
  const [isExporting, setIsExporting] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [backupStatus, setBackupStatus] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setBackupMeta(getStoredBackupMeta());
      setBackupStatus(null);
    }
  }, [isOpen]);

  const handleExportBackup = async (forcePickNew = false) => {
    if (isExporting || isImporting) return;
    setIsExporting(true);
    setBackupStatus(null);
    try {
      const result = await exportBackupToSingleFile({ forcePickNew });
      setBackupMeta(getStoredBackupMeta());
      if (result.status === 'overwritten') {
        setBackupStatus({
          type: 'success',
          message: `تم تحديث النسخة الاحتياطية في الملف «${result.fileName}» بنجاح.`,
        });
      } else if (result.status === 'created') {
        setBackupStatus({
          type: 'success',
          message: `تم حفظ النسخة الاحتياطية في «${result.fileName}»، وسيتم التحديث فوق نفس الملف في المرات القادمة.`,
        });
      } else if (result.status === 'downloaded') {
        setBackupStatus({
          type: 'success',
          message: `تم تصدير النسخة الاحتياطية (${result.fileName}).`,
        });
      }
    } catch (error) {
      setBackupStatus({
        type: 'error',
        message: (error as Error)?.message || 'تعذر تصدير النسخة الاحتياطية.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportBackup = async () => {
    if (isExporting || isImporting) return;
    setIsImporting(true);
    setBackupStatus(null);
    try {
      const result = await importBackupFromFile();
      setBackupMeta(getStoredBackupMeta());
      if (result.status === 'imported') {
        setBackupStatus({
          type: 'success',
          message: result.linkedForOverwrite
            ? `تم استيراد النسخة من «${result.fileName}» وربطها للتحديث فوق نفس الملف مستقبلاً.`
            : 'تم استيراد النسخة الاحتياطية واستعادة تقدم الورد والمفضلة والإعدادات بنجاح.',
        });
      }
    } catch (error) {
      setBackupStatus({
        type: 'error',
        message: (error as Error)?.message || 'تعذر استيراد ملف النسخة الاحتياطية.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  useModalBackHandler(isOpen, onClose, 'settings');
  useScrollLock(isOpen);

  const fontSizes = [
    { label: 'صغير', value: 16 },
    { label: 'متوسط', value: 18 },
    { label: 'كبير', value: 20 }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 z-[60]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 rounded-[2.5rem] z-[70] w-[92%] max-w-md safe-modal overflow-hidden flex flex-col header-green-shadow border !border-primary/50 dark:!border-emerald-500/50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-3 border-b border-slate-100 dark:border-emerald-500/20 flex items-center justify-between bg-white dark:bg-slate-900">
              <div className="flex items-center gap-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300">
                  <Settings size={20} />
                </div>
                <h2 className="text-lg font-black text-black dark:text-slate-100">الإعدادات</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق الإعدادات"
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 active:bg-slate-200 dark:active:bg-slate-700 transition-colors"
                title="إغلاق"
              >
                <X size={20} />
              </button>
            </div>

            <div className="px-5 sm:px-6 py-4 pb-8 space-y-4 overflow-y-auto overflow-x-hidden max-h-[75vh] custom-scrollbar">
              <PWAInstallButton variant="card" />

              {/* Theme Settings */}
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="shrink-0 min-w-[78px] sm:min-w-[88px] flex items-center gap-1.5 sm:gap-2 text-slate-600 dark:text-slate-300 font-bold">
                  <Monitor size={18} className="shrink-0" />
                  <h3 className="text-sm whitespace-nowrap">المظهر</h3>
                </div>
                <div className="flex-1 min-w-0 flex p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl relative">
                  {([
                    { id: 'light', label: 'نهاري', icon: <Sun size={14} /> },
                    { id: 'auto', label: 'تلقائي', icon: <Monitor size={14} /> },
                    { id: 'dark', label: 'ليلي', icon: <Moon size={14} /> }
                  ] as const).map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setTheme(item.id)}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[10px] sm:text-xs font-black transition-all relative z-10 ${
                        theme === item.id 
                          ? 'text-primary dark:text-emerald-400' 
                          : 'text-slate-400 dark:text-slate-500 hover:text-slate-600'
                      }`}
                    >
                      {theme === item.id && (
                        <motion.div
                          layoutId="activeTheme"
                          className="absolute inset-0 bg-white dark:bg-slate-700 rounded-xl shadow-sm -z-10"
                          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                        />
                      )}
                      <span className={theme === item.id ? 'opacity-100 scale-110 transition-transform' : 'opacity-70'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <hr className="border-slate-100 dark:border-emerald-500/10 my-1" />

              {/* Font Size Settings */}
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="shrink-0 min-w-[78px] sm:min-w-[88px] flex items-center gap-1.5 sm:gap-2 text-slate-600 dark:text-slate-300 font-bold">
                  <Type size={18} className="shrink-0" />
                  <h3 className="text-sm whitespace-nowrap">حجم الخط</h3>
                </div>
                <div className="flex-1 min-w-0 flex p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl relative">
                  {fontSizes.map((size) => (
                    <button
                      key={size.value}
                      onClick={() => setUiFontSize(size.value)}
                      className={`flex-1 flex items-center justify-center py-2.5 rounded-xl text-[10px] sm:text-xs font-black transition-all relative z-10 ${
                        uiFontSize === size.value 
                          ? 'text-primary dark:text-emerald-400' 
                          : 'text-slate-400 dark:text-slate-500 hover:text-slate-600'
                      }`}
                    >
                      {uiFontSize === size.value && (
                        <motion.div
                          layoutId="activeFont"
                          className="absolute inset-0 bg-white dark:bg-slate-700 rounded-xl shadow-sm -z-10"
                          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                        />
                      )}
                      <span className="truncate">{size.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-center text-slate-400 dark:text-slate-500 py-2">
                * ملاحظة: تغيير حجم الخط لا يؤثر على الآيات القرآنية
              </p>

              <hr className="border-slate-100 dark:border-emerald-500/10 my-1" />

              {/* Keep Screen Awake Settings */}
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="shrink-0 min-w-[78px] sm:min-w-[88px] flex items-center gap-1.5 sm:gap-2 text-slate-600 dark:text-slate-300 font-bold">
                    <Smartphone size={18} className="shrink-0" />
                    <h3 className="text-sm whitespace-nowrap">إضاءة الشاشة</h3>
                  </div>
                  <div className="flex-1 min-w-0 flex p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl relative">
                    {[
                      { id: 'on', value: true, label: 'مفعّل' },
                      { id: 'off', value: false, label: 'إيقاف' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={keepScreenAwake === opt.value}
                        onClick={() => setKeepScreenAwake(opt.value)}
                        className={`flex-1 flex items-center justify-center py-2.5 rounded-xl text-[10px] sm:text-xs font-black transition-all relative z-10 ${
                          keepScreenAwake === opt.value
                            ? 'text-primary dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500 hover:text-slate-600'
                        }`}
                      >
                        {keepScreenAwake === opt.value && (
                          <motion.div
                            layoutId="activeWakeLock"
                            className="absolute inset-0 bg-white dark:bg-slate-700 rounded-xl shadow-sm -z-10"
                            transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
                          />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-center text-slate-400 dark:text-slate-500 leading-relaxed">
                  {wakeLockSupported
                    ? '* تظل الشاشة مضاءة تلقائياً أثناء قراءة القرآن والأذكار والقصص والأحاديث'
                    : '* المتصفح الحالي لا يدعم إبقاء الشاشة مضاءة تلقائياً'}
                </p>
              </div>

              <hr className="border-slate-100 dark:border-emerald-500/10 my-1" />

              {/* Offline Audio Downloads Manager Entry */}
              <OfflineDownloadsRow onOpenManager={() => {
                onClose();
                useAudioStore.getState().setDownloadManagerOpen(true);
              }} />

              <hr className="border-slate-100 dark:border-emerald-500/10 my-1" />

              {/* Local Single-File Backup & Restore */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-bold">
                    <HardDrive size={18} />
                    <h3 className="text-sm whitespace-nowrap">النسخة الاحتياطية المحلية</h3>
                  </div>
                  {backupMeta?.hasLinkedHandle && (
                    <button
                      type="button"
                      onClick={() => void handleExportBackup(true)}
                      disabled={isExporting || isImporting}
                      className="text-[11px] font-bold text-primary dark:text-emerald-400 active:opacity-70 transition-opacity disabled:opacity-40"
                    >
                      تغيير الملف
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleExportBackup(false)}
                    disabled={isExporting || isImporting}
                    className="flex items-center justify-center gap-2 py-3 px-3 rounded-2xl bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-400 border border-primary/20 dark:border-emerald-500/25 font-black text-xs active:scale-95 transition-all disabled:opacity-50"
                  >
                    <Download size={16} />
                    <span>
                      {isExporting
                        ? 'جاري الحفظ...'
                        : backupMeta?.hasLinkedHandle
                          ? 'تحديث النسخة'
                          : 'تصدير نسخة'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleImportBackup()}
                    disabled={isExporting || isImporting}
                    className="flex items-center justify-center gap-2 py-3 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700 font-black text-xs active:scale-95 transition-all disabled:opacity-50"
                  >
                    <Upload size={16} />
                    <span>{isImporting ? 'جاري الاستيراد...' : 'استيراد نسخة'}</span>
                  </button>
                </div>

                <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 leading-relaxed">
                  * يتم تحديث نفس الملف تلقائياً على المتصفحات الداعمة لذلك، وإلا يُحفظ كملف تنزيل.
                </p>

                {backupMeta && (
                  <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 font-medium leading-relaxed">
                    {backupMeta.hasLinkedHandle ? 'الملف المرتبط: ' : 'آخر ملف: '}
                    <span className="font-bold text-slate-600 dark:text-slate-300" dir="ltr">
                      {backupMeta.fileName}
                    </span>
                    {' • '}
                    {new Date(backupMeta.lastBackupAt).toLocaleDateString('ar-EG', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                )}

                {backupStatus && (
                  <div
                    role="status"
                    className={`flex items-start gap-2 p-3 rounded-2xl text-xs font-bold leading-relaxed border ${
                      backupStatus.type === 'success'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                    }`}
                  >
                    {backupStatus.type === 'success' ? (
                      <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    )}
                    <span>{backupStatus.message}</span>
                  </div>
                )}
              </div>

              <hr className="border-slate-100 dark:border-emerald-500/10 my-1" />

              {/* App Version & Update Status */}
              <div className="flex items-center justify-between gap-2 pt-0.5 px-1">
                <span
                  data-testid="app-version-label"
                  className="text-xs font-bold text-slate-400 dark:text-slate-500"
                >
                  الإصدار <span dir="ltr">v{appVersion}</span>
                </span>

                {updateStatus === 'available' || updateStatus === 'updating' || updateStatus === 'downloading' ? (
                  <button
                    type="button"
                    onClick={triggerApplyUpdate}
                    disabled={updateStatus === 'updating' || updateStatus === 'downloading'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-black active:scale-95 transition-all disabled:opacity-70"
                  >
                    <RefreshCw
                      size={13}
                      className={updateStatus === 'updating' || updateStatus === 'downloading' ? 'animate-spin' : ''}
                    />
                    <span>
                      {updateStatus === 'downloading'
                        ? 'جارٍ تحميل التحديث...'
                        : updateStatus === 'updating'
                          ? 'جارٍ التحديث...'
                          : availableVersion
                            ? `حدّث الآن (${availableVersion})`
                            : 'حدّث الآن'}
                    </span>
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-emerald-600/80 dark:text-emerald-400/80">
                    محفوظ على جهازك
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function OfflineDownloadsRow({ onOpenManager }: { onOpenManager: () => void }) {
  const downloadedMap = useAudioStore((state) => state.downloadedMap);
  const bulkStatus = useAudioStore((state) => state.bulkDownload.status);
  const items = Object.values(downloadedMap);
  const totalBytes = items.reduce((acc, item) => acc + (item.bytes || 0), 0);

  return (
    <button
      type="button"
      onClick={onOpenManager}
      className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-right active:scale-[0.98] transition-all"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <Download size={18} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-black text-slate-800 dark:text-slate-100 truncate">
            التلاوات المحمّلة (بدون نت)
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {bulkStatus === 'running'
              ? 'جارٍ تنزيل السور...'
              : items.length > 0
                ? `${items.length} سورة • ${formatBytesArabic(totalBytes)}`
                : 'تحميل السور أو جزء عمّ أو المصحف كاملًا'}
          </p>
        </div>
      </div>
      <span className="text-xs font-black text-primary dark:text-emerald-400 shrink-0">
        إدارة
      </span>
    </button>
  );
}
