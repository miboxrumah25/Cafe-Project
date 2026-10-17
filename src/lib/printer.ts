import { Transaction, TransactionItem } from '../types';
import { formatIDR } from './format';
import { getLogoData, isPrintLogoEnabled, setPrintLogoEnabled } from './logo-printer';

export { isPrintLogoEnabled, setPrintLogoEnabled, getLogoData };

export const CAFE_INFO = {
  name: 'KEDAI CLE AND GEMA',
  tagline: 'Masakan Penuh Cinta',
  address: 'Ruko Taman Mahoni Mas\nDusun Wagir 1 RT 010 / RW 004.\nDesa Bengle. Kec Majalaya.\nKarawang. Jawa Barat',
  wifiUser: 'Kedai Cle and Gema',
  wifiPass: 'datanglagiya',
};

export function getCafeAddress(): string {
  try {
    const saved = localStorage.getItem('cafe_address');
    if (
      saved &&
      saved !== 'Jl. Utama Kedai Cle & Gema No. 25' &&
      !saved.includes('RT 010/ RW 00') &&
      !saved.includes('RT 010 / RW 00.') &&
      !saved.includes('Kecamatan Majalaya')
    ) {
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

  const logoHeaderHtml = `
    <div class="text-center">
      <h2 style="margin: 0; font-size: 16px; font-weight: bold; color: #000;">KEDAI CLE AND GEMA</h2>
      <div style="font-size: 12px; margin-bottom: 2px; color: #000;">Masakan Penuh Cinta</div>
      <div style="font-size: 11px; color: #000; line-height: 1.3; white-space: pre-line;">${getCafeAddress()}</div>
    </div>
  `;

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
        ${transaction.tableNumber ? `<div class="row"><span>Meja :</span><strong>${transaction.tableNumber}</strong></div>` : ''}
        <div class="row"><span>Nama :</span><strong>${transaction.customerName || '-'}</strong></div>
        <div class="row"><span>Waktu:</span><span>${new Date().toLocaleString('id-ID')}</span></div>

        <div class="divider"></div>

        <div style="margin: 6px 0;">
          ${itemsHtml || '<div style="font-size: 12px; color: #000;">- Tidak ada item -</div>'}
        </div>

        <div class="double-divider"></div>

        ${transaction.discountAmount && transaction.discountAmount > 0 ? `
        <div class="row" style="font-size: 12px;">
          <span>SUBTOTAL:</span>
          <span>Rp. ${formatIDR(transaction.subtotal || (transaction.totalAmount + transaction.discountAmount))}</span>
        </div>
        <div class="row" style="font-size: 12px; color: #b91c1c;">
          <span>DISKON${transaction.discountType === 'percent' && transaction.discountValue ? ` (${transaction.discountValue}%)` : ''}:</span>
          <span>-Rp. ${formatIDR(transaction.discountAmount)}</span>
        </div>
        ${transaction.discountReason ? `<div style="font-size: 11px; color: #555; text-align: right; margin-bottom: 2px;">*${transaction.discountReason}</div>` : ''}
        <div class="divider"></div>
        ` : ''}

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

// ESC/POS Cash Drawer kick commands (Pin 2 and Pin 5)
export const ESCPOS_DRAWER_KICK = new Uint8Array([
  0x1b, 0x70, 0x00, 0x19, 0xfa, // ESC p 0 25 250 (Pin 2)
  0x1b, 0x70, 0x01, 0x19, 0xfa, // ESC p 1 25 250 (Pin 5)
]);

const SAVED_PRINTER_ID_KEY = 'cle_pos_bluetooth_printer_id';
const SAVED_PRINTER_NAME_KEY = 'cle_pos_bluetooth_printer_name';

let activeBluetoothDevice: any = null;
let activeGattServer: any = null;
let activeCharacteristic: any = null;
const printerListeners: Array<(status: PrinterStatus) => void> = [];

export interface PrinterStatus {
  isSupported: boolean;
  isConnected: boolean;
  isPaired: boolean;
  deviceName: string | null;
}

export function isBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function getSavedPrinterName(): string | null {
  try {
    return localStorage.getItem(SAVED_PRINTER_NAME_KEY);
  } catch {
    return null;
  }
}

export function getPrinterStatus(): PrinterStatus {
  const isSupported = isBluetoothSupported();
  const savedName = getSavedPrinterName();
  const isConnected = !!(activeBluetoothDevice?.gatt?.connected && activeCharacteristic);
  const isPaired = !!(savedName || activeBluetoothDevice);
  const deviceName = activeBluetoothDevice?.name || savedName || null;

  return {
    isSupported,
    isConnected,
    isPaired,
    deviceName,
  };
}

export function subscribePrinterStatus(listener: (status: PrinterStatus) => void): () => void {
  printerListeners.push(listener);
  listener(getPrinterStatus());
  return () => {
    const idx = printerListeners.indexOf(listener);
    if (idx > -1) printerListeners.splice(idx, 1);
  };
}

function notifyPrinterStatusListeners(): void {
  const status = getPrinterStatus();
  printerListeners.forEach((l) => {
    try {
      l(status);
    } catch (e) {
      console.warn('Printer listener error', e);
    }
  });
}

function attachDeviceListeners(device: any) {
  if (!device) return;
  device.removeEventListener?.('gattserverdisconnected', onDeviceDisconnected);
  device.addEventListener?.('gattserverdisconnected', onDeviceDisconnected);
}

function onDeviceDisconnected() {
  console.log('Bluetooth thermal printer disconnected');
  activeGattServer = null;
  activeCharacteristic = null;
  notifyPrinterStatusListeners();
}

async function findPrinterCharacteristic(server: any): Promise<any> {
  const serviceUuids = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '0000e0ff-0000-1000-8000-00805f9b34fb'
  ];

  for (const uuid of serviceUuids) {
    try {
      const service = await server.getPrimaryService(uuid);
      if (service) {
        try {
          const chars = await service.getCharacteristics();
          for (const char of chars) {
            if (char.properties.write || char.properties.writeWithoutResponse) {
              return char;
            }
          }
        } catch {
          try {
            const char = await service.getCharacteristic('00002af1-0000-1000-8000-00805f9b34fb');
            if (char) return char;
          } catch {}
          try {
            const char = await service.getCharacteristic('49535343-8841-43f4-a8d4-ecbe34729bb3');
            if (char) return char;
          } catch {}
        }
      }
    } catch {}
  }

  // Fallback: try getPrimaryServices()
  try {
    const services = await server.getPrimaryServices();
    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        for (const char of chars) {
          if (char.properties.write || char.properties.writeWithoutResponse) {
            return char;
          }
        }
      } catch {}
    }
  } catch (err) {
    console.warn('getPrimaryServices fallback failed', err);
  }

  throw new Error('Tidak ditemukan layanan print / characteristic writable pada perangkat Bluetooth.');
}

