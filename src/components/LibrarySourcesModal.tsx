import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Lightbulb,
  ScrollText,
  BookOpen,
  Sparkles,
  ShieldCheck,
  Scale,
  BookMarked,
  CheckCircle2,
} from 'lucide-react';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';

interface LibrarySourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SourceSectionItem {
  id: string;
  title: string;
  badge: string;
  sources: string;
  authenticity: string;
  icon: React.ReactNode;
  accentClasses: string;
}

const SOURCE_SECTIONS: SourceSectionItem[] = [
  {
    id: 'stories',
    title: 'قصص القرآن',
    badge: '61 قصة قرآنية',
    sources:
      'القرآن الكريم برسم مصحف المدينة (جميع الاقتباسات مطابقة نصاً ورسمًا)، مع الاستئناس بكتب التفسير والسيرة المعتمدة: تفسير ابن كثير، وتفسير الطبري، والبداية والنهاية، والسيرة النبوية لابن هشام.',
    authenticity:
      'تمت مراجعة القصص وتنقيتها من الإسرائيليات والمرويات غير الموثوقة، مع عزو ما لم يُذكر نصاً في القرآن إلى كتب التفسير أو السيرة.',
    icon: <ScrollText size={18} />,
    accentClasses: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  },
  {
    id: 'seerah',
    title: 'حياة سيدنا محمد ﷺ',
    badge: '5 أقسام • 45 موضوعاً',
    sources:
      'ما صح في الصحيحين (صحيح البخاري وصحيح مسلم)، وكتب السيرة النبوية المعتمدة كالسيرة النبوية لابن هشام والرحيق المختوم، مع ربط كل موضوع بآياته القرآنية الكريمة.',
    authenticity:
      'الأحاديث النبوية المضمنة من المصادر الصحيحة المعتمدة، مع التصريح بعزو المواقف السيرية المشهورة إلى كتب السيرة.',
    icon: <BookMarked size={18} />,
    accentClasses: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
  },
  {
    id: 'azkar',
    title: 'أفضل الأذكار والأذكار اليومية',
    badge: '11 قسماً • برنامج 31 يوماً',
    sources:
      'الصحيحان (البخاري ومسلم)، والسنن الأربعة (أبو داود والترمذي والنسائي وابن ماجه)، ومسند أحمد، ومختارات كتاب «حصن المسلم» للشيخ سعيد بن وهف القحطاني.',
    authenticity:
      'كل ذكر موثق برقم الحديث وتخريجه وحكم العلماء عليه (صحيح أو حسن بتخريج ابن حجر والألباني).',
    icon: <Sparkles size={18} />,
    accentClasses: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
  {
    id: 'ruqyah',
    title: 'الرقية الشرعية',
    badge: '10 نصوص شرعية',
    sources:
      '6 نصوص قرآنية (الفاتحة، آية الكرسي، أواخر البقرة، الإخلاص والمعوذتين برسم مصحف المدينة)، و4 أدعية نبوية ثابتة من صحيح البخاري وصحيح مسلم فقط.',
    authenticity:
      'خالصة من القرآن الكريم وصحيح السنة دون أي إضافات غير ثابتة أو مأثورات ضعيفة.',
    icon: <ShieldCheck size={18} />,
    accentClasses: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
  },
  {
    id: 'tafsir',
    title: 'التفاسير ومعاني الكلمات',
    badge: '58 آية • 6,236 تفسيراً • 3,654 مفردة',
    sources:
      '«التفسير الميسر» (إصدار مجمع الملك فهد لطباعة المصحف الشريف كاملاً لآيات القرآن)، و«السراج في بيان غريب القرآن» (د. محمد بن عبد العزيز الخضيري)، وخواطر «آية اليوم».',
    authenticity:
      'معتمدة على أصح التفاسير الميسرة الموثوقة ومطابقة تماماً لأرقام السور والآيات برسم المصحف.',
    icon: <BookOpen size={18} />,
    accentClasses: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20',
  },
  {
    id: 'rulings',
    title: 'الأحكام القرآنية',
    badge: '49 باباً تشريعياً وأخلاقياً',
    sources:
      'مستخلصة مباشرة من آيات الأحكام والآداب في القرآن الكريم مع ربط كل مسألة بمواضعها الدقيقة من السور والآيات.',
    authenticity:
      'صياغة فقهية ميسرة منضبطة بدلالة الآيات دون أحكام شاذة أو استشهادات غير مطابقة.',
    icon: <Scale size={18} />,
    accentClasses: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  },
  {
    id: 'hadith',
    title: 'الأحاديث النبوية الشريفة',
    badge: '475 حديثاً • 134 في حديث اليوم',
    sources:
      'صحيح البخاري وصحيح مسلم (المتفق عليه وما انفرد به أحد الشيخين وفق ترقيم الجمع بين الصحيحين / اللؤلؤ والمرجان)، مع شروح مستفادة من «فتح الباري» و«شرح النووي».',
    authenticity:
      'جميع الأحاديث من أعلى درجات الصحة (متفق عليه أو في أحد الصحيحين)، ومحققة المتون والأرقام.',
    icon: <CheckCircle2 size={18} />,
    accentClasses: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
];

export default function LibrarySourcesModal({ isOpen, onClose }: LibrarySourcesModalProps) {
  useModalBackHandler(isOpen, onClose, 'library_sources');
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-emerald-950/60 z-[100] backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-sources-title"
            data-testid="library-sources-modal"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 240 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 rounded-[2.25rem] z-[110] w-[93%] max-w-lg safe-modal overflow-hidden flex flex-col shadow-2xl border border-emerald-500/30"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 dark:border-emerald-500/20 flex items-center justify-between gap-2 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0">
                  <Lightbulb size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2
                    id="library-sources-title"
                    className="text-lg font-black text-black dark:text-slate-100 leading-tight truncate"
                  >
                    مصادر وموثوقية المحتوى
                  </h2>
                  <p className="text-xs text-emerald-700/75 dark:text-emerald-400/75 font-bold truncate">
                    توثيق مراجع المكتبة والقصص والسيرة
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                data-testid="library-sources-close-x"
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 active:bg-slate-200 dark:active:bg-slate-700 transition-colors shrink-0"
                title="إغلاق"
                aria-label="إغلاق"
              >
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-grow overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 space-y-3.5 custom-scrollbar">
              <div className="rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/10 border border-emerald-500/20 p-3.5">
                <p className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  يُراجع هذا المحتوى دورياً لضمان مطابقة الآيات القرآنية لرسم مصحف المدينة النبوية، واعتماد الأحاديث الصحيحة والحسنة، وتنقية القصص والسيرة من الأخبار الواهية.
                </p>
              </div>

              {SOURCE_SECTIONS.map((section) => (
                <section
                  key={section.id}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 p-3.5 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${section.accentClasses}`}
                    >
                      {section.icon}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-sm sm:text-base font-black text-black dark:text-white leading-snug">
                        {section.title}
                      </h3>
                      <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                        {section.badge}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed font-semibold">
                    <span className="font-black text-emerald-700 dark:text-emerald-400">المصادر: </span>
                    {section.sources}
                  </p>

                  <p className="text-xs text-slate-600 dark:text-slate-300/90 leading-relaxed font-medium">
                    <span className="font-black text-slate-800 dark:text-slate-200">التوثيق والصحة: </span>
                    {section.authenticity}
                  </p>
                </section>
              ))}
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-3 border-t border-slate-100 dark:border-emerald-500/20 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={onClose}
                data-testid="library-sources-close-btn"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-sm transition-all shadow-sm"
              >
                إغلاق
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
