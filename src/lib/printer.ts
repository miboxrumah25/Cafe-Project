import { Transaction } from '../types';
import { formatIDR } from './format';
import { getLogoData, isPrintLogoEnabled, setPrintLogoEnabled } from './logo-printer';

export { isPrintLogoEnabled, setPrintLogoEnabled, getLogoData };

export const CAFE_INFO = {
  name: 'KEDAI CLE AND GEMA',
  tagline: 'Masakan Penuh Cinta',
  address: 'Dusun Wagir 1 RT 010/ RW 00. Desa Bengle. Kecamatan Majalaya. Karawang. Jawa Barat.',
  wifiUser: 'Kedai Cle and Gema',
  wifiPass: 'datanglagiya',
};

export function getCafeAddress(): string {
  try {
    const saved = localStorage.getItem('cafe_address');
    if (saved && saved !== 'Jl. Utama Kedai Cle & Gema No. 25') {
      return saved;
    }
    return CAFE_INFO.address;
  } catch {
    return CAFE_INFO.address;
  }
}

export function setCafeAddress(newAddr: string): void {
  try {
    localStorage.setItem('cafe_address', newAddr);
  } catch (e) {
    console.error('Failed to save cafe address to localStorage', e);
  }
}

function formatRow32(left: string, right: string, width = 32): string {
  const spaces = width - left.length - right.length;
  if (spaces > 0) {
    return left + ' '.repeat(spaces) + right;
  }
  return left + '\n' + right.padStart(width);
}

function printHtmlDoc(html: string) {
  try {
    let iframe = document.getElementById('receipt-print-frame') as HTMLIFrameElement;
    if (iframe) {
      iframe.remove();
    }
    iframe = document.createElement('iframe');
    iframe.id = 'receipt-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '-9999px';
    iframe.style.width = '320px';
    iframe.style.height = '600px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();

      const triggerPrint = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
      };

      // Ensure images are fully loaded before calling print
      const imgs = doc.querySelectorAll('img');
      if (imgs.length > 0) {
        let pending = 0;
        const total = imgs.length;
        const onDone = () => {
          pending++;
          if (pending >= total) {
            setTimeout(triggerPrint, 100);
          }
        };

        let hasPending = false;
        imgs.forEach((img) => {
          if (!img.complete) {
            hasPending = true;
            img.onload = onDone;
            img.onerror = onDone;
          }
        });

        if (!hasPending) {
          setTimeout(triggerPrint, 100);
        } else {
          // Fallback timer so print dialog always opens even if image loading stalls
          setTimeout(triggerPrint, 1200);
        }
      } else {
        setTimeout(triggerPrint, 200);
      }
      return;
    }
  } catch (e) {
    console.error('Iframe print error', e);
  }

  const printWindow = window.open('', '_blank', 'width=380,height=600');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => {
      try {
        printWindow.focus();
        printWindow.print();
      } catch {
        window.print();
      }
    }, 450);
  } else {
    window.print();
  }
}

export function isUserCancellation(error: any): boolean {
  if (!error) return false;
  const name = String(error.name || '');
  const message = String(error.message || '');
  return (
    name === 'NotFoundError' ||
    name === 'AbortError' ||
    message.includes('User cancelled the requestDevice() chooser') ||
    message.includes('User cancelled') ||
    message.includes('requestDevice') ||
    message.includes('chooser') ||
    message.includes('cancelled') ||
    message.includes('canceled')
  );
}