/**
 * Mendapatkan printer yang sudah terhubung atau tersimpan tanpa perlu pilih Bluetooth berulang kali.
 * Prompt pemilih Bluetooth hanya muncul pada kali pertama pairing atau saat diminta user.
 */
export async function getConnectedOrSavedPrinter(forcePicker: boolean = false): Promise<any> {
  if (!isBluetoothSupported()) {
    throw new Error('Web Bluetooth tidak didukung pada browser ini.');
  }

  // 1. Jika characteristic dan GATT server aktif, pakai langsung (0 delay, tanpa pop-up)
  if (!forcePicker && activeCharacteristic && activeBluetoothDevice?.gatt?.connected) {
    return activeCharacteristic;
  }

  // 2. Jika ada referensi device di memori tapi koneksi terputus sementara, sambungkan ulang secara otomatis (tanpa dialog)
  if (!forcePicker && activeBluetoothDevice?.gatt) {
    try {
      attachDeviceListeners(activeBluetoothDevice);
      const server = await activeBluetoothDevice.gatt.connect();
      activeGattServer = server;
      const char = await findPrinterCharacteristic(server);
      activeCharacteristic = char;
      notifyPrinterStatusListeners();
      return char;
    } catch (err) {
      console.warn('Silent reconnect ke printer di memori gagal:', err);
    }
  }

  // 3. Jika didukung oleh Chrome (getDevices API), ambil perangkat yang sudah diizinkan sebelumnya (tanpa dialog)
  if (!forcePicker && typeof (navigator as any).bluetooth.getDevices === 'function') {
    try {
      const devices = await (navigator as any).bluetooth.getDevices();
      if (devices && devices.length > 0) {
        const savedId = localStorage.getItem(SAVED_PRINTER_ID_KEY);
        const matched = (savedId ? devices.find((d: any) => d.id === savedId) : null) || devices[0];
        if (matched && matched.gatt) {
          attachDeviceListeners(matched);
          activeBluetoothDevice = matched;
          const server = await matched.gatt.connect();
          activeGattServer = server;
          const char = await findPrinterCharacteristic(server);
          activeCharacteristic = char;
          localStorage.setItem(SAVED_PRINTER_ID_KEY, matched.id);
          localStorage.setItem(SAVED_PRINTER_NAME_KEY, matched.name || 'Printer Bluetooth');
          notifyPrinterStatusListeners();
          return char;
        }
      }
    } catch (err) {
      console.warn('Auto-reconnect via getDevices gagal:', err);
    }
  }

  // 4. Jika belum ada printer tersimpan atau diminta pairing baru: buka pop-up pemilihan perangkat (Hanya 1x di awal)
  const optionalServices = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '0000e0ff-0000-1000-8000-00805f9b34fb'
  ];

  let device: any;
  try {
    device = await (navigator as any).bluetooth.requestDevice({
      filters: [{ services: ['000018f0-0000-1000-8000-00805f9b34fb'] }],
      optionalServices
    });
  } catch (filterErr: any) {
    if (isUserCancellation(filterErr)) throw filterErr;
    // Fallback: izinkan pilih dari semua perangkat Bluetooth jika filter tidak menangkap
    device = await (navigator as any).bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices
    });
  }

  if (!device.gatt) throw new Error('Device does not support GATT');
  attachDeviceListeners(device);
  activeBluetoothDevice = device;
  const server = await device.gatt.connect();
  activeGattServer = server;
  const char = await findPrinterCharacteristic(server);
  activeCharacteristic = char;

  try {
    localStorage.setItem(SAVED_PRINTER_ID_KEY, device.id);
    localStorage.setItem(SAVED_PRINTER_NAME_KEY, device.name || 'Printer Bluetooth');
  } catch {}

  notifyPrinterStatusListeners();
  return char;
}

