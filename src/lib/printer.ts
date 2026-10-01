import { Transaction } from '../types';
import { formatIDR } from './format';

export async function printReceipt(transaction: Transaction) {
  if (!('bluetooth' in navigator)) {
    alert('Bluetooth tidak didukung di browser ini. Gunakan Chrome atau Edge.');
    return;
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
    const lf = new Uint8Array([0x0a]);
    
    let printData = new Uint8Array(0);
    const append = (data: Uint8Array) => {
      const newData = new Uint8Array(printData.length + data.length);
      newData.set(printData);
      newData.set(data, printData.length);
      printData = newData;
    };

    append(initCmd);
    append(alignCenter);
    append(encoder.encode('KEDAI CLE AND GEMA\n'));
    append(encoder.encode('Masakan Penuh Cinta\n\n'));
    append(alignLeft);
    
    append(encoder.encode(`Order: ${transaction.orderNumber || '-'}\n`));
    append(encoder.encode(`Tipe : ${transaction.orderType === 'grabfood' ? 'GrabFood' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}\n`));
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
    append(encoder.encode(`TOTAL: Rp. ${formatIDR(transaction.totalAmount).padStart(22)}\n`));
    append(encoder.encode(`METODE: ${transaction.paymentMethod.toUpperCase().padStart(24)}\n`));
    append(encoder.encode('--------------------------------\n'));
    append(alignCenter);
    append(encoder.encode('Terima Kasih!\n\n\n\n'));

    // Send in chunks of 512 bytes
    const chunkSize = 512;
    for (let i = 0; i < printData.length; i += chunkSize) {
      await characteristic.writeValue(printData.slice(i, i + chunkSize));
    }
    
    device.gatt.disconnect();
    return true;
  } catch (error: any) {
    console.error('Print failed:', error);
    if (error.name === 'NotFoundError') {
      // User cancelled
      return false;
    }
    
    if (error.message && error.message.includes('disallowed by permissions policy')) {
      alert('Akses Bluetooth diblokir di tampilan pratinjau ini. Silakan buka aplikasi ini di tab baru (ikon panah ke luar di atas kanan) untuk menggunakan fitur cetak Bluetooth.');
      return false;
    }

    alert(`Gagal mencetak: ${error.message}\n(Pastikan printer menyala, memiliki fitur Bluetooth, dan belum terhubung ke perangkat lain)`);
    return false;
  }
}

export async function printKitchenReceipt(transaction: Transaction) {
  if (!('bluetooth' in navigator)) {
    alert('Bluetooth tidak didukung di browser ini. Gunakan Chrome atau Edge.');
    return;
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
    append(encoder.encode(`Tipe : ${transaction.orderType === 'grabfood' ? 'GrabFood' : transaction.orderType === 'takeaway' ? 'Dibungkus' : 'Makan di Tempat'}\n`));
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
    console.error('Print failed:', error);
    if (error.name === 'NotFoundError') return false;
    
    if (error.message && error.message.includes('disallowed by permissions policy')) {
      alert('Akses Bluetooth diblokir di tampilan pratinjau ini. Silakan buka aplikasi ini di tab baru (ikon panah ke luar di atas kanan) untuk menggunakan fitur cetak Bluetooth.');
      return false;
    }

    alert(`Gagal mencetak: ${error.message}`);
    return false;
  }
}
