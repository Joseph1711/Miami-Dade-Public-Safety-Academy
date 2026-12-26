import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodePreview({ url, size = 128, label }: { url: string; size?: number; label?: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      margin: 1,
      width: size * 2,
      color: { dark: '#0B1F3A', light: '#FFFFFF' },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [url, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400"
      >
        QR pending
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <img
        src={dataUrl}
        alt={label || 'Certificate verification QR code'}
        width={size}
        height={size}
        className="border border-slate-200 bg-white p-1"
      />
      <span className="text-[11px] font-medium tracking-wider text-slate-500 uppercase">Scan to verify</span>
    </div>
  );
}
