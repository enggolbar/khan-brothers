import React, { useState } from 'react';
import { Check, Copy, Printer, X } from 'lucide-react';
import type { BluetoothDevice } from '@e-is/capacitor-bluetooth-serial';
import {
  connectBluetoothPrinter,
  findBluetoothPrinters,
  getSavedPrinterAddress,
  printReceiptDirect,
  supportsDirectBluetoothPrint,
} from '../services/bluetoothReceiptPrinter';
import {
  PAYMENT_METHODS,
  type Sale,
  type Shop,
  formatBDT,
  formatDateTimeBD,
} from '../types/pos';

interface ReceiptModalProps {
  sale: Sale;
  shop: Shop;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ sale, shop, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [printTypeOpen, setPrintTypeOpen] = useState(false);
  const [bluetoothSetupOpen, setBluetoothSetupOpen] = useState(false);
  const [printerDevices, setPrinterDevices] = useState<BluetoothDevice[]>([]);
  const [printerBusy, setPrinterBusy] = useState(false);
  const [printerError, setPrinterError] = useState('');
  const paymentLabel =
    PAYMENT_METHODS.find((m) => m.id === sale.paymentMethod)?.label || sale.paymentMethod;

  const scanBluetoothPrinters = async () => {
    setPrinterBusy(true);
    setPrinterError('');
    try {
      setPrinterDevices(await findBluetoothPrinters());
      setBluetoothSetupOpen(true);
    } catch (error) {
      setPrinterError(error instanceof Error ? error.message : 'Bluetooth device খুঁজে পাওয়া যায়নি।');
    } finally {
      setPrinterBusy(false);
    }
  };

  const printOverBluetooth = async (address: string) => {
    setPrinterBusy(true);
    setPrinterError('');
    try {
      await connectBluetoothPrinter(address);
      await printReceiptDirect(address, sale, shop);
      setBluetoothSetupOpen(false);
      setPrintTypeOpen(false);
    } catch (error) {
      setPrinterError(error instanceof Error ? error.message : 'Bluetooth প্রিন্ট ব্যর্থ হয়েছে।');
    } finally {
      setPrinterBusy(false);
    }
  };

  const handleDirectPrint = async () => {
    const savedAddress = getSavedPrinterAddress();
    if (!savedAddress) {
      await scanBluetoothPrinters();
      return;
    }
    setPrinterBusy(true);
    setPrinterError('');
    try {
      await printReceiptDirect(savedAddress, sale, shop);
      setPrintTypeOpen(false);
    } catch (error) {
      setPrinterError(error instanceof Error ? error.message : 'প্রিন্টার সংযোগ করা যায়নি।');
      await scanBluetoothPrinters();
    } finally {
      setPrinterBusy(false);
    }
  };

