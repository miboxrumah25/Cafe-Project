import { Transaction } from '../types';
import { formatIDR } from './format';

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

function printHtmlDoc(html: string) {
  try {
    let iframe = document.getElementById('receipt-print-frame') as HTMLIFrameElement;
    if (iframe) {
      iframe.remove();
    }
    iframe = document.createElement('iframe');
    iframe.id = 'receipt-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
      }, 300);
      return;
    }
  } catch {
    // Fallback if iframe fails
  }

  const printWindow = window.open('', '_blank', 'width=380,height=600');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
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

export function printReceiptBrowser(transaction: Transaction) {
  const itemsHtml = transaction.items.map(item => `
    <tr>
      <td style="padding: 4px 0; font-size: 13px;">
        <strong>${item.name}</strong>
        ${item.notes ? `<div style="font-size: 11px; color: #666; font-style: italic;">Catatan: ${item.notes}</div>` : ''}
        <div style="font-size: 12px; color: #555;">${item.qty}x @ Rp. ${formatIDR(item.price)}</div>
      </td>
      <td style="text-align: right; vertical-align: top; padding: 4px 0; font-weight: bold; font-size: 13px;">
        Rp. ${formatIDR(item.subtotal)}
      </td>
    </tr>
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Nota - ${transaction.orderNumber || 'Kedai Cle and Gema'}</title>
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
          .logo { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; margin-bottom: 6px; }
          .divider { border-top: 1px dashed #000; margin: 8px 0; }
          .double-divider { border-top: 2px dashed #000; margin: 10px 0; }
          .row { display: flex; justify-content: space-between; margin-bottom: 3px; }
          table { width: 100%; border-collapse: collapse; }
        </style>
      </head>
      <body>
        <div class="text-center">
          <img src="/logo.jpeg" alt="Logo" class="logo" onerror="this.style.display='none'" />
          <h2 style="margin: 0; font-size: 16px;">KEDAI CLE AND GEMA</h2>
          <div style="font-size: 12px; margin-bottom: 3px;">Masakan Penuh Cinta</div>
          <div style="font-size: 11px; color: #444;">${getCafeAddress()}</div>
        </div>

        <div class="divider"></div>

        <div class="row"><span>Order:</span><strong>${transaction.orderNumber || '-'}</strong></div>
        <div class="row"><span>Tipe :</span><strong>${transaction.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</strong></div>
        <div class="row"><span>Nama :</span><strong>${transaction.customerName || '-'}</strong></div>
        <div class="row"><span>Waktu:</span><span>${new Date().toLocaleString('id-ID')}</span></div>

        <div class="divider"></div>

        <table>
          ${itemsHtml}
        </table>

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
        ` : ''}

        <div class="text-center" style="margin-top: 10px; font-size: 12px;">
          <div>Terima Kasih Atas Kunjungannya!</div>
          <div style="font-weight: bold; margin-top: 2px;">Datang Lagi Ya! :)</div>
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

const getOrderTypeLabel = (type?: string) => {
  if (type === 'grabfood') return 'Pesanan Online Aplikasi (Grab/Gojek/Shopee)';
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
    
    // Simple ESC/POS implementation for basic text
    const initCmd = new Uint8Array([0x1b, 0x40]); // Initialize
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
    append(alignCenter);
    append(boldOn);
    append(encoder.encode('================================\n'));
    append(encoder.encode('       KEDAI CLE AND GEMA       \n'));
    append(boldOff);
    append(encoder.encode('      Masakan Penuh Cinta       \n'));
    append(encoder.encode(`${getCafeAddress()}\n`));
    append(encoder.encode('================================\n\n'));
    append(alignLeft);
    
    append(encoder.encode(`Order: ${transaction.orderNumber || '-'}\n`));
    append(encoder.encode(`Tipe : ${transaction.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}\n`));
    append(encoder.encode(`Nama : ${transaction.customerName || '-'}\n`));
    append(encoder.encode(`Waktu: ${new Date().toLocaleString('id-ID')}\n`));
    append(encoder.encode('--------------------------------\n'));
    
    transaction.items.forEach(item => {
      append(encoder.encode(`${item.name}\n`));
      if (item.notes) {
        append(encoder.encode(`  Catatan: ${item.notes}\n`));
      }
      const qtyStr = `${item.qty}x`;
      const priceStr = `Rp. ${formatIDR(item.price)}`;
      const subTotalStr = `Rp. ${formatIDR(item.subtotal)}`;
      append(encoder.encode(`${qtyStr.padEnd(4)} ${priceStr.padEnd(12)} ${subTotalStr.padStart(14)}\n`));
    });
    
    append(encoder.encode('--------------------------------\n'));
    append(boldOn);
    append(encoder.encode(`TOTAL : Rp. ${formatIDR(transaction.totalAmount).padStart(21)}\n`));
    append(boldOff);
    const methodStr = transaction.paymentMethod === 'cash' ? 'TUNAI' : transaction.paymentMethod.toUpperCase();
    append(encoder.encode(`METODE: ${methodStr.padStart(24)}\n`));
    if (transaction.paymentMethod === 'cash') {
      const cashPaidVal = transaction.cashPaid !== undefined ? transaction.cashPaid : transaction.totalAmount;
      const changeVal = transaction.changeAmount !== undefined ? transaction.changeAmount : Math.max(0, cashPaidVal - transaction.totalAmount);
      append(encoder.encode(`BAYAR : Rp. ${formatIDR(cashPaidVal).padStart(21)}\n`));
      append(boldOn);
      append(encoder.encode(`KEMBALI: Rp. ${formatIDR(changeVal).padStart(20)}\n`));
      append(boldOff);
    }
    append(encoder.encode('--------------------------------\n'));
    
    append(alignCenter);
    append(encoder.encode('Terima Kasih Atas Kunjungannya!\n'));
    append(boldOn);
    append(encoder.encode('Datang Lagi Ya!\n\n\n\n'));
    append(boldOff);

    // Send in chunks of 512 bytes
    const chunkSize = 512;
    for (let i = 0; i < printData.length; i += chunkSize) {
      await characteristic.writeValue(printData.slice(i, i + chunkSize));
    }
    
    device.gatt.disconnect();
    return true;
  } catch (error: any) {
    if (isUserCancellation(error)) {
      return false;
    }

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

    const chunkSize = 512;
    for (let i = 0; i < printData.length; i += chunkSize) {
      await characteristic.writeValue(printData.slice(i, i + chunkSize));
    }
    
    device.gatt.disconnect();
    return true;
  } catch (error: any) {
    if (isUserCancellation(error)) {
      return false;
    }

    try {
      printKitchenReceiptBrowser(transaction);
      return true;
    } catch {
      return false;
    }
  }
}
