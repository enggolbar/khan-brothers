import { Capacitor } from '@capacitor/core';
import { BluetoothSerial, type BluetoothDevice } from '@e-is/capacitor-bluetooth-serial';
import { formatBDT, formatDateTimeBD, type Sale, type Shop } from '../types/pos';

const PRINTER_KEY = 'kbshop.rongta-rp328.bluetooth-address.v1';
const PRINT_WIDTH = 576;
const PIXEL_LIMIT = PRINT_WIDTH - 32;

export function supportsDirectBluetoothPrint(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getSavedPrinterAddress(): string {
  try { return localStorage.getItem(PRINTER_KEY) || ''; } catch { return ''; }
}

export function savePrinterAddress(address: string): void {
  try { localStorage.setItem(PRINTER_KEY, address); } catch { /* Storage may be disabled. */ }
}

export async function findBluetoothPrinters(): Promise<BluetoothDevice[]> {
  await BluetoothSerial.enable();
  const result = await BluetoothSerial.scan();
  return result.devices.filter((device) => /rongta|rp.?328/i.test(device.name || ''))
    .concat(result.devices.filter((device) => !/rongta|rp.?328/i.test(device.name || '')));
}

export async function connectBluetoothPrinter(address: string): Promise<void> {
  await BluetoothSerial.connectInsecure({ address });
  savePrinterAddress(address);
}

type ReceiptLine = { text: string; align?: CanvasTextAlign; bold?: boolean; size?: number; gap?: number };

function makeReceiptLines(sale: Sale, shop: Shop): ReceiptLine[] {
  const lines: ReceiptLine[] = [
    { text: shop.name, align: 'center', bold: true, size: 30, gap: 4 },
    { text: sale.branchName || shop.branchName, align: 'center', size: 20 },
  ];
  if (shop.address) lines.push({ text: shop.address, align: 'center', size: 18 });
  if (shop.phone) lines.push({ text: `Tel: ${shop.phone}`, align: 'center', size: 18 });
  lines.push(
    { text: '--------------------------------', align: 'center', size: 18, gap: 3 },
    { text: `Invoice: ${sale.invoiceNumber}`, bold: true },
    { text: `Date: ${formatDateTimeBD(sale.createdAt || new Date())}` },
    { text: `Cashier: ${sale.cashierName}` },
    { text: `Customer: ${sale.customerName || 'Walk-in Customer'}` },
  );
  if (sale.customerPhone) lines.push({ text: `Phone: ${sale.customerPhone}` });
  lines.push({ text: '--------------------------------', align: 'center', size: 18, gap: 3 });
  for (const item of sale.items) {
    lines.push({ text: item.name, bold: true, gap: 1 });
    lines.push({ text: `${item.qty} x ${formatBDT(item.unitPrice)}     ${formatBDT(item.lineTotal)}`, size: 20 });
    if (item.barcode) lines.push({ text: item.barcode, size: 16 });
  }
  lines.push(
    { text: '--------------------------------', align: 'center', size: 18, gap: 3 },
    { text: `Subtotal: ${formatBDT(sale.subtotal)}`, align: 'right' },
  );
  if (sale.discountAmount > 0) lines.push({ text: `Discount: -${formatBDT(sale.discountAmount)}`, align: 'right' });
  lines.push(
    { text: `NET PAYABLE: ${formatBDT(sale.totalAmount)}`, align: 'right', bold: true, size: 25, gap: 2 },
    { text: `Payment: ${sale.paymentMethod}`, align: 'right' },
    { text: `Paid: ${formatBDT(sale.paidAmount)}`, align: 'right' },
  );
  if (Number(sale.dueAmount || 0) > 0) lines.push({ text: `Balance due: ${formatBDT(Number(sale.dueAmount))}`, align: 'right' });
  if (sale.changeAmount > 0) lines.push({ text: `Change: ${formatBDT(sale.changeAmount)}`, align: 'right' });
  if (sale.paymentRef) lines.push({ text: `Ref: ${sale.paymentRef}` });
  if (shop.receiptFooter) lines.push({ text: shop.receiptFooter, align: 'center', size: 18, gap: 5 });
  lines.push({ text: 'Thank you for shopping with us', align: 'center', size: 19, gap: 5 });
  return lines;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const result: string[] = [];
  let line = '';
  for (const word of words.length ? words : ['']) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; continue; }
    if (line) result.push(line);
    line = '';
    for (const char of Array.from(word)) {
      const part = line + char;
      if (line && ctx.measureText(part).width > maxWidth) { result.push(line); line = char; }
      else line = part;
    }
  }
  if (line) result.push(line);
  return result;
}

