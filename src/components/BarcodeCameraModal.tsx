import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, ScanBarcode, X } from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Language } from '../types/accounting';
import { t } from '../i18n/translations';

interface BarcodeCameraModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  onDetected: (barcode: string) => void;
}

export const BarcodeCameraModal: React.FC<BarcodeCameraModalProps> = ({
  open,
  onClose,
  lang,
  onDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceIndex, setSelectedDeviceIndex] = useState<number>(-1);
  const [activeCameraLabel, setActiveCameraLabel] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let zxingControls: { stop: () => void } | null = null;

    const handleFound = (code: string) => {
      if (!active || !code.trim()) return;
      active = false;
      try {
        if ('vibrate' in navigator) navigator.vibrate(80);
      } catch {
        // ignore vibrate errors
      }
      onDetected(code.trim());
      onClose();
    };

    const acquireCameraStream = async (): Promise<MediaStream> => {
      const md = navigator.mediaDevices;
      if (!md?.getUserMedia) {
        throw new Error('getUserMedia unavailable');
      }

      let available: MediaDeviceInfo[] = [];
      try {
        const all = await md.enumerateDevices();
        available = all.filter((d) => d.kind === 'videoinput');
        if (active && available.length > 0) {
          setVideoDevices(available);
        }
      } catch {
        // enumerateDevices may fail before permissions; continue with ideal constraints
      }

      const candidates: MediaStreamConstraints[] = [];
      if (selectedDeviceIndex >= 0 && available[selectedDeviceIndex]?.deviceId) {
        candidates.push({
          video: { deviceId: { ideal: available[selectedDeviceIndex].deviceId } },
          audio: false,
        });
      }

      // Never force exact: "environment"; always use { ideal: facingMode } first
      candidates.push({
        video: { facingMode: { ideal: facingMode } },
        audio: false,
      });

      // Fallback to any enumerated camera device
      for (const dev of available) {
        if (dev.deviceId) {
          candidates.push({
            video: { deviceId: { ideal: dev.deviceId } },
            audio: false,
          });
        }
      }

      // Ultimate generic fallback (works on Smart TVs, Electron webcams, Linux UVC)
      candidates.push({ video: true, audio: false });

      let lastErr: unknown = null;
      for (const constraints of candidates) {
        try {
          const s = await md.getUserMedia(constraints);
          return s;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('No camera stream available');
    };

    const startScanner = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setErrorMsg(
            lang === 'ar'
              ? 'الكاميرا غير مدعومة في هذا المتصفح — يمكنك كتابة الباركود يدوياً أدناه.'
              : 'Camera access unavailable — enter the barcode manually below.'
          );
          return;
        }

        stream = await acquireCameraStream();
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        // Refresh device labels after permission has been granted
        try {
          const updatedAll = await navigator.mediaDevices.enumerateDevices();
          const updatedVideo = updatedAll.filter((d) => d.kind === 'videoinput');
          if (active && updatedVideo.length > 0) {
            setVideoDevices(updatedVideo);
          }
        } catch {
          // ignore
        }

        const trackLabel = stream.getVideoTracks()[0]?.label || '';
        if (active) setActiveCameraLabel(trackLabel);

        const videoEl = videoRef.current;
        if (!videoEl) return;

        // Prevent iOS Safari / Android WebView / Smart TV gray play button
        videoEl.setAttribute('playsinline', 'true');
        videoEl.setAttribute('webkit-playsinline', 'true');
        videoEl.muted = true;
        videoEl.autoplay = true;
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => undefined);

        // Try native BarcodeDetector first if available (hardware accelerated)
        const NativeBarcodeDetector = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
            };
          }
        ).BarcodeDetector;

        if (NativeBarcodeDetector) {
          const detector = new NativeBarcodeDetector({
            formats: [
              'ean_13',
              'ean_8',
              'code_128',
              'code_39',
              'upc_a',
              'upc_e',
              'qr_code',
              'itf',
            ],
          });
          const tick = async () => {
            if (!active || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const hits = await detector.detect(videoRef.current);
                const val = hits[0]?.rawValue;
                if (val) {
                  handleFound(val);
                  return;
                }
              }
            } catch {
              // continue scanning
            }
            rafId = requestAnimationFrame(() => void tick());
          };
          rafId = requestAnimationFrame(() => void tick());
        } else {
          // Cross-platform ZXing fallback (Safari / iOS / Electron Desktop / Linux / Smart TV)
          const reader = new BrowserMultiFormatReader();
          zxingControls = await reader.decodeFromStream(stream, videoEl, (result) => {
            if (result && active) {
              handleFound(result.getText());
            }
          });
        }
      } catch {
        if (active) {
          setErrorMsg(
            lang === 'ar'
              ? 'تعذر فتح الكاميرا (تحقق من الصلاحيات أو جرّب زر تبديل الكاميرا) — يمكنك الإدخال يدوياً أو عبر قارئ USB.'
              : 'Unable to open camera (check permissions or try Switch Camera) — use manual input or USB scanner.'
          );
        }
      }
    };

    void startScanner();

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (zxingControls) {
        try {
          zxingControls.stop();
        } catch {
          // ignore
        }
      }
      if (stream) {
        stream.getTracks().forEach((tr) => tr.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [open, facingMode, selectedDeviceIndex, lang]);

  const handleSwitchCamera = () => {
    if (videoDevices.length > 1) {
      setSelectedDeviceIndex((prev) => (prev + 1) % videoDevices.length);
    } else {
      setSelectedDeviceIndex(-1);
      setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'));
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#C88A2E]/50 bg-white shadow-2xl dark:bg-[#1D1014]">
        <div className="flex items-center justify-between bg-[#5C1120] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="h-4 w-4 text-[#E5A93C] shrink-0" />
            <h3 className="truncate text-sm font-bold text-[#F7E3B5]">
              {t(lang, 'scanBarcodeCamera')}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-[#F7E3B5] hover:bg-white/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t(lang, 'switchCameraLabel')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border-2 border-[#C88A2E]/60 bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-28 w-4/5 rounded-xl border-2 border-[#E5A93C] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          </div>

          {activeCameraLabel && (
            <div className="truncate text-center text-[11px] text-neutral-500 dark:text-neutral-400">
              {activeCameraLabel}
              {videoDevices.length > 1 ? ` (${(selectedDeviceIndex >= 0 ? selectedDeviceIndex : 0) + 1}/${videoDevices.length})` : ''}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              {errorMsg}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              onDetected(manualCode.trim());
              setManualCode('');
              onClose();
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <ScanBarcode className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-neutral-400" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={
                  lang === 'ar' ? 'أو أدخل الباركود يدوياً...' : 'Or type barcode manually...'
                }
                className="font-tabular w-full rounded-xl border border-[#C88A2E]/35 bg-[#FCFAF7] py-2 ps-9 pe-3 text-xs dark:bg-[#140B0E]"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#5C1120] px-4 py-2 text-xs font-bold text-[#F7E3B5] hover:bg-[#7A1629] whitespace-nowrap shrink-0"
            >
              {t(lang, 'add')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
