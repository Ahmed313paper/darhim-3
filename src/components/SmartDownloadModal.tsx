import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  Laptop,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { Language } from '../types/dirham';
import { DIRHAM_APK_URL, useInstallDetector } from '../hooks/useInstallDetector';
import { useHistoryBackGuard } from '../hooks/useHistoryBackGuard';
import { DirhamIcon } from './BrandMarks';
import { buildCacheBustedReloadUrl, detectDevicePlatform } from '../utils/platformDetect';
import type { NotifyOptions } from './TodayTab';

interface SmartDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onNotify: (msg: string, options?: NotifyOptions) => void;
}

const WHATS_NEW_ITEMS = {
  ar: [
    'إضافة ميزة «المحروقات الجانبية» لتسجيل المصاريف الطارئة وفصلها عن مصروفك الاعتيادي، مع خيار الخصم من رصيد اليوم أو مخزوني.',
    'شريط ترحيل «فائض اليوم» بلمسة واحدة إلى مخزوني، وشريط تراجع فوري (4 ثوانٍ) للاختصارات السريعة.',
    'دعم الالتزامات المحجوزة للدورة، والربط الاختياري لتسوية الديون مع الرصيد، وورقة الإحصائيات السريعة.',
    'توحيد واجهة الإعدادات بقالب MIVRA المدمج وتثبيت الإصدار V1.7 مع خصوصية محلية 100%.',
  ],
  en: [
    'Added "Side Burns" to log unexpected expenses separately from daily spending, with deduction from Today balance or My Savings.',
    'One-tap "Today\'s Surplus" sweep to My Savings, plus an instant 4-second Undo bar for quick shortcuts.',
    'Reserved cycle bills tracking, optional balance sync for debt settlements, and a quick cycle analytics sheet.',
    'Unified Settings UI with the compact MIVRA design and V1.7 stability with 100% local privacy.',
  ],
} as const;