export function disconnectBluetoothPrinter(): void {
  try {
    if (activeBluetoothDevice?.gatt?.connected) {
      activeBluetoothDevice.gatt.disconnect();
    }
  } catch (e) {
    console.warn('Disconnect error:', e);
  }
  activeBluetoothDevice = null;
  activeGattServer = null;
  activeCharacteristic = null;
  try {
    localStorage.removeItem(SAVED_PRINTER_ID_KEY);
    localStorage.removeItem(SAVED_PRINTER_NAME_KEY);
  } catch {}
  notifyPrinterStatusListeners();
}

export async function pairBluetoothPrinter(forceChooser: boolean = true): Promise<{ success: boolean; message: string; name?: string }> {
  try {
    await getConnectedOrSavedPrinter(forceChooser);
    const name = activeBluetoothDevice?.name || getSavedPrinterName() || 'Printer Bluetooth';
    return {
      success: true,
      message: `Printer Bluetooth "${name}" berhasil terhubung dan siap cetak otomatis!`,
      name
    };
  } catch (err: any) {
    if (isUserCancellation(err)) {
      return { success: false, message: 'Pemilihan printer dibatalkan.' };
    }
    return {
      success: false,
      message: `Gagal menghubungkan printer: ${err.message || 'Periksa Bluetooth dan nyalakan printer.'}`
    };
  }
}