  const handlePrintInvoice = () => {
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
    const money = (value: number) => formatBDT(value).replace(/^৳\s*/, '৳ ');
    const rows = sale.items.map((item, index) => `<tr><td>${index + 1}</td><td><strong>${escapeHtml(item.name)}</strong>${item.barcode ? `<small>${escapeHtml(item.barcode)}</small>` : ''}</td><td class="center">${escapeHtml(item.unit)}</td><td class="num">${item.qty}</td><td class="num">${money(item.unitPrice)}</td><td class="num">${money(item.lineTotal)}</td></tr>`).join('');
    const dueAmount = Number(sale.dueAmount || 0);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(sale.invoiceNumber)}</title><style>
      @page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#172033;font:12px Arial,sans-serif}.sheet{min-height:269mm;position:relative;padding:5mm 7mm 8mm}.rule{height:5px;background:#1457e8;margin:-5mm -7mm 18px}.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #dbe3ef;padding-bottom:16px}.brand{display:flex;align-items:center;gap:12px}.brand img{width:58px;height:58px;object-fit:contain}.brand h1{font-size:21px;margin:0 0 5px;color:#143c8c}.muted{color:#64748b;line-height:1.55}.title{text-align:right}.title h2{font-size:26px;color:#1457e8;margin:0 0 8px;text-transform:uppercase}.title b{font-family:monospace}.meta{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:18px 0}.box{border:1px solid #dbe3ef;border-top:3px solid #2563eb;border-radius:7px;background:#f8fafc;padding:12px;line-height:1.7}.box h3{font-size:10px;letter-spacing:.08em;color:#2563eb;margin:0 0 6px}.box .row{display:flex;justify-content:space-between;gap:12px}.box .row span:last-child{text-align:right}table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#111a30;color:white;font-size:10px;text-transform:uppercase;padding:10px 8px;text-align:left}td{padding:10px 8px;border-bottom:1px solid #dbe3ef}td small{display:block;color:#64748b;margin-top:4px}.center{text-align:center}.num{text-align:right;font-variant-numeric:tabular-nums}.totals{width:300px;margin:18px 0 0 auto;border:1px solid #dbe3ef;border-radius:7px;overflow:hidden}.totals div{display:flex;justify-content:space-between;padding:9px 12px;border-bottom:1px solid #e2e8f0}.totals .grand{background:#111a30;color:white;font-weight:bold;font-size:15px;border:0}.notes{margin-top:18px;padding:12px;border:1px solid #dbe3ef;border-radius:7px;background:#f8fafc}.sign{display:flex;justify-content:space-between;align-items:end;margin:58px 24px 0}.sign div{width:190px;text-align:center;border-top:1px solid #94a3b8;padding-top:8px;color:#475569}.foot{position:absolute;bottom:0;left:7mm;right:7mm;border-top:1px solid #dbe3ef;padding-top:8px;text-align:center;color:#64748b;font-size:10px}@media print{.sheet{break-inside:avoid}}
    </style></head><body><main class="sheet"><div class="rule"></div><header class="head"><div class="brand"><img src="${window.location.origin}/assets/aistudio/M_S_Khan_Brothers_Gold-Blue_Badge_cceec1db.png" alt=""><div><h1>${escapeHtml(shop.name)}</h1><div class="muted">${escapeHtml(sale.branchName || shop.branchName)}${shop.address ? `<br>${escapeHtml(shop.address)}` : ''}${shop.phone ? `<br>Tel: ${escapeHtml(shop.phone)}` : ''}</div></div></div><div class="title"><h2>Invoice</h2><b>${escapeHtml(sale.invoiceNumber)}</b><div class="muted">${escapeHtml(formatDateTimeBD(sale.createdAt))}</div></div></header><section class="meta"><div class="box"><h3>BILL TO</h3><strong>${escapeHtml(sale.customerName || 'Walk-in Customer')}</strong>${sale.customerPhone ? `<br>${escapeHtml(sale.customerPhone)}` : ''}</div><div class="box"><h3>TRANSACTION DETAILS</h3><div class="row"><span>Invoice No.</span><b>${escapeHtml(sale.invoiceNumber)}</b></div><div class="row"><span>Cashier</span><span>${escapeHtml(sale.cashierName)}</span></div><div class="row"><span>Payment</span><span>${escapeHtml(paymentLabel)}</span></div>${sale.paymentRef ? `<div class="row"><span>Reference</span><span>${escapeHtml(sale.paymentRef)}</span></div>` : ''}</div></section><table><thead><tr><th>#</th><th>Description</th><th>Unit</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table><section class="totals"><div><span>Subtotal</span><b>${money(sale.subtotal)}</b></div>${sale.discountAmount > 0 ? `<div><span>Discount</span><b>− ${money(sale.discountAmount)}</b></div>` : ''}<div class="grand"><span>NET PAYABLE</span><b>${money(sale.totalAmount)}</b></div><div><span>Amount Paid</span><b>${money(sale.paidAmount)}</b></div>${dueAmount > 0 ? `<div><span>Balance Due</span><b>${money(dueAmount)}</b></div>` : ''}${sale.changeAmount > 0 ? `<div><span>Change</span><b>${money(sale.changeAmount)}</b></div>` : ''}</section>${shop.receiptFooter ? `<section class="notes"><strong>Notes</strong><br>${escapeHtml(shop.receiptFooter)}</section>` : ''}<section class="sign"><div>Authorized Signature</div><div>Received By</div></section><footer class="foot">${escapeHtml(shop.name)} · ${escapeHtml(sale.branchName || shop.branchName)} · ${escapeHtml(sale.invoiceNumber)}</footer></main><script>window.onload=()=>window.print()</script></body></html>`;
    const win = window.open('', '_blank');
    if (!win) { window.alert('Allow pop-ups to print or save the invoice as PDF.'); return; }
    win.document.write(html);
    win.document.close();
  };

  const handlePrintThermal = () => {
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
    const money = (value: number) => formatBDT(value);
    const rows = sale.items.map((item) => `<div class="item"><div class="name">${escapeHtml(item.name)}</div><div class="detail"><span>${item.qty} × ${money(item.unitPrice)}</span><span>${money(item.lineTotal)}</span></div>${item.barcode ? `<div class="muted">${escapeHtml(item.barcode)}</div>` : ''}</div>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(sale.invoiceNumber)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap" rel="stylesheet"><style>
      @page{size:80mm 200mm;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}html,body{width:80mm;min-width:80mm;margin:0;padding:0;background:#fff}body{width:72mm;min-width:72mm;margin:0 auto;padding:2mm 0 3mm;color:#000;font:10pt/1.35 "Noto Sans Bengali",Arial,sans-serif}.center{text-align:center}.logo{width:38px;height:38px;object-fit:contain;margin:0 auto 1mm}.shop{font-size:12pt;font-weight:700;text-transform:uppercase}.muted{color:#111;font-size:9pt;margin-top:1mm}.rule{border:0;border-top:0.25mm solid #000;margin:2mm 0}.row,.detail{display:flex;justify-content:space-between;gap:2mm;margin:1.2mm 0}.row>*:last-child,.detail>*:last-child{text-align:right}.item{padding:1.5mm 0;border-bottom:0.2mm solid #333}.name{font-weight:700;overflow-wrap:anywhere}.detail{font-size:9.5pt}.total{font-weight:700;font-size:12pt}.barcode{font-family:Arial,sans-serif;letter-spacing:1px;font-size:9pt;margin-top:1.5mm;word-break:break-all}@media print{html,body{width:80mm;min-width:80mm;margin:0;padding:0}body{width:72mm;min-width:72mm;padding-bottom:3mm}}
      </style></head><body><header class="center"><img class="logo" src="${window.location.origin}/assets/aistudio/M_S_Khan_Brothers_Gold-Blue_Badge_cceec1db.png"><div class="shop">${escapeHtml(shop.name)}</div><div class="muted">${escapeHtml(sale.branchName || shop.branchName)}</div>${shop.address ? `<div class="muted">${escapeHtml(shop.address)}</div>` : ''}${shop.phone ? `<div class="muted">Tel: ${escapeHtml(shop.phone)}</div>` : ''}</header><hr class="rule"><div class="row"><b>Invoice</b><b>${escapeHtml(sale.invoiceNumber)}</b></div><div class="row"><span>Date &amp; time</span><span>${escapeHtml(formatDateTimeBD(sale.createdAt || new Date()))}</span></div><div class="row"><span>Cashier</span><span>${escapeHtml(sale.cashierName)}</span></div><div class="row"><span>Customer</span><span>${escapeHtml(sale.customerName || 'Walk-in Customer')}</span></div>${sale.customerPhone ? `<div class="row"><span>Phone</span><span>${escapeHtml(sale.customerPhone)}</span></div>` : ''}<hr class="rule">${rows}<hr class="rule"><div class="row"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>${sale.discountAmount > 0 ? `<div class="row"><span>Discount</span><span>− ${money(sale.discountAmount)}</span></div>` : ''}<div class="row total"><span>NET PAYABLE</span><span>${money(sale.totalAmount)}</span></div><div class="row"><span>Payment</span><span>${escapeHtml(paymentLabel)}</span></div><div class="row"><span>Amount paid</span><span>${money(sale.paidAmount)}</span></div>${Number(sale.dueAmount || 0) > 0 ? `<div class="row"><span>Balance due</span><span>${money(Number(sale.dueAmount))}</span></div>` : ''}${sale.changeAmount > 0 ? `<div class="row"><span>Change</span><span>${money(sale.changeAmount)}</span></div>` : ''}${sale.paymentRef ? `<div class="row"><span>Reference</span><span>${escapeHtml(sale.paymentRef)}</span></div>` : ''}${shop.receiptFooter ? `<hr class="rule"><div class="center">${escapeHtml(shop.receiptFooter)}</div>` : ''}<hr class="rule"><footer class="center muted">Thank you for shopping with us<div class="barcode">${escapeHtml(sale.invoiceNumber)}</div></footer><script>window.onload=async()=>{await document.fonts.ready;window.focus();window.print()}</script></body></html>`;
    const win = window.open('', '_blank');
    if (!win) { window.alert('Allow pop-ups to print the thermal receipt.'); return; }
    win.document.write(html);
    win.document.close();
    let printed = false;
    const printWhenReady = async () => {
      if (printed || win.closed) return;
      printed = true;
      await win.document.fonts?.ready;
      await Promise.all(Array.from(win.document.images).map((image) => image.decode().catch(() => undefined)));
      const pageHeightMm = Math.max(70, Math.ceil((win.document.body.scrollHeight + 12) * 25.4 / 96));
      const pageRule = win.document.createElement('style');
      pageRule.media = 'print';
      pageRule.textContent = `@page{size:80mm ${pageHeightMm}mm;margin:0}`;
      win.document.head.appendChild(pageRule);
      win.focus();
      win.onafterprint = () => win.close();
      win.print();
    };
    win.onload = () => { void printWhenReady(); };
    window.setTimeout(() => { if (!win.closed) void printWhenReady(); }, 800);
  };

  const handleCopySummary = async () => {
    const lines = [
      `${shop.name} (${sale.branchName})`,
      `Invoice: ${sale.invoiceNumber}`,
      `Date: ${formatDateTimeBD(sale.createdAt || new Date())}`,
      `Customer: ${sale.customerName}${sale.customerPhone ? ` (${sale.customerPhone})` : ''}`,
      '---',
      ...sale.items.map(
        (item) => `${item.name} x${item.qty} = ${formatBDT(item.lineTotal)}`
      ),
      '---',
      `Subtotal: ${formatBDT(sale.subtotal)}`,
      sale.discountAmount > 0 ? `Discount: -${formatBDT(sale.discountAmount)}` : '',
      `Grand Total: ${formatBDT(sale.totalAmount)}`,
      `Paid (${paymentLabel}): ${formatBDT(sale.paidAmount)}`,
      Number(sale.dueAmount || 0) > 0
        ? `Due / Baki Added: ${formatBDT(Number(sale.dueAmount || 0))}`
        : '',
      sale.changeAmount > 0 ? `Change: ${formatBDT(sale.changeAmount)}` : '',
      sale.paymentRef ? `Ref/TrxID: ${sale.paymentRef}` : '',
      shop.receiptFooter,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="POS Receipt Preview"
    >
      <div className="bg-white w-full sm:max-w-md max-h-[92vh] rounded-t-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Invoice
            </h2>
            <p className="text-xs text-slate-500 font-mono">{sale.invoiceNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable A4 invoice sheet */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
          <div
            id="thermal-receipt-sheet"
            className="mx-auto w-full max-w-[80mm] min-h-0 bg-white border border-slate-200 rounded-lg p-[5mm] font-mono text-xs text-slate-900 space-y-3 shadow-sm"
          >
            <div className="text-center space-y-1 border-b border-dashed border-slate-300 pb-3">
              <img
                src="/assets/aistudio/M_S_Khan_Brothers_Gold-Blue_Badge_cceec1db.png"
                alt="M/S Khan Brothers Logo"
                className="w-12 h-12 rounded-full mx-auto object-contain mb-1"
              />
              <p className="text-[13px] font-bold tracking-tight uppercase">{shop.name}</p>
              <p className="text-[11px] font-bold tracking-widest">SALES INVOICE</p>
              <p className="text-[11px] text-slate-700">{sale.branchName}</p>
              {shop.address && <p className="text-[11px] text-slate-600">{shop.address}</p>}
              {shop.phone && <p className="text-[11px] text-slate-600">Tel: {shop.phone}</p>}
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3">
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice:</span>
                <span className="font-semibold">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span>{formatDateTimeBD(sale.createdAt || new Date())}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cashier:</span>
                <span>{sale.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="truncate max-w-[180px] text-right">{sale.customerName}</span>
              </div>
              {sale.customerPhone && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Phone:</span>
                  <span>{sale.customerPhone}</span>
                </div>
              )}
              {sale.status !== 'completed' && (
                <div className="flex justify-between pt-1 font-bold text-red-700">
                  <span>Status:</span>
                  <span className="uppercase">{sale.status}</span>
                </div>
              )}
            </div>

            {/* Line Items */}
            <div className="border-b border-dashed border-slate-300 pb-3">
              <div className="grid grid-cols-12 text-[10px] font-semibold text-slate-500 pb-1.5 border-b border-slate-200">
                <span className="col-span-6">Item</span>
                <span className="col-span-2 text-right">Qty</span>
                <span className="col-span-4 text-right">Amount</span>
              </div>
              <div className="divide-y divide-slate-100">
                {sale.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="py-1.5">
                    <div className="grid grid-cols-12 items-start gap-1">
                      <span className="col-span-6 leading-snug break-words">{item.name}</span>
                      <span className="col-span-2 text-right tabular-nums">{item.qty}</span>
                      <span className="col-span-4 text-right tabular-nums font-medium">
                        {item.lineTotal.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      @ {formatBDT(item.unitPrice)}/{item.unit}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal ({sale.itemCount} items)</span>
                <span>{formatBDT(sale.subtotal)}</span>
              </div>
              {sale.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount</span>
                  <span>-{formatBDT(sale.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-slate-200">
                <span>NET PAYABLE</span>
                <span>{formatBDT(sale.totalAmount)}</span>
              </div>
            </div>

            {/* Payment Details */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Payment Mode</span>
                <span className="font-semibold">{paymentLabel}</span>
              </div>
              {sale.paymentRef && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Ref / TrxID</span>
                  <span className="font-semibold">{sale.paymentRef}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Amount Paid</span>
                <span>{formatBDT(sale.paidAmount)}</span>
              </div>
              {Number(sale.dueAmount || 0) > 0 && (
                <div className="flex justify-between font-bold text-red-700">
                  <span>Due / Baki Added</span>
                  <span>{formatBDT(Number(sale.dueAmount || 0))}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Change Due</span>
                <span>{formatBDT(sale.changeAmount)}</span>
              </div>
            </div>

            {/* Footer & Barcode representation */}
            <div className="text-center space-y-2 pt-1">
              {shop.receiptFooter && (
                <p className="text-[10px] text-slate-600 leading-relaxed">{shop.receiptFooter}</p>
              )}
              <div className="pt-1">
                <div
                  className="mx-auto h-7 w-44"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, #0f172a 0 2px, transparent 2px 4px, #0f172a 4px 5px, transparent 5px 8px, #0f172a 8px 11px, transparent 11px 13px)',
                  }}
                />
                <p className="mt-1 text-[10px] tracking-widest text-slate-600">
                  {sale.invoiceNumber}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-white flex items-center gap-3 pb-safe">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPrintTypeOpen(true)}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>
      {printTypeOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Select print type">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">প্রিন্টের ধরন নির্বাচন করুন</h3>
                <p className="mt-1 text-xs text-slate-500">A4 ইনভয়েস অথবা থার্মাল POS রিসিট প্রিন্ট করুন।</p>
              </div>
              <button type="button" onClick={() => setPrintTypeOpen(false)} aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            {bluetoothSetupOpen ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">Bluetooth চালু রাখুন এবং RP328-কে ফোনের Bluetooth settings থেকে pair করুন। এরপর নিচে printer বেছে নিন।</p>
                <button type="button" disabled={printerBusy} onClick={() => void scanBluetoothPrinters()} className="w-full min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  {printerBusy ? 'খোঁজা হচ্ছে…' : 'Bluetooth printer খুঁজুন'}
                </button>
                {printerError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{printerError}</p>}
                {printerDevices.length > 0 && <div className="max-h-52 space-y-2 overflow-y-auto">{printerDevices.map((device) => <button type="button" key={device.address || device.id} disabled={printerBusy} onClick={() => void printOverBluetooth(device.address || device.id)} className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-3 text-left hover:border-emerald-600 hover:bg-emerald-50 disabled:opacity-50"><span><span className="block text-sm font-semibold text-slate-900">{device.name || 'Bluetooth printer'}</span><span className="mt-1 block text-[11px] text-slate-500">{device.address || device.id}</span></span><Printer className="h-4 w-4 text-emerald-700" /></button>)}</div>}
                <button type="button" onClick={() => { setBluetoothSetupOpen(false); setPrinterError(''); }} className="w-full rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">পেছনে যান</button>
              </div>
            ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => { setPrintTypeOpen(false); handlePrintInvoice(); }} className="flex min-h-20 flex-col items-start justify-center rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-emerald-600 hover:bg-emerald-50">
                <span className="text-sm font-semibold text-slate-900">A4 Invoice</span><span className="mt-1 text-xs text-slate-500">পূর্ণাঙ্গ ইনভয়েস / PDF</span>
              </button>
              <button type="button" onClick={() => { setPrintTypeOpen(false); handlePrintThermal(); }} className="flex min-h-20 flex-col items-start justify-center rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-emerald-600 hover:bg-emerald-50">
                <span className="text-sm font-semibold text-slate-900">Thermal POS Receipt</span><span className="mt-1 text-xs text-slate-500">80mm থার্মাল প্রিন্টার</span>
              </button>
              <button type="button" disabled={!supportsDirectBluetoothPrint() || printerBusy} onClick={() => void handleDirectPrint()} className="sm:col-span-2 flex min-h-16 flex-col items-start justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-left hover:border-emerald-600 disabled:cursor-not-allowed disabled:opacity-60">
                <span className="text-sm font-semibold text-emerald-900">{printerBusy ? 'Bluetooth printer-এ পাঠানো হচ্ছে…' : 'সরাসরি Bluetooth-এ প্রিন্ট'}</span>
                <span className="mt-1 text-xs text-emerald-800">{supportsDirectBluetoothPrint() ? 'Android POS app থেকে RP328-এ 80mm রিসিট পাঠান' : 'সরাসরি প্রিন্টের জন্য Android POS app লাগবে; মোবাইল browser SPP printer-এ সংযোগ করতে পারে না'}</span>
              </button>
              {printerError && <p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-xs text-red-700">{printerError}</p>}
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