export async function printReceiptBrowser(transaction: Transaction) {
  const items = transaction.items || [];
  const itemsHtml = items.map(item => {
    const qty = item.qty || 1;
    const price = item.price || 0;
    const subtotal = item.subtotal || (qty * price);
    return `
      <div style="margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px dotted #888;">
        <div style="font-size: 13px; font-weight: bold; color: #000; word-break: break-word; line-height: 1.3;">
          ${item.name}
        </div>
        ${item.notes ? `<div style="font-size: 11px; color: #000; font-style: italic; margin-top: 1px;">*Catatan: ${item.notes}</div>` : ''}
        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; color: #000; margin-top: 2px;">
          <span>${qty}x @ Rp. ${formatIDR(price)}</span>
          <span>Rp. ${formatIDR(subtotal)}</span>
        </div>
      </div>
    `;
  }).join('');

  const logoEnabled = isPrintLogoEnabled();
  let logoHeaderHtml = '';

  if (logoEnabled) {
    let logoSrc = '/logo.jpeg';
    try {
      const logoData = await getLogoData();
      if (logoData.dataUrl) {
        logoSrc = logoData.dataUrl;
      }
    } catch {
      logoSrc = '/logo.jpeg';
    }

    logoHeaderHtml = `
      <div class="text-center" style="margin-bottom: 4px;">
        <img src="${logoSrc}" alt="Logo Kedai Cle & Gema" class="logo" />
        <div style="font-size: 11px; color: #000; line-height: 1.2; margin-top: 4px;">${getCafeAddress()}</div>
      </div>
    `;
  } else {
    logoHeaderHtml = `
      <div class="text-center">
        <h2 style="margin: 0; font-size: 16px; font-weight: bold; color: #000;">KEDAI CLE AND GEMA</h2>
        <div style="font-size: 12px; margin-bottom: 2px; color: #000;">Masakan Penuh Cinta</div>
        <div style="font-size: 11px; color: #000; line-height: 1.2;">${getCafeAddress()}</div>
      </div>
    `;
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Nota - ${transaction.orderNumber || 'Kedai Cle and Gema'}</title>
        <style>
          @page { size: 58mm auto; margin: 3mm 2mm; }
          * { box-sizing: border-box; }
          body {
            font-family: 'Courier New', Courier, monospace, system-ui, sans-serif;
            font-size: 12px;
            line-height: 1.3;
            color: #000;
            background: #fff;
            margin: 0;
            padding: 4px 6px;
            max-width: 320px;
            width: 100%;
          }
          .text-center { text-align: center; }
          .logo {
            width: 135px;
            max-width: 150px;
            height: auto;
            margin: 0 auto;
            display: block;
            object-fit: contain;
          }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .double-divider { border-top: 2px dashed #000; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 12px; color: #000; }
        </style>
      </head>
      <body>
        ${logoHeaderHtml}

        <div class="divider"></div>

        <div class="row"><span>Order:</span><strong>${transaction.orderNumber || '-'}</strong></div>
        <div class="row"><span>Tipe :</span><strong>${transaction.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</strong></div>
        <div class="row"><span>Nama :</span><strong>${transaction.customerName || '-'}</strong></div>
        <div class="row"><span>Waktu:</span><span>${new Date().toLocaleString('id-ID')}</span></div>

        <div class="divider"></div>

        <div style="margin: 6px 0;">
          ${itemsHtml || '<div style="font-size: 12px; color: #000;">- Tidak ada item -</div>'}
        </div>

        <div class="double-divider"></div>

        <div class="row" style="font-size: 14px; font-weight: bold;">
          <span>TOTAL:</span>
          <span>Rp. ${formatIDR(transaction.totalAmount)}</span>
        </div>
        <div class="row" style="font-size: 12px;">
          <span>METODE:</span>
          <span style="font-weight: bold;">${transaction.paymentMethod === 'cash' ? 'TUNAI' : transaction.paymentMethod.toUpperCase()}</span>
        </div>
        ${transaction.paymentMethod === 'cash' ? `
        <div class="row" style="font-size: 12px; margin-top: 2px;">
          <span>BAYAR:</span>
          <span style="font-weight: bold;">Rp. ${formatIDR(transaction.cashPaid !== undefined ? transaction.cashPaid : transaction.totalAmount)}</span>
        </div>
        <div class="row" style="font-size: 13px; font-weight: bold; margin-top: 2px;">
          <span>KEMBALIAN:</span>
          <span>Rp. ${formatIDR(transaction.changeAmount !== undefined ? transaction.changeAmount : Math.max(0, (transaction.cashPaid ?? transaction.totalAmount) - transaction.totalAmount))}</span>
        </div>
        ` : `
        <div class="row" style="font-size: 12px; font-weight: bold; margin-top: 2px;">
          <span>STATUS:</span>
          <span>LUNAS (QRIS)</span>
        </div>
        `}

        <div class="divider"></div>

        <div class="text-center" style="margin-top: 8px; font-size: 12px; color: #000;">
          <div>Terima Kasih Atas Kunjungannya!</div>
          <div style="font-weight: bold; margin-top: 2px;">Datang Lagi Ya! :)</div>
        </div>
      </body>
    </html>
  `;
  printHtmlDoc(html);
}

const getOrderTypeLabel = (type?: string) => {
  if (type === 'grabfood') return 'Pesanan Online Aplikasi (grab, gojek, atau shopee)';
  if (type === 'takeaway') return 'Dibungkus';
  return 'Makan di Tempat';
};

export async function printReceipt(transaction: Transaction) {
  if (!('bluetooth' in navigator)) {
    // Fallback to browser print if bluetooth is unsupported
    printReceiptBrowser(transaction);
    return true;
  }

  try {
    const device = await (navigator as any).bluetooth.requestDevice({
      filters: [{ services: ['000018f0-0000-1000-8000-00805f9b34fb'] }],
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb'] // common thermal printer service UUID
    });

    if (!device.gatt) throw new Error('Device does not support GATT');
    
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
    const characteristic = await service.getCharacteristic('00002af1-0000-1000-8000-00805f9b34fb'); // common characteristic

    const encoder = new TextEncoder();
    
    // ESC/POS initialization
    const initCmd = new Uint8Array([0x1b, 0x40]);
    const alignCenter = new Uint8Array([0x1b, 0x61, 0x01]);
    const alignLeft = new Uint8Array([0x1b, 0x61, 0x00]);
    const boldOn = new Uint8Array([0x1b, 0x45, 0x01]);
    const boldOff = new Uint8Array([0x1b, 0x45, 0x00]);
    
    let printData = new Uint8Array(0);
    const append = (data: Uint8Array) => {
      const newData = new Uint8Array(printData.length + data.length);
      newData.set(printData);
      newData.set(data, printData.length);
      printData = newData;
    };

    append(initCmd);

    const logoEnabled = isPrintLogoEnabled();
    let logoBytes: Uint8Array | null = null;
    if (logoEnabled) {
      try {
        const logoData = await getLogoData();
        logoBytes = logoData.escpos;
      } catch (err) {
        console.warn('Could not load logo bitmap for thermal print', err);
      }
    }

    if (logoBytes && logoBytes.length > 0) {
      append(alignCenter);
      append(logoBytes);
      append(encoder.encode('\n'));
      append(alignCenter);
      append(encoder.encode(`${getCafeAddress()}\n`));
      append(encoder.encode('================================\n\n'));
    } else {
      append(alignCenter);
      append(boldOn);
      append(encoder.encode('================================\n'));
      append(encoder.encode('       KEDAI CLE AND GEMA       \n'));
      append(boldOff);
      append(encoder.encode('      Masakan Penuh Cinta       \n'));
      append(encoder.encode(`${getCafeAddress()}\n`));
      append(encoder.encode('================================\n\n'));
    }
    append(alignLeft);
    
    append(encoder.encode(`Order: ${transaction.orderNumber || '-'}\n`));
    append(encoder.encode(`Tipe : ${getOrderTypeLabel(transaction.orderType)}\n`));
    append(encoder.encode(`Nama : ${transaction.customerName || '-'}\n`));
    append(encoder.encode(`Waktu: ${new Date().toLocaleString('id-ID')}\n`));
    append(encoder.encode('--------------------------------\n'));
    
    const items = transaction.items || [];
    items.forEach(item => {
      const qty = item.qty || 1;
      const price = item.price || 0;
      const subtotal = item.subtotal || (qty * price);

      append(boldOn);
      append(encoder.encode(`${item.name}\n`));
      append(boldOff);
      if (item.notes) {
        append(encoder.encode(`  *Catatan: ${item.notes}\n`));
      }
      const left = `  ${qty}x @ Rp. ${formatIDR(price)}`;
      const right = `Rp. ${formatIDR(subtotal)}`;
      append(encoder.encode(formatRow32(left, right) + '\n'));
    });
    
    append(encoder.encode('--------------------------------\n'));
    append(boldOn);
    append(encoder.encode(formatRow32('TOTAL', `Rp. ${formatIDR(transaction.totalAmount)}`) + '\n'));
    append(boldOff);
    const methodStr = transaction.paymentMethod === 'cash' ? 'TUNAI' : transaction.paymentMethod.toUpperCase();
    append(encoder.encode(formatRow32('METODE', methodStr) + '\n'));
    if (transaction.paymentMethod === 'cash') {
      const cashPaidVal = transaction.cashPaid !== undefined ? transaction.cashPaid : transaction.totalAmount;
      const changeVal = transaction.changeAmount !== undefined ? transaction.changeAmount : Math.max(0, cashPaidVal - transaction.totalAmount);
      append(encoder.encode(formatRow32('BAYAR', `Rp. ${formatIDR(cashPaidVal)}`) + '\n'));
      append(boldOn);
      append(encoder.encode(formatRow32('KEMBALI', `Rp. ${formatIDR(changeVal)}`) + '\n'));
      append(boldOff);
    } else {
      append(boldOn);
      append(encoder.encode(formatRow32('STATUS', 'LUNAS (QRIS)') + '\n'));
      append(boldOff);
    }
    append(encoder.encode('--------------------------------\n'));
    
    append(alignCenter);
    append(encoder.encode('Terima Kasih Atas Kunjungannya!\n'));
    append(boldOn);
    append(encoder.encode('Datang Lagi Ya!\n\n\n\n'));
    append(boldOff);

    // Send in safe BLE chunks of 64 bytes with 35ms pacing delay to prevent buffer drop
    const chunkSize = 64;
    for (let i = 0; i < printData.length; i += chunkSize) {
      const chunk = printData.slice(i, i + chunkSize);
      try {
        if ('writeValueWithResponse' in characteristic) {
          await characteristic.writeValueWithResponse(chunk);
        } else {
          await characteristic.writeValue(chunk);
        }
      } catch {
        await characteristic.writeValue(chunk);
      }
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    
    device.gatt.disconnect();
    return true;
  } catch (error: any) {
    console.warn('Bluetooth print failed or cancelled, falling back to browser print', error);
    try {
      printReceiptBrowser(transaction);
      return true;
    } catch {
      return false;
    }
  }
}

export function printKitchenReceiptBrowser(transaction: Transaction) {
  const itemsHtml = transaction.items.map(item => `
    <div style="margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px dotted #ccc;">
      <div style="font-size: 15px; font-weight: bold; color: #000;">
        <span style="display: inline-block; background: #000; color: #fff; padding: 2px 7px; border-radius: 4px; font-size: 14px; margin-right: 6px;">${item.qty}x</span>
        ${item.name}
      </div>
      ${item.notes ? `<div style="font-size: 12px; color: #444; margin-top: 3px; font-style: italic;">*Catatan: ${item.notes}</div>` : ''}
    </div>
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Dapur - ${transaction.orderNumber || 'Pesanan'}</title>
        <style>
          @page { size: 58mm auto; margin: 4mm; }
          body {
            font-family: 'Courier New', Courier, monospace, system-ui;
            font-size: 12px;
            color: #000;
            margin: 0;
            padding: 8px;
            max-width: 320px;
            margin: 0 auto;
          }
          .text-center { text-align: center; }
          .divider { border-top: 2px dashed #000; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="text-center">
          <h2 style="margin: 0; font-size: 18px; letter-spacing: 1px;">--- STRUK DAPUR ---</h2>
        </div>

        <div class="divider"></div>

        <div class="row"><span>Order:</span><strong>${transaction.orderNumber || '-'}</strong></div>
        <div class="row"><span>Tipe :</span><strong>${transaction.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</strong></div>
        <div class="row"><span>Nama :</span><strong>${transaction.customerName || '-'}</strong></div>
        <div class="row"><span>Waktu:</span><span>${new Date().toLocaleString('id-ID')}</span></div>

        <div class="divider"></div>

        <div style="margin: 8px 0;">
          ${itemsHtml}
        </div>

        <div class="divider"></div>

        ${transaction.notes ? `
          <div style="font-size: 12px; margin: 6px 0;">
            <strong>Catatan:</strong> ${transaction.notes}
          </div>
          <div class="divider"></div>
        ` : ''}

        <div class="text-center" style="font-size: 11px; color: #666; margin-top: 10px;">
          -- Harap disiapkan sesuai urutan --
        </div>

        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 500);
          };
        </script>
      </body>
    </html>
  `;
  printHtmlDoc(html);
}

export async function printKitchenReceipt(transaction: Transaction) {
  if (!('bluetooth' in navigator)) {
    // Fallback to browser print if bluetooth is unsupported
    printKitchenReceiptBrowser(transaction);
    return true;
  }

  try {
    const device = await (navigator as any).bluetooth.requestDevice({
      filters: [{ services: ['000018f0-0000-1000-8000-00805f9b34fb'] }],
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb']
    });

    if (!device.gatt) throw new Error('Device does not support GATT');
    
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
    const characteristic = await service.getCharacteristic('00002af1-0000-1000-8000-00805f9b34fb');

    const encoder = new TextEncoder();
    
    const initCmd = new Uint8Array([0x1b, 0x40]);
    const alignCenter = new Uint8Array([0x1b, 0x61, 0x01]);
    const alignLeft = new Uint8Array([0x1b, 0x61, 0x00]);
    const doubleWidthHeight = new Uint8Array([0x1b, 0x21, 0x30]); // double width and height for kitchen
    const normalFont = new Uint8Array([0x1b, 0x21, 0x00]);
    
    let printData = new Uint8Array(0);
    const append = (data: Uint8Array) => {
      const newData = new Uint8Array(printData.length + data.length);
      newData.set(printData);
      newData.set(data, printData.length);
      printData = newData;
    };

    append(initCmd);
    append(alignCenter);
    append(doubleWidthHeight);
    append(encoder.encode('--- DAPUR ---\n\n'));
    append(normalFont);
    append(alignLeft);
    
    append(encoder.encode(`Order: ${transaction.orderNumber || '-'}\n`));
    append(encoder.encode(`Tipe : ${transaction.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}\n`));
    append(encoder.encode(`Nama : ${transaction.customerName || '-'}\n`));
    append(encoder.encode(`Waktu: ${new Date().toLocaleString('id-ID')}\n`));
    append(encoder.encode('--------------------------------\n'));
    
    transaction.items.forEach(item => {
      append(encoder.encode(`[ ${item.qty}x ] ${item.name}\n`));
      if (item.notes) {
        append(encoder.encode(`  *Catatan: ${item.notes}\n`));
      }
      append(encoder.encode('\n'));
    });
    
    append(encoder.encode('--------------------------------\n'));
    if (transaction.notes) {
      append(encoder.encode(`Catatan: ${transaction.notes}\n`));
      append(encoder.encode('--------------------------------\n'));
    }
    
    append(alignCenter);
    append(encoder.encode('\n\n\n'));

    // Send in safe BLE chunks of 64 bytes with 35ms pacing delay
    const chunkSize = 64;
    for (let i = 0; i < printData.length; i += chunkSize) {
      const chunk = printData.slice(i, i + chunkSize);
      try {
        if ('writeValueWithResponse' in characteristic) {
          await characteristic.writeValueWithResponse(chunk);
        } else {
          await characteristic.writeValue(chunk);
        }
      } catch {
        await characteristic.writeValue(chunk);
      }
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    
    device.gatt.disconnect();
    return true;
  } catch (error: any) {
    console.warn('Bluetooth kitchen print failed or cancelled, falling back to browser print', error);
    try {
      printKitchenReceiptBrowser(transaction);
      return true;
    } catch {
      return false;
    }
  }
}