export async function sendEscPosToBluetooth(data: Uint8Array, forcePicker: boolean = false): Promise<boolean> {
  const tryWrite = async (char: any) => {
    const chunkSize = 64;
    for (let i = 0; i < data.length; i += chunkSize) {
      const chunk = data.slice(i, i + chunkSize);
      try {
        if ('writeValueWithResponse' in char) {
          await char.writeValueWithResponse(chunk);
        } else {
          await char.writeValue(chunk);
        }
      } catch {
        await char.writeValue(chunk);
      }
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };

  try {
    const char = await getConnectedOrSavedPrinter(forcePicker);
    await tryWrite(char);
    return true;
  } catch (firstErr: any) {
    if (isUserCancellation(firstErr)) throw firstErr;
    console.warn('Koneksi Bluetooth terputus, mencoba auto-reconnect 1x...', firstErr);

    activeCharacteristic = null;
    activeGattServer = null;

    try {
      const newChar = await getConnectedOrSavedPrinter(false);
      await tryWrite(newChar);
      return true;
    } catch (secondErr: any) {
      console.error('Pengiriman data Bluetooth gagal:', secondErr);
      throw secondErr;
    }
  }
}

export async function testPrintReceipt(): Promise<{ success: boolean; message: string }> {
  const encoder = new TextEncoder();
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
  append(alignCenter);
  append(boldOn);
  append(encoder.encode('================================\n'));
  append(encoder.encode('       KEDAI CLE AND GEMA       \n'));
  append(boldOff);
  append(encoder.encode('   TES KONEKSI PRINTER POS      \n'));
  append(encoder.encode('================================\n\n'));
  append(alignLeft);
  append(encoder.encode(`Status: TERHUBUNG & AUTO-PRINT AKTIF\n`));
  append(encoder.encode(`Waktu : ${new Date().toLocaleString('id-ID')}\n`));
  append(encoder.encode(`Device: ${activeBluetoothDevice?.name || getSavedPrinterName() || 'Thermal Printer'}\n\n`));
  append(alignCenter);
  append(boldOn);
  append(encoder.encode('SIAP CETAK STRUK OTOMATIS!\n\n\n\n'));
  append(boldOff);

  try {
    await sendEscPosToBluetooth(printData);
    return { success: true, message: 'Tes cetak struk berhasil dikirim ke printer!' };
  } catch (err: any) {
    if (isUserCancellation(err)) return { success: false, message: 'Tes cetak dibatalkan.' };
    return { success: false, message: `Tes cetak gagal: ${err.message || 'Periksa koneksi printer'}` };
  }
}

export async function openCashDrawer(): Promise<{ success: boolean; message: string }> {
  // 1. Coba via Web Bluetooth (menggunakan koneksi tersimpan/otomatis tanpa dialog ulang)
  if (isBluetoothSupported()) {
    try {
      const kickData = new Uint8Array([
        0x1b, 0x40, // ESC @ (Init)
        0x1b, 0x70, 0x00, 0x19, 0xfa, // Kick Pin 2
        0x1b, 0x70, 0x01, 0x19, 0xfa, // Kick Pin 5
        0x07 // BEL
      ]);

      await sendEscPosToBluetooth(kickData);
      const name = getSavedPrinterName() || 'Printer Bluetooth';
      return { success: true, message: `Laci kasir berhasil dibuka (${name})!` };
    } catch (err: any) {
      if (isUserCancellation(err)) {
        return { success: false, message: 'Buka laci dibatalkan.' };
      }
      console.warn('Bluetooth open drawer error:', err);
    }
  }

  // 2. Coba Web Serial untuk printer thermal USB COM
  if ('serial' in (navigator as any)) {
    try {
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 9600 });
      const writer = port.writable.getWriter();
      const kickData = new Uint8Array([
        0x1b, 0x40,
        0x1b, 0x70, 0x00, 0x19, 0xfa,
        0x1b, 0x70, 0x01, 0x19, 0xfa,
      ]);
      await writer.write(kickData);
      writer.releaseLock();
      await port.close();
      return { success: true, message: 'Laci kasir berhasil dibuka (USB Serial)!' };
    } catch (err: any) {
      if (isUserCancellation(err)) {
        return { success: false, message: 'Buka laci dibatalkan.' };
      }
      console.warn('Serial open drawer error:', err);
    }
  }

  // 3. Fallback info
  return {
    success: false,
    message: 'Printer thermal tidak terdeteksi via Bluetooth/USB Serial. Jika menggunakan driver Windows USB, aktifkan opsi Cash Drawer di Device Settings printer.'
  };
}

