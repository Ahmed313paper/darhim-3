import React, { useState } from 'react';
import { CheckCircle2, Download, RefreshCw, Smartphone } from 'lucide-react';
import { Language } from '../types/dirham';
import { COPY } from '../utils/i18n';
import { useInstallDetector } from '../hooks/useInstallDetector';
import { DirhamIcon } from './BrandMarks';
import { CustomModal } from './CustomModal';
import type { NotifyOptions } from './TodayTab';

interface SmartDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onNotify: (msg: string, options?: NotifyOptions) => void;
}

export const SmartDownloadModal: React.FC<SmartDownloadModalProps> = ({
  isOpen,
  onClose,
  language,
  onNotify,
}) => {
  const t = COPY[language];
  const st = t.settings;
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const {
    version,
    apkUrl,
    isInstalledApp,
    canPromptPwaInstall,
    isIOS,
    install,
    checkForAppUpdate,
  } = useInstallDetector();

  const handleCheckUpdateNow = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    onNotify(st.updateCheckingToast);
    await checkForAppUpdate();
    window.setTimeout(() => {
      setCheckingUpdate(false);
      onNotify(st.updateDoneToast);
    }, 650);
  };

  return (
    <CustomModal
      isOpen={isOpen}
      onClose={onClose}
      title={st.smartDownloadTitle}
      subtitle={st.downloadCenterSubtitle}
      maxWidthClass="sm:max-w-md"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
        >
          {t.today.close}
        </button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <DirhamIcon size={40} className="rounded-xl" />
            <div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {st.footerAppTitle}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {t.versionBadge}
              </div>
            </div>
          </div>
          <span className="mivra-mono text-xs font-bold px-2.5 py-1 rounded-xl bg-[#52270A] text-[#D48C46]">
            {version}
          </span>
        </div>

        {apkUrl && (
          <a
            href={apkUrl}
            download
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#D48C46] hover:bg-[#C67C3E] text-[#140C07] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Download size={17} />
            <span>{st.downloadApkCta}</span>
          </a>
        )}

        {isInstalledApp ? (
          <div className="min-h-[44px] px-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-500 text-xs font-bold flex items-center justify-center gap-2">
            <CheckCircle2 size={16} />
            <span>{st.alreadyInstalledBadge}</span>
          </div>
        ) : canPromptPwaInstall ? (
          <button
            type="button"
            onClick={() => void install()}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold flex items-center justify-center gap-2 border border-[#C87D3B]/35 transition-colors"
          >
            <Smartphone size={17} />
            <span>{st.installApp}</span>
          </button>
        ) : isIOS ? (
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
            {st.iosInstallHint}
          </p>
        ) : !apkUrl ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
            {st.downloadApkUnavailable}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void handleCheckUpdateNow()}
          disabled={checkingUpdate}
          className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] text-xs sm:text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
        >
          <RefreshCw size={15} className={checkingUpdate ? 'animate-spin' : ''} />
          <span>{st.rowCheckUpdateTitle}</span>
        </button>
      </div>
    </CustomModal>
  );
};
