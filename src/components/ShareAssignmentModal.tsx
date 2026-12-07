import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { DuelQuestionRule } from '../engine/dualRules';
import type { MathConfig } from '../engine/mathGenerator';
import type { GameMode } from '../game/FishPondEngine';
import { buildAssignmentShareUrl, describeMathConfig } from '../utils/sharePreset';

interface ShareAssignmentModalProps {
  mode: GameMode;
  duelRule: DuelQuestionRule;
  mathConfig: MathConfig;
  onClose: () => void;
}

export const ShareAssignmentModal: React.FC<ShareAssignmentModalProps> = ({
  mode,
  duelRule,
  mathConfig,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.href : 'https://cagoooo.github.io/math-fish/';
    return buildAssignmentShareUrl(base, { mode, duelRule, mathConfig });
  }, [mode, duelRule, mathConfig]);

  const summaryText = useMemo(
    () => describeMathConfig({ mode, duelRule, mathConfig }),
    [mode, duelRule, mathConfig],
  );

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for non-HTTPS local preview
      const area = document.createElement('textarea');
      area.value = shareUrl;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(area);
      }
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="老師一鍵派題 QR Code">
      <div className="modal-card modal-card--compact share-modal">
        <button type="button" className="modal-close-btn" onClick={onClose} aria-label="關閉">
          <X size={20} />
        </button>

        <div className="share-head">
          <span className="badge badge--gold">
            <QrCode size={14} /> 老師一鍵派題任務
          </span>
          <h2>派題連結與離線 QR Code</h2>
          <p className="modal-sub">
            投影到教室大屏或貼到 Google Classroom，全班掃描就會自動套用以下練習設定！
          </p>
        </div>

        <div className="share-summary-box">
          <strong>目前題庫規則：</strong>
          <span>{summaryText}</span>
        </div>

        <div className="qr-card">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="石門數學撈魚派題 QR Code" width={220} height={220} />
          ) : (
            <div className="qr-loading">產生 QR Code 中...</div>
          )}
          <small>📱 平板相機 / 電腦瀏覽器掃描即可直接進入相同題庫</small>
        </div>

        <div className="share-url-row">
          <input
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="老師派題網址"
            className="share-url-input"
          />
          <button type="button" className="submit-btn share-copy-btn" onClick={handleCopy}>
            {copied ? (
              <>
                <Check size={16} /> 已複製
              </>
            ) : (
              <>
                <Copy size={16} /> 複製連結
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