export async function printReceipt(transaction: Transaction, triggerDrawerKick: boolean = true): Promise<boolean> {
  if (!isBluetoothSupported()) {
    // Fallback to browser print if bluetooth is unsupported
    printReceiptBrowser(transaction);
    return true;
  }

  try {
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

    // Buka cash drawer otomatis HANYA jika pembayaran TUNAI (cash) dan triggerDrawerKick aktif
    if (triggerDrawerKick && transaction.paymentMethod === 'cash') {
      append(ESCPOS_DRAWER_KICK);
    }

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
    append(encoder.encode(`Tipe : ${getOrderTypeLabel(transaction.orderType)}\n`));
    if (transaction.tableNumber) {
      append(encoder.encode(`Meja : ${transaction.tableNumber}\n`));
    }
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
    if (transaction.discountAmount && transaction.discountAmount > 0) {
      const subtotalVal = transaction.subtotal || (transaction.totalAmount + transaction.discountAmount);
      append(encoder.encode(formatRow32('SUBTOTAL', `Rp. ${formatIDR(subtotalVal)}`) + '\n'));
      const discLabel = transaction.discountType === 'percent' && transaction.discountValue 
        ? `DISKON (${transaction.discountValue}%)` 
        : 'DISKON';
      append(encoder.encode(formatRow32(discLabel, `-Rp. ${formatIDR(transaction.discountAmount)}`) + '\n'));
      if (transaction.discountReason) {
        append(encoder.encode(`  *${transaction.discountReason}\n`));
      }
      append(encoder.encode('--------------------------------\n'));
    }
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

    // Kirim langsung via koneksi Bluetooth tanpa memutuskan koneksi
    await sendEscPosToBluetooth(printData);
    return true;
  } catch (error: any) {
    if (isUserCancellation(error)) {
      return false;
    }
    console.warn('Bluetooth print failed, falling back to browser print', error);
    try {
      printReceiptBrowser(transaction);
      return true;
    } catch {
      return false;
    }
  }
}

export interface KitchenBillData {
  orderNumber?: string;
  orderType?: string;
  customerName?: string;
  tableNumber?: string;
  items: TransactionItem[];
  notes?: string;
}

