// Utilities for printing Kedai Cle & Gema logo on ESC/POS thermal printers and browser prints

let cachedEscPosLogo: Uint8Array | null = null;
let cachedLogoDataUrl: string | null = null;
let pendingPromise: Promise<{ escpos: Uint8Array | null; dataUrl: string | null }> | null = null;

export function isPrintLogoEnabled(): boolean {
  try {
    const val = localStorage.getItem('pos_print_logo');
    return val !== 'false'; // Default enabled
  } catch {
    return true;
  }
}

export function setPrintLogoEnabled(enabled: boolean): void {
  try {
    localStorage.setItem('pos_print_logo', enabled ? 'true' : 'false');
  } catch {}
}

/**
 * Loads /logo.jpeg, renders to a 384-dot wide canvas (256x256 centered),
 * applies Floyd-Steinberg dithering for sharp monochrome thermal print,
 * and compiles the standard ESC/POS 'GS v 0' raster bit image command.
 */
export async function getLogoData(): Promise<{ escpos: Uint8Array | null; dataUrl: string | null }> {
  if (cachedEscPosLogo && cachedLogoDataUrl) {
    return { escpos: cachedEscPosLogo, dataUrl: cachedLogoDataUrl };
  }

  if (pendingPromise) {
    return pendingPromise;
  }

  pendingPromise = new Promise<{ escpos: Uint8Array | null; dataUrl: string | null }>((resolve) => {
    try {
      if (typeof window === 'undefined') {
        resolve({ escpos: null, dataUrl: '/logo.jpeg' });
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        try {
          // Printable width for 58mm printer is 384 dots (48 bytes per line)
          const targetWidth = 384;
          // Logo dimensions (centered inside 384 dots)
          const logoSize = 256;
          const targetHeight = 256;

          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });

          if (!ctx) {
            resolve({ escpos: null, dataUrl: '/logo.jpeg' });
            return;
          }

          // Fill white background
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetWidth, targetHeight);

          // Center logo horizontally
          const offsetX = Math.floor((targetWidth - logoSize) / 2);
          ctx.drawImage(img, offsetX, 0, logoSize, logoSize);

          // Get optimized base64 data URL for browser printing
          cachedLogoDataUrl = canvas.toDataURL('image/jpeg', 0.9);

          // Get raw pixel data
          const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const data = imgData.data;

          // Convert to float grayscale buffer
          const gray = new Float32Array(targetWidth * targetHeight);
          for (let y = 0; y < targetHeight; y++) {
            for (let x = 0; x < targetWidth; x++) {
              const idx = (y * targetWidth + x) * 4;
              const r = data[idx];
              const g = data[idx + 1];
              const b = data[idx + 2];
              // Standard luminance formula
              gray[y * targetWidth + x] = 0.299 * r + 0.587 * g + 0.114 * b;
            }
          }

          // Floyd-Steinberg error diffusion dithering
          for (let y = 0; y < targetHeight; y++) {
            for (let x = 0; x < targetWidth; x++) {
              const idx = y * targetWidth + x;
              const current = gray[idx];

              // Clean white background and solid black thresholding
              let quantized: number;
              if (current > 235) {
                quantized = 255; // Keep clean white
              } else if (current < 65) {
                quantized = 0; // Solid bold black
              } else {
                quantized = current < 135 ? 0 : 255;
              }

              const err = current - quantized;
              gray[idx] = quantized;

              // Distribute error to neighboring pixels
              if (x + 1 < targetWidth) {
                gray[idx + 1] += err * (7 / 16);
              }
              if (y + 1 < targetHeight) {
                if (x > 0) {
                  gray[idx + targetWidth - 1] += err * (3 / 16);
                }
                gray[idx + targetWidth] += err * (5 / 16);
                if (x + 1 < targetWidth) {
                  gray[idx + targetWidth + 1] += err * (1 / 16);
                }
              }
            }
          }

          // Encode into ESC/POS GS v 0 raster image
          // Width in bytes: 384 / 8 = 48 bytes
          const bytesPerLine = Math.floor(targetWidth / 8);
          const xL = bytesPerLine & 0xFF; // 48
          const xH = (bytesPerLine >> 8) & 0xFF; // 0
          const yL = targetHeight & 0xFF; // 0
          const yH = (targetHeight >> 8) & 0xFF; // 1

          const header = new Uint8Array([
            0x1D, 0x76, 0x30, 0x00, // GS v 0 0
            xL, xH,
            yL, yH
          ]);

          const rasterBytes = new Uint8Array(bytesPerLine * targetHeight);
          let offset = 0;

          for (let y = 0; y < targetHeight; y++) {
            for (let b = 0; b < bytesPerLine; b++) {
              let byteVal = 0;
              for (let bit = 0; bit < 8; bit++) {
                const px = b * 8 + bit;
                const isBlack = gray[y * targetWidth + px] < 128;
                if (isBlack) {
                  byteVal |= (1 << (7 - bit));
                }
              }
              rasterBytes[offset++] = byteVal;
            }
          }

          const combined = new Uint8Array(header.length + rasterBytes.length);
          combined.set(header);
          combined.set(rasterBytes, header.length);

          cachedEscPosLogo = combined;
          resolve({ escpos: cachedEscPosLogo, dataUrl: cachedLogoDataUrl });
        } catch (err) {
          console.warn('Failed to generate thermal logo bitmap:', err);
          resolve({ escpos: null, dataUrl: '/logo.jpeg' });
        }
      };

      img.onerror = () => {
        console.warn('Could not load /logo.jpeg');
        resolve({ escpos: null, dataUrl: null });
      };

      img.src = '/logo.jpeg';
    } catch {
      resolve({ escpos: null, dataUrl: null });
    }
  });

  return pendingPromise;
}

// Preload and cache logo in background
if (typeof window !== 'undefined') {
  setTimeout(() => {
    getLogoData().catch(() => {});
  }, 500);
}
