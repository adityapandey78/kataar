import QRCode from 'qrcode';

export const qrPath = (text: string): { path: string; size: number } => {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
  let path = '';
  data.forEach((dark, index) => {
    if (dark) {
      path += `M${index % size} ${Math.floor(index / size)}h1v1h-1z`;
    }
  });
  return { path, size };
};
