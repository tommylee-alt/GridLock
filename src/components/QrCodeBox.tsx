import React, {useEffect, useState} from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  label: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({value, label}) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 200,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value]);

  if (!dataUrl) {
    return null;
  }

  return (
    <div className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl bg-white border border-slate-200 w-fit mx-auto">
      <img
        src={dataUrl}
        alt={label}
        width={156}
        height={156}
        referrerPolicy="no-referrer"
        className="w-[156px] h-[156px] rounded-md block"
      />
      <span className="text-[11px] font-medium text-slate-600">{label}</span>
    </div>
  );
};