export const SmartDownloadModal: React.FC<SmartDownloadModalProps> = ({
  isOpen,
  onClose,
  language,
  onNotify,
}) => {
  const isAr = language === 'ar';

  useHistoryBackGuard(isOpen, onClose);

  const {
    version,
    apkUrl,
    isInstalledApp,
    canPromptPwaInstall,
    isIOS,
    isAndroid,
    install,
  } = useInstallDetector();

  const resolvedApkUrl = apkUrl || DIRHAM_APK_URL;

  const platform = useMemo(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0;
    return detectDevicePlatform(ua, { isAndroid, isIOS, maxTouchPoints });
  }, [isAndroid, isIOS]);

  const [primaryHint, setPrimaryHint] = useState<string | null>(null);
  const [pwaHint, setPwaHint] = useState<string | null>(null);
  const [checkingSw, setCheckingSw] = useState(false);
  const [swStatus, setSwStatus] = useState<{ kind: 'latest' | 'ready'; text: string } | null>(null);
  const [forceUpdating, setForceUpdating] = useState(false);
  const [otherOsOpen, setOtherOsOpen] = useState(false);
  const otherOsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setPrimaryHint(null);
      setPwaHint(null);
      setCheckingSw(false);
      setSwStatus(null);
      setForceUpdating(false);
      setOtherOsOpen(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (otherOsOpen && otherOsRef.current) {
      window.requestAnimationFrame(() => {
        otherOsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }, [otherOsOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copy = isAr
    ? {
        title: 'مركز التحميل والتثبيت الذكي',
        subtitle: 'تحديثات وتثبيت دِرهَم لنظام جهازك',
        closeLabel: 'إغلاق',
        currentDevice: 'جهازك الحالي:',
        primaryApkUpdate: 'تحميل التحديث لأندرويد (APK)',
        primaryApkInstall: 'تحميل التطبيق لأندرويد (APK)',
        apkMissingHint: 'رابط ملف APK غير متاح حالياً، استخدم التثبيت الفوري كتطبيق ويب (PWA) أدناه.',
        primaryPwaInstall: 'تثبيت التطبيق على جهازك',
        iosPrimaryHint: 'في سفاري: اضغط زر مشاركة ⬆ ← إضافة إلى الشاشة الرئيسية',
        desktopPrimaryHint: 'اضغط أيقونة التثبيت في شريط العنوان لتشغيله كتطبيق مستقل.',
        alreadyInstalledHint: 'التطبيق مثبّت بالفعل على جهازك ✓',
        pwaBtn: 'تثبيت فوري كتطبيق ويب (PWA)',
        pwaHintIos: 'افتح قائمة المشاركة ⬆ في سفاري واختر «إضافة إلى الشاشة الرئيسية».',
        pwaHintDesktop: 'اضغط أيقونة التثبيت في شريط عنوان المتصفح لإضافة دِرهَم كتطبيق مستقل.',
        pwaHintInstalled: 'دِرهَم مثبّت بالفعل كتطبيق ويب مستقل على جهازك.',
        pwaAcceptedToast: 'تم تثبيت دِرهَم كتطبيق ويب بنجاح ✓',
        checkUpdatesBtn: 'فحص التحديثات الآن',
        latestVersionStatus: `أنت تستخدم أحدث إصدار ${version}`,
        updateReadyStatus: 'تحديث جاهز للتطبيق',
        forceUpdateBtn: 'فحص وتحديث التطبيق الآن',
        forceUpdateToast: 'جاري مسح الذاكرة المؤقتة وتحديث التطبيق...',
        whatsNewHeading: 'ما الجديد في هذا الإصدار',
        otherOsHeading: 'التحميل لنظام آخر',
        otherAndroidLabel: 'أندرويد / هواوي (APK)',
        otherAndroidCta: 'تحميل ملف APK المباشر',
        otherIosLabel: 'آيفون وآيباد (iOS / iPadOS)',
        otherIosText: 'مشاركة ⬆ ← إضافة إلى الشاشة الرئيسية',
        otherDesktopLabel: 'الكمبيوتر (Windows / macOS / Linux)',
        otherDesktopText: 'أيقونة التثبيت في شريط العنوان لتشغيله كتطبيق مستقل',
      }
    : {
        title: 'Smart Download & Install Center',
        subtitle: 'Dirham updates & installation for your device',
        closeLabel: 'Close',
        currentDevice: 'Current Device:',
        primaryApkUpdate: 'Download Update for Android (APK)',
        primaryApkInstall: 'Download App for Android (APK)',
        apkMissingHint: 'APK download link is currently unavailable. Use Instant Web App (PWA) install below.',
        primaryPwaInstall: 'Install App on Your Device',
        iosPrimaryHint: 'In Safari: tap Share ⬆ → Add to Home Screen',
        desktopPrimaryHint: 'Click the install icon in your browser address bar to install as a standalone app.',
        alreadyInstalledHint: 'App is already installed on your device ✓',
        pwaBtn: 'Instant Web App Install (PWA)',
        pwaHintIos: 'Open the Share ⬆ menu in Safari and select "Add to Home Screen".',
        pwaHintDesktop: 'Click the install icon in your browser address bar to add Dirham.',
        pwaHintInstalled: 'Dirham is already installed as a standalone web app.',
        pwaAcceptedToast: 'Dirham installed as a web app ✓',
        checkUpdatesBtn: 'Check for Updates Now',
        latestVersionStatus: `You are using the latest version ${version}`,
        updateReadyStatus: 'Update ready to apply',
        forceUpdateBtn: 'Check & Force Update Now',
        forceUpdateToast: 'Clearing cache & updating the app...',
        whatsNewHeading: `What's New in ${version}`,
        otherOsHeading: 'Download for another OS',
        otherAndroidLabel: 'Android / HarmonyOS (APK)',
        otherAndroidCta: 'Direct APK Download',
        otherIosLabel: 'iPhone & iPad (iOS / iPadOS)',
        otherIosText: 'Share ⬆ → Add to Home Screen',
        otherDesktopLabel: 'Desktop (Windows / macOS / Linux)',
        otherDesktopText: 'Click the install icon in the address bar to run standalone',
      };

  const handlePrimaryPwaAction = async () => {
    setPrimaryHint(null);
    if (canPromptPwaInstall) {
      const accepted = await install();
      if (accepted) {
        onNotify(copy.pwaAcceptedToast);
      }
      return;
    }
    if (isInstalledApp) {
      setPrimaryHint(copy.alreadyInstalledHint);
      return;
    }
    if (platform.id === 'ios') {
      setPrimaryHint(copy.iosPrimaryHint);
      return;
    }
    setPrimaryHint(copy.desktopPrimaryHint);
  };

  const handleInstantPwaAction = async () => {
    setPwaHint(null);
    if (canPromptPwaInstall) {
      const accepted = await install();
      if (accepted) {
        onNotify(copy.pwaAcceptedToast);
      }
      return;
    }
    if (isInstalledApp) {
      setPwaHint(copy.pwaHintInstalled);
      return;
    }
    if (platform.id === 'ios') {
      setPwaHint(copy.pwaHintIos);
      return;
    }
    setPwaHint(copy.pwaHintDesktop);
  };

  const handleCheckSwUpdate = async () => {
    if (checkingSw) return;
    setCheckingSw(true);
    setSwStatus(null);
    let updateReady = false;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting || reg.installing) {
            updateReady = true;
          }
        }
      }
    } catch {
      // Ignore SW check errors on restricted origins
    } finally {
      window.setTimeout(() => {
        setCheckingSw(false);
        setSwStatus({
          kind: updateReady ? 'ready' : 'latest',
          text: updateReady ? copy.updateReadyStatus : copy.latestVersionStatus,
        });
      }, 350);
    }
  };

  const handleForceUpdateNow = async () => {
    if (forceUpdating) return;
    setForceUpdating(true);
    onNotify(copy.forceUpdateToast);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // Preserve IndexedDB and proceed with cache-busted reload
    }
    const nextUrl = buildCacheBustedReloadUrl(window.location.href, Date.now());
    window.location.replace(nextUrl);
  };

  const isDesktopOs =
    platform.id === 'windows' || platform.id === 'macos' || platform.id === 'linux';
  const activeOsHeading = isAr ? platform.headingAr : platform.headingEn;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs sm:p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#0E0E10] text-white border border-[rgba(212,140,70,0.16)] shadow-2xl"
      >
        {/* 1. Pinned Top Header Row */}
        <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3 flex items-center justify-between gap-3 shrink-0 bg-[#0E0E10]">
          <div className="flex items-center gap-3 min-w-0">
            <DirhamIcon size={44} className="rounded-xl shrink-0" />
            <div className="min-w-0">
              <h2 className="mivra-display text-[15.5px] sm:text-[17px] font-bold text-white leading-snug">
                {copy.title}
              </h2>
              <p className="text-[12px] text-[#9CA3AF] leading-snug mt-0.5">
                {copy.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeLabel}
            className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/85 hover:text-white transition-colors shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div
          className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-5 pb-5 space-y-3.5"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          {/* 2. Detected Device Status Pill Banner */}
          <div className="rounded-2xl bg-[#52270A]/30 border border-[#C67C3E]/35 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {isDesktopOs ? (
                <Laptop size={18} className="text-[#D48C46] shrink-0" />
              ) : (
                <Smartphone size={18} className="text-[#D48C46] shrink-0" />
              )}
              <div className="flex items-center gap-1.5 text-[13px] min-w-0 truncate">
                <span className="text-white/85 font-medium">{copy.currentDevice}</span>
                <span className="text-[#D48C46] font-bold" dir="ltr">
                  {platform.badgeName}
                </span>
              </div>
            </div>

            <span className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-xs font-mono text-white/90 shrink-0 tabular-nums">
              {version}
            </span>
          </div>

          {/* 3. Active Platform Actions Card */}
          <section className="rounded-2xl bg-[#141417] border border-white/10 p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-white px-0.5">
              {activeOsHeading}
            </h3>

            {/* Button 1: Primary Filled Action */}
            {platform.supportsApk ? (
              resolvedApkUrl ? (
                <a
                  href={resolvedApkUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-gradient-to-l from-[#7C3F18] to-[#52270A] hover:from-[#8C481C] hover:to-[#63300D] border border-[#D48C46]/50 text-white font-bold text-sm rounded-xl py-3.5 px-4 flex items-center justify-between gap-2 transition-all active:scale-[0.99]"
                >
                  <Download size={18} className="shrink-0" />
                  <span className="text-center truncate">
                    {isInstalledApp ? copy.primaryApkUpdate : copy.primaryApkInstall}
                  </span>
                  <ExternalLink size={16} className="shrink-0 opacity-85" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setPrimaryHint(copy.apkMissingHint)}
                  className="w-full bg-gradient-to-l from-[#7C3F18] to-[#52270A] hover:from-[#8C481C] hover:to-[#63300D] border border-[#D48C46]/50 text-white font-bold text-sm rounded-xl py-3.5 px-4 flex items-center justify-between gap-2 transition-all"
                >
                  <Download size={18} className="shrink-0" />
                  <span className="text-center truncate">{copy.primaryApkInstall}</span>
                  <ExternalLink size={16} className="shrink-0 opacity-85" />
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => void handlePrimaryPwaAction()}
                className="w-full bg-gradient-to-l from-[#7C3F18] to-[#52270A] hover:from-[#8C481C] hover:to-[#63300D] border border-[#D48C46]/50 text-white font-bold text-sm rounded-xl py-3.5 px-4 flex items-center justify-between gap-2 transition-all active:scale-[0.99]"
              >
                <Download size={18} className="shrink-0" />
                <span className="text-center truncate">{copy.primaryPwaInstall}</span>
                <Smartphone size={16} className="shrink-0 opacity-85" />
              </button>
            )}

            {primaryHint && (
              <p className="text-xs text-[#E5A35D] bg-[#52270A]/25 border border-[#C67C3E]/30 rounded-xl px-3 py-2 leading-relaxed">
                {primaryHint}
              </p>
            )}

            {/* Button 2: Instant Web App (PWA) */}
            <button
              type="button"
              onClick={() => void handleInstantPwaAction()}
              className="w-full bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 text-white font-semibold text-sm rounded-xl py-3 px-4 flex items-center justify-center gap-2 transition-colors"
            >
              <Sparkles size={16} className="text-[#D48C46] shrink-0" />
              <span>{copy.pwaBtn}</span>
            </button>

            {pwaHint && (
              <p className="text-xs text-[#D1D5DB] bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 leading-relaxed">
                {pwaHint}
              </p>
            )}

            {/* Button 3: Check Updates Now */}
            <button
              type="button"
              onClick={() => void handleCheckSwUpdate()}
              disabled={checkingSw}
              className="w-full bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 text-white/90 font-semibold text-sm rounded-xl py-3 px-4 flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <RefreshCw
                size={16}
                className={`text-[#D48C46] shrink-0 ${checkingSw ? 'animate-spin' : ''}`}
              />
              <span>{copy.checkUpdatesBtn}</span>
            </button>

            {swStatus && (
              <div
                className={`text-xs rounded-xl px-3 py-2 flex items-center gap-2 border ${
                  swStatus.kind === 'ready'
                    ? 'bg-[#52270A]/30 border-[#C67C3E]/45 text-[#E5A35D]'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                }`}
              >
                <CheckCircle2 size={14} className="shrink-0" />
                <span>{swStatus.text}</span>
              </div>
            )}

            {/* Button 4: Force Update Now (Clear SW & Cache without touching IndexedDB) */}
            <button
              type="button"
              onClick={() => void handleForceUpdateNow()}
              disabled={forceUpdating}
              className="w-full bg-[#52270A]/25 hover:bg-[#52270A]/40 border border-[#C67C3E]/40 text-[#E5A35D] font-semibold text-sm rounded-xl py-3 px-4 flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <RefreshCw
                size={16}
                className={`shrink-0 ${forceUpdating ? 'animate-spin' : ''}`}
              />
              <span>{copy.forceUpdateBtn}</span>
            </button>
          </section>

          {/* 4. What's New in V1.7 Card */}
          <section className="rounded-2xl bg-[#141417] border border-white/10 p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-white">
              {copy.whatsNewHeading}
            </h3>
            <ul className="space-y-2">
              {WHATS_NEW_ITEMS[language].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs text-[#D1D5DB] leading-relaxed"
                >
                  <span
                    aria-hidden="true"
                    className="text-[#D48C46] font-bold leading-relaxed shrink-0"
                  >
                    •
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 5. Collapsible Accordion: Download for Another OS */}
          <section
            ref={otherOsRef}
            className="rounded-2xl bg-[#141417] border border-white/10 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setOtherOsOpen((prev) => !prev)}
              aria-expanded={otherOsOpen}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-sm font-semibold text-white hover:bg-white/[0.03] transition-colors"
            >
              <span>{copy.otherOsHeading}</span>
              <ChevronDown
                size={18}
                className={`text-white/60 transition-transform duration-200 shrink-0 ${
                  otherOsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {otherOsOpen && (
              <div className="px-4 pb-4 pt-3 border-t border-white/10 space-y-3">
                {/* Android / HarmonyOS APK */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
                  <div className="text-xs font-bold text-white">{copy.otherAndroidLabel}</div>
                  {resolvedApkUrl ? (
                    <a
                      href={resolvedApkUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#52270A]/60 hover:bg-[#6A3410] border border-[#C67C3E]/45 text-white text-xs font-bold flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Download size={14} className="text-[#D48C46]" />
                        <span>{copy.otherAndroidCta}</span>
                      </span>
                      <ExternalLink size={13} className="opacity-80" />
                    </a>
                  ) : (
                    <p className="text-xs text-[#9CA3AF]">{copy.apkMissingHint}</p>
                  )}
                </div>

                {/* iOS / iPadOS */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1">
                  <div className="text-xs font-bold text-white">{copy.otherIosLabel}</div>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">{copy.otherIosText}</p>
                </div>

                {/* Desktop */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1">
                  <div className="text-xs font-bold text-white">{copy.otherDesktopLabel}</div>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">{copy.otherDesktopText}</p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