export function printKitchenReceiptBrowser(bill: KitchenBillData, title: string = '--- STRUK DAPUR ---') {
  const itemsHtml = (bill.items || []).map(item => `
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
        <title>Dapur - ${bill.orderNumber || 'Pesanan'}</title>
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
          <h2 style="margin: 0; font-size: 18px; letter-spacing: 1px;">${title}</h2>
        </div>

        <div class="divider"></div>

        <div class="row"><span>Order:</span><strong>${bill.orderNumber || '-'}</strong></div>
        <div class="row"><span>Tipe :</span><strong>${bill.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : bill.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</strong></div>
        ${bill.tableNumber ? `<div class="row"><span>Meja :</span><strong>${bill.tableNumber}</strong></div>` : ''}
        <div class="row"><span>Nama :</span><strong>${bill.customerName || '-'}</strong></div>
        <div class="row"><span>Waktu:</span><span>${new Date().toLocaleString('id-ID')}</span></div>

        <div class="divider"></div>

        <div style="margin: 8px 0;">
          ${itemsHtml || '<div style="font-size: 12px; color: #000;">- Tidak ada item -</div>'}
        </div>

        <div class="divider"></div>

        ${bill.notes ? `
          <div style="font-size: 12px; margin: 6px 0;">
            <strong>Catatan:</strong> ${bill.notes}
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

export async function printKitchenReceipt(
  bill: KitchenBillData,
  title: string = '--- DAPUR ---',
  fallbackToBrowser: boolean = false
): Promise<boolean> {
  const status = getPrinterStatus();
  if (!status.isPaired && !status.isConnected) {
    if (fallbackToBrowser) {
      printKitchenReceiptBrowser(bill, title);
      return true;
    }
    console.log('Printer Bluetooth belum terhubung, lewati auto-print dapur.');
    return false;
  }

  if (!isBluetoothSupported()) {
    if (fallbackToBrowser) {
      printKitchenReceiptBrowser(bill, title);
      return true;
    }
    return false;
  }

  try {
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
    append(encoder.encode(`${title}\n\n`));
    append(normalFont);
    append(alignLeft);
    
    append(encoder.encode(`Order: ${bill.orderNumber || '-'}\n`));
    append(encoder.encode(`Tipe : ${bill.orderType === 'grabfood' ? 'Pesanan Online Aplikasi (grab, gojek, atau shopee)' : bill.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}\n`));
    if (bill.tableNumber) {
      append(encoder.encode(`Meja : ${bill.tableNumber}\n`));
    }
    append(encoder.encode(`Nama : ${bill.customerName || '-'}\n`));
    append(encoder.encode(`Waktu: ${new Date().toLocaleString('id-ID')}\n`));
    append(encoder.encode('--------------------------------\n'));
    
    (bill.items || []).forEach(item => {
      append(encoder.encode(`[ ${item.qty}x ] ${item.name}\n`));
      if (item.notes) {
        append(encoder.encode(`  *Catatan: ${item.notes}\n`));
      }
      append(encoder.encode('\n'));
    });
    
    append(encoder.encode('--------------------------------\n'));
    if (bill.notes) {
      append(encoder.encode(`Catatan: ${bill.notes}\n`));
      append(encoder.encode('--------------------------------\n'));
    }
    
    append(alignCenter);
    append(encoder.encode('\n\n\n'));

    // Kirim langsung via koneksi Bluetooth tanpa memutuskan koneksi
    await sendEscPosToBluetooth(printData);
    return true;
  } catch (error: any) {
    if (isUserCancellation(error)) {
      return false;
    }
    console.warn('Bluetooth kitchen print failed', error);
    if (fallbackToBrowser) {
      try {
        printKitchenReceiptBrowser(bill, title);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export interface TemporaryBillData {
  orderNumber?: string;
  orderType?: string;
  customerName?: string;
  tableNumber?: string;
  items: TransactionItem[];
  subtotal?: number;
  discountAmount?: number;
  discountType?: 'nominal' | 'percent';
  discountValue?: number;
  discountReason?: string;
  totalAmount: number;
}

export function printTemporaryBillBrowser(bill: TemporaryBillData) {
  const itemsHtml = (bill.items || []).map(item => `
    <div class="row">
      <span>${item.qty}x ${item.name}</span>
      <span>Rp. ${formatIDR(item.subtotal)}</span>
    </div>
    ${item.notes ? `<div style="font-size: 10px; color: #666; margin-left: 8px; margin-bottom: 2px;">*Catatan: ${item.notes}</div>` : ''}
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Slip Tagihan Sementara - ${bill.orderNumber || 'Kedai Cle and Gema'}</title>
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
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .double-divider { border-top: 2px dashed #000; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 12px; color: #000; }
        </style>
      </head>
      <body>
        <div class="text-center">
          <h2 style="margin: 0; font-size: 15px; font-weight: bold;">KEDAI CLE AND GEMA</h2>
          <div style="font-size: 11px;">Masakan Penuh Cinta</div>
          <div style="font-size: 11px; font-weight: bold; margin-top: 4px; padding: 2px; border: 1px dashed #000;">
            *** SLIP TAGIHAN SEMENTARA ***<br/>
            (BELUM LUNAS / BUKAN STRUK BAYAR)
          </div>
        </div>

        <div class="divider"></div>

        <div class="row"><span>Order:</span><strong>${bill.orderNumber || '-'}</strong></div>
        <div class="row"><span>Tipe :</span><strong>${bill.orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : bill.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}</strong></div>
        ${bill.tableNumber ? `<div class="row"><span>Meja :</span><strong>${bill.tableNumber}</strong></div>` : ''}
        <div class="row"><span>Nama :</span><strong>${bill.customerName || '-'}</strong></div>
        <div class="row"><span>Waktu:</span><span>${new Date().toLocaleString('id-ID')}</span></div>

        <div class="divider"></div>

        <div style="margin: 6px 0;">
          ${itemsHtml || '<div style="font-size: 12px; color: #000;">- Tidak ada item -</div>'}
        </div>

        <div class="double-divider"></div>

        ${bill.discountAmount && bill.discountAmount > 0 ? `
        <div class="row" style="font-size: 12px;">
          <span>SUBTOTAL:</span>
          <span>Rp. ${formatIDR(bill.subtotal || (bill.totalAmount + bill.discountAmount))}</span>
        </div>
        <div class="row" style="font-size: 12px; color: #b91c1c;">
          <span>DISKON${bill.discountType === 'percent' && bill.discountValue ? ` (${bill.discountValue}%)` : ''}:</span>
          <span>-Rp. ${formatIDR(bill.discountAmount)}</span>
        </div>
        ${bill.discountReason ? `<div style="font-size: 11px; color: #555; text-align: right; margin-bottom: 2px;">*${bill.discountReason}</div>` : ''}
        <div class="divider"></div>
        ` : ''}

        <div class="row" style="font-size: 14px; font-weight: bold;">
          <span>TOTAL:</span>
          <span>Rp. ${formatIDR(bill.totalAmount)}</span>
        </div>

        <div class="divider"></div>

        <div class="text-center" style="margin-top: 8px; font-size: 11px;">
          <div>Silakan bawa slip ini ke kasir untuk melakukan pembayaran.</div>
          <div style="font-weight: bold; margin-top: 2px;">Terima Kasih! :)</div>
        </div>
      </body>
    </html>
  `;
  printHtmlDoc(html);
}

export async function printTemporaryBill(bill: TemporaryBillData): Promise<boolean> {
  if (!isBluetoothSupported()) {
    printTemporaryBillBrowser(bill);
    return true;
  }

  try {
    const encoder = new TextEncoder();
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
    append(alignCenter);
    append(boldOn);
    append(encoder.encode('================================\n'));
    append(encoder.encode('       KEDAI CLE AND GEMA       \n'));
    append(boldOff);
    append(encoder.encode('      Masakan Penuh Cinta       \n'));
    append(encoder.encode('--------------------------------\n'));
    append(boldOn);
    append(encoder.encode(' *** TAGIHAN SEMENTARA *** \n'));
    append(encoder.encode('(BELUM LUNAS - BUKAN BUKTI BAYAR)\n'));
    append(boldOff);
    append(encoder.encode('================================\n\n'));
    append(alignLeft);

    append(encoder.encode(`Order: ${bill.orderNumber || '-'}\n`));
    append(encoder.encode(`Tipe : ${bill.orderType === 'grabfood' ? 'Pesanan Online Aplikasi' : bill.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}\n`));
    if (bill.tableNumber) {
      append(encoder.encode(`Meja : ${bill.tableNumber}\n`));
    }
    append(encoder.encode(`Nama : ${bill.customerName || '-'}\n`));
    append(encoder.encode(`Waktu: ${new Date().toLocaleString('id-ID')}\n`));
    append(encoder.encode('--------------------------------\n'));

    (bill.items || []).forEach(item => {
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
    if (bill.discountAmount && bill.discountAmount > 0) {
      const subtotalVal = bill.subtotal || (bill.totalAmount + bill.discountAmount);
      append(encoder.encode(formatRow32('SUBTOTAL', `Rp. ${formatIDR(subtotalVal)}`) + '\n'));
      const discLabel = bill.discountType === 'percent' && bill.discountValue 
        ? `DISKON (${bill.discountValue}%)` 
        : 'DISKON';
      append(encoder.encode(formatRow32(discLabel, `-Rp. ${formatIDR(bill.discountAmount)}`) + '\n'));
      if (bill.discountReason) {
        append(encoder.encode(`  *${bill.discountReason}\n`));
      }
      append(encoder.encode('--------------------------------\n'));
    }
    append(boldOn);
    append(encoder.encode(formatRow32('TOTAL', `Rp. ${formatIDR(bill.totalAmount)}`) + '\n'));
    append(boldOff);
    append(encoder.encode('--------------------------------\n'));

    append(alignCenter);
    append(encoder.encode('Silakan bayar di kasir.\n'));
    append(boldOn);
    append(encoder.encode('Terima Kasih!\n\n\n\n'));
    append(boldOff);

    await sendEscPosToBluetooth(printData);
    return true;
  } catch (error: any) {
    if (isUserCancellation(error)) return false;
    console.warn('Bluetooth print temporary bill failed, falling back to browser print', error);
    try {
      printTemporaryBillBrowser(bill);
      return true;
    } catch {
      return false;
    }
  }
}