function createEscPosRaster(sale: Sale, shop: Shop): number[] {
  const canvas = document.createElement('canvas');
  canvas.width = PRINT_WIDTH;
  canvas.height = 12000;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('এই ডিভাইসে রিসিট তৈরি করা যায়নি।');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  let y = 18;
  const rendered: Array<{ line: ReceiptLine; parts: string[] }> = [];
  for (const line of makeReceiptLines(sale, shop)) {
    const size = line.size || 22;
    ctx.font = `${line.bold ? '700' : '400'} ${size}px "Noto Sans Bengali", "Noto Sans", Arial, sans-serif`;
    rendered.push({ line, parts: wrapText(ctx, line.text, PIXEL_LIMIT) });
    y += (line.gap || 0) + (size + 8) * rendered[rendered.length - 1].parts.length;
  }
  const contentHeight = Math.min(y + 32, canvas.height);
  y = 18;
  for (const { line, parts } of rendered) {
    const size = line.size || 22;
    ctx.font = `${line.bold ? '700' : '400'} ${size}px "Noto Sans Bengali", "Noto Sans", Arial, sans-serif`;
    ctx.textAlign = line.align || 'left';
    for (const part of parts) {
      const x = line.align === 'center' ? PRINT_WIDTH / 2 : line.align === 'right' ? PRINT_WIDTH - 16 : 16;
      ctx.fillText(part, x, y, PIXEL_LIMIT);
      y += size + 8;
    }
    y += line.gap || 0;
  }
  const image = ctx.getImageData(0, 0, PRINT_WIDTH, contentHeight);
  const bytesPerRow = PRINT_WIDTH / 8;
  const raster: number[] = [];
  for (let row = 0; row < contentHeight; row++) {
    for (let byte = 0; byte < bytesPerRow; byte++) {
      let packed = 0;
      for (let bit = 0; bit < 8; bit++) {
        const pixel = (row * PRINT_WIDTH + byte * 8 + bit) * 4;
        const luminance = image.data[pixel] * 0.299 + image.data[pixel + 1] * 0.587 + image.data[pixel + 2] * 0.114;
        if (luminance < 160) packed |= 0x80 >> bit;
      }
      raster.push(packed);
    }
  }
  const rowBytes = [bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff];
  const commands = [0x1b, 0x40, 0x1b, 0x61, 0x00];
  const chunkRows = 128;
  for (let top = 0; top < contentHeight; top += chunkRows) {
    const rowCount = Math.min(chunkRows, contentHeight - top);
    commands.push(0x1d, 0x76, 0x30, 0x00, ...rowBytes, rowCount & 0xff, (rowCount >> 8) & 0xff);
    const start = top * bytesPerRow;
    commands.push(...raster.slice(start, start + rowCount * bytesPerRow));
  }
  commands.push(0x1b, 0x64, 0x04, 0x1d, 0x56, 0x00);
  return commands;
}

export async function printReceiptDirect(address: string, sale: Sale, shop: Shop): Promise<void> {
  if (!supportsDirectBluetoothPrint()) throw new Error('সরাসরি Bluetooth প্রিন্টের জন্য POS-এর Android app ব্যবহার করুন।');
  const connection = await BluetoothSerial.isConnected({ address });
  if (!connection.connected) await BluetoothSerial.connectInsecure({ address });
  await BluetoothSerial.write({ address, value: createEscPosRaster(sale, shop) });
}
