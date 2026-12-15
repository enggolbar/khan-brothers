import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from '../mysqlDataStore';
import { db, handleDataError, OperationType } from '../dataClient';
import {
  type Customer,
  type ExpensePaymentMethod,
  type LedgerPaymentMethod,
  type LedgerEntry,
  type LoanActivity,
  type Product,
  type PurchaseItem,
  type PurchaseOrder,
  type Shift,
  type SrOrder,
  type SrOrderItem,
  type SrOrderPaymentMethod,
  type StaffRole,
  type Supplier,
  sanitizeStr,
  recordedQuantityInPrimaryUnits,
} from '../types/pos';

function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function mapSrMethodToLedger(method: SrOrderPaymentMethod): LedgerPaymentMethod {
  if (method === 'cash' || method === 'bkash' || method === 'nagad' || method === 'credit') {
    return method;
  }
  return 'bank';
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------
export interface SupplierInput {
  name: string;
  company: string;
  phone: string;
  address: string;
  category: string;
}

export async function upsertSupplier(
  shopId: string,
  ownerId: string,
  input: SupplierInput,
  existingId?: string
): Promise<string> {
  const supplierId = existingId || createSafeId('sup');
  const path = `shops/${shopId}/suppliers/${supplierId}`;
  const ref = doc(db, 'shops', shopId, 'suppliers', supplierId);

  const clean = {
    name: sanitizeStr(input.name, 100) || 'Supplier',
    company: sanitizeStr(input.company, 100),
    phone: sanitizeStr(input.phone, 25) || '01700-000000',
    address: sanitizeStr(input.address, 200),
    category: sanitizeStr(input.category, 50) || 'Groceries',
  };

  try {
    if (existingId) {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        shopId,
        ownerId,
        ...clean,
        totalPurchased: 0,
        balanceDue: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return supplierId;
  } catch (error) {
    handleDataError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function settleSupplierBalance(
  shopId: string,
  supplier: Supplier,
  paymentAmount: number,
  paymentMethod: LedgerPaymentMethod = 'cash',
  reference = '',
  notes = ''
): Promise<void> {
  const safePay = Number(Math.max(0, paymentAmount).toFixed(2));
  if (safePay <= 0) return;

  const path = `shops/${shopId}/suppliers/${supplier.id}`;
  const nextDue = Number(Math.max(0, supplier.balanceDue - safePay).toFixed(2));
  const batch = writeBatch(db);

  batch.update(doc(db, 'shops', shopId, 'suppliers', supplier.id), {
    balanceDue: nextDue,
    updatedAt: serverTimestamp(),
  });

  const entryId = createSafeId('led');
  batch.set(doc(db, 'shops', shopId, 'ledgerEntries', entryId), {
    shopId,
    ownerId: supplier.ownerId,
    partyType: 'supplier',
    partyId: supplier.id,
    partyName: sanitizeStr(supplier.company || supplier.name, 100),
    entryType: 'supplier_payment',
    amount: safePay,
    paymentMethod: paymentMethod === 'credit' ? 'cash' : paymentMethod,
    reference: sanitizeStr(reference || `PAY-${Date.now().toString().slice(-5)}`, 60),
    notes: sanitizeStr(notes || 'Supplier due payment', 200),
    entryDate: new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

export async function addManualSupplierDue(
  shopId: string,
  supplier: Supplier,
  amount: number,
  reference = '',
  notes = ''
): Promise<void> {
  const safeAmt = Number(Math.max(0, amount).toFixed(2));
  if (safeAmt <= 0) return;

  const path = `shops/${shopId}/suppliers/${supplier.id}`;
  const batch = writeBatch(db);

  batch.update(doc(db, 'shops', shopId, 'suppliers', supplier.id), {
    balanceDue: Number((supplier.balanceDue + safeAmt).toFixed(2)),
    updatedAt: serverTimestamp(),
  });

  const entryId = createSafeId('led');
  batch.set(doc(db, 'shops', shopId, 'ledgerEntries', entryId), {
    shopId,
    ownerId: supplier.ownerId,
    partyType: 'supplier',
    partyId: supplier.id,
    partyName: sanitizeStr(supplier.company || supplier.name, 100),
    entryType: 'opening_due',
    amount: safeAmt,
    paymentMethod: 'credit',
    reference: sanitizeStr(reference || 'OPEN-DUE', 60),
    notes: sanitizeStr(notes || 'Opening / previous supplier due balance', 200),
    entryDate: new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupplier(shopId: string, supplierId: string): Promise<void> {
  const path = `shops/${shopId}/suppliers/${supplierId}`;
  try {
    await deleteDoc(doc(db, 'shops', shopId, 'suppliers', supplierId));
  } catch (error) {
    handleDataError(error, OperationType.DELETE, path);
  }
}

export async function seedBangladeshSuppliers(shopId: string, ownerId: string): Promise<void> {
  const starters: SupplierInput[] = [
    {
      name: 'Kamrul Islam',
      company: 'ACI Logistics & Consumer Distribution',
      phone: '01711-204501',
      address: 'Khatunganj & Chittagong Depot',
      category: 'Groceries',
    },
    {
      name: 'Sajjad Hossain',
      company: 'City Group Edible Oil & Flour Depot',
      phone: '01819-334910',
      address: 'Chaktai Wholesale Market, Chattogram',
      category: 'Oil & Spices',
    },
    {
      name: 'Mahfuzur Rahman',
      company: 'PRAN-RFL Dairy & Beverages Hub',
      phone: '01911-885420',
      address: 'Rangamati Regional Distribution Point',
      category: 'Beverages',
    },
  ];
  const batch = writeBatch(db);
  for (const s of starters) {
    const id = createSafeId('sup');
    batch.set(doc(db, 'shops', shopId, 'suppliers', id), {
      shopId,
      ownerId,
      ...s,
      totalPurchased: 0,
      balanceDue: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.WRITE, `shops/${shopId}/suppliers`);
  }
}

// ---------------------------------------------------------------------------
// Purchase Orders (Atomic Stock Receive & Supplier Ledger Sync)
// ---------------------------------------------------------------------------
export interface CreatePurchaseInput {
  supplier: Supplier;
  branchName: string;
  items: PurchaseItem[];
  notes: string;
}

export async function createPurchaseOrder(
  shopId: string,
  ownerId: string,
  input: CreatePurchaseInput
): Promise<string> {
  const boundedItems = input.items.slice(0, 50);
  if (boundedItems.length === 0) {
    throw new Error('Purchase order requires at least one product line.');
  }

  const poId = createSafeId('po');
  const poNumber = `PO-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
  const itemCount = boundedItems.reduce((sum, i) => sum + i.qty, 0);
  const totalCost = Number(boundedItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2));
  const supplierLabel = sanitizeStr(input.supplier.company || input.supplier.name, 100);

  const batch = writeBatch(db);
  const poRef = doc(db, 'shops', shopId, 'purchases', poId);

  batch.set(poRef, {
    shopId,
    ownerId,
    poNumber,
    supplierId: input.supplier.id,
    supplierName: supplierLabel,
    branchName: sanitizeStr(input.branchName, 80) || 'Main Branch',
    items: boundedItems.map((item) => ({ ...item, receivedQty: 0 })),
    itemCount,
    totalCost,
    paidAmount: 0,
    status: 'ordered',
    notes: sanitizeStr(input.notes, 200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return poId;
  } catch (error) {
    handleDataError(error, OperationType.WRITE, `shops/${shopId}/purchases/${poId}`);
  }
}

export async function receivePurchaseOrder(
  shopId: string,
  po: PurchaseOrder,
  receiveQuantities: Record<string, number>,
  productsMap: Map<string, Product>,
  supplier: Supplier | null
): Promise<void> {
  const receivedItems = po.items.map((item) => {
    const alreadyReceived = Math.max(0, Number(item.receivedQty) || 0);
    const remaining = Math.max(0, item.qty - alreadyReceived);
    const quantity = Math.min(remaining, Math.max(0, Math.floor(Number(receiveQuantities[item.productId]) || 0)));
    return { ...item, alreadyReceived, quantity };
  });
  const receivedNow = receivedItems.filter((item) => item.quantity > 0);
  if (receivedNow.length === 0) throw new Error('Enter at least one quantity to receive.');
  const receivedValue = Number(receivedNow.reduce((sum, item) => sum + item.quantity * item.unitCost, 0).toFixed(2));
  const nextReceivedCost = Number(((po.receivedCost || 0) + receivedValue).toFixed(2));
  const nextItems = po.items.map((item) => {
    const received = receivedItems.find((candidate) => candidate.productId === item.productId);
    return { ...item, receivedQty: (received?.alreadyReceived || 0) + (received?.quantity || 0) };
  });
  const allReceived = nextItems.every((item) => (item.receivedQty || 0) >= item.qty);
  const batch = writeBatch(db);
  const poRef = doc(db, 'shops', shopId, 'purchases', po.id);

  batch.update(poRef, {
    status: allReceived ? 'received' : 'partially_received',
    items: nextItems,
    receivedCost: nextReceivedCost,
    receivedItemCount: nextItems.reduce((sum, item) => sum + (item.receivedQty || 0), 0),
    updatedAt: serverTimestamp(),
  });

  const receivedByProduct = new Map<string, { quantity: number; value: number }>();
  for (const item of receivedNow) {
    const current = receivedByProduct.get(item.productId) || { quantity: 0, value: 0 };
    receivedByProduct.set(item.productId, {
      quantity: current.quantity + item.quantity,
      value: current.value + item.quantity * item.unitCost,
    });
  }
  for (const [productId, received] of receivedByProduct) {
    const existing = productsMap.get(productId);
    if (!existing) continue;
    const nextStock = existing.stock + received.quantity;
    const currentValue = existing.stock * existing.costPrice;
    const nextCost = nextStock > 0 ? (currentValue + received.value) / nextStock : existing.costPrice;
    batch.update(doc(db, 'shops', shopId, 'products', existing.id), {
      stock: Math.min(10000000, Number(nextStock.toFixed(4))),
      costPrice: Math.min(10000000, Math.max(0, Number(nextCost.toFixed(4)))),
      updatedAt: serverTimestamp(),
    });
  }

  if (supplier) {
    const supRef = doc(db, 'shops', shopId, 'suppliers', supplier.id);
    batch.update(supRef, {
      totalPurchased: Number((supplier.totalPurchased + receivedValue).toFixed(2)),
      balanceDue: Number((supplier.balanceDue + receivedValue).toFixed(2)),
      updatedAt: serverTimestamp(),
    });

    const today = new Date().toISOString().slice(0, 10);
    const supplierLabel = sanitizeStr(supplier.company || supplier.name, 100);
    if (receivedValue > 0) {
      batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
        shopId,
        ownerId: supplier.ownerId,
        partyType: 'supplier',
        partyId: supplier.id,
        partyName: supplierLabel,
        entryType: 'purchase_due',
        amount: receivedValue,
        paymentMethod: 'credit',
        reference: po.poNumber,
        notes: `Received ${receivedNow.reduce((sum, item) => sum + item.quantity, 0)} units for PO ${po.poNumber}`,
        entryDate: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, `shops/${shopId}/purchases/${po.id}`);
  }
}

export async function cancelPurchaseOrder(shopId: string, po: PurchaseOrder): Promise<void> {
  const path = `shops/${shopId}/purchases/${po.id}`;
  try {
    await updateDoc(doc(db, 'shops', shopId, 'purchases', po.id), {
      status: 'cancelled',
      paidAmount: po.paidAmount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLedgerEntry(
  shopId: string,
  entry: LedgerEntry,
  customer: Customer | null,
  supplier: Supplier | null
): Promise<void> {
  const path = `shops/${shopId}/ledgerEntries/${entry.id}`;
  try {
    const batch = writeBatch(db);
    const isPayment = entry.entryType === 'customer_collection' || entry.entryType === 'supplier_payment' || entry.entryType === 'sr_return';
    const delta = isPayment ? entry.amount : -entry.amount;
    if (entry.partyType === 'customer' && customer) {
      batch.update(doc(db, 'shops', shopId, 'customers', customer.id), {
        balanceDue: Number(Math.max(0, Number(customer.balanceDue || 0) + delta).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    } else if (entry.partyType === 'supplier' && supplier) {
      batch.update(doc(db, 'shops', shopId, 'suppliers', supplier.id), {
        balanceDue: Number(Math.max(0, Number(supplier.balanceDue || 0) + delta).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'shops', shopId, 'ledgerEntries', entry.id));
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.DELETE, path);
  }
}

export async function deleteSrOrder(shopId: string, order: SrOrder, productsMap: Map<string, Product>): Promise<void> {
  const path = `shops/${shopId}/srOrders/${order.id}`;
  try {
    const batch = writeBatch(db);
    if (order.status === 'delivered') {
      const restoreByProduct = new Map<string, number>();
      for (const item of order.items) {
        const product = productsMap.get(item.productId);
        if (!product) continue;
        const remainingQty = Math.max(0, item.qty - (item.returnedQty || 0));
        restoreByProduct.set(product.id, (restoreByProduct.get(product.id) || 0) + recordedQuantityInPrimaryUnits(product, { ...item, qty: remainingQty }));
      }
      for (const [productId, quantity] of restoreByProduct) {
        const product = productsMap.get(productId);
        if (!product) continue;
        batch.update(doc(db, 'shops', shopId, 'products', productId), {
          stock: Math.min(10000000, Number((product.stock + quantity).toFixed(4))),
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.delete(doc(db, 'shops', shopId, 'srOrders', order.id));
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.DELETE, path);
  }
}

export async function deletePurchaseOrder(shopId: string, po: PurchaseOrder, productsMap: Map<string, Product>): Promise<void> {
  const path = `shops/${shopId}/purchases/${po.id}`;
  try {
    const batch = writeBatch(db);
    const removeByProduct = new Map<string, number>();
    for (const item of po.items) {
      const received = Math.max(0, Number(item.receivedQty) || 0);
      if (received > 0) removeByProduct.set(item.productId, (removeByProduct.get(item.productId) || 0) + received);
    }
    for (const [productId, quantity] of removeByProduct) {
      const product = productsMap.get(productId);
      if (!product) continue;
      batch.update(doc(db, 'shops', shopId, 'products', productId), {
        stock: Math.max(0, Number((product.stock - quantity).toFixed(4))),
        updatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'shops', shopId, 'purchases', po.id));
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.DELETE, path);
  }
}

export async function payPurchaseOrderBalance(
  shopId: string,
  po: PurchaseOrder,
  supplier: Supplier | null
): Promise<void> {
  const billed = po.receivedCost ?? po.totalCost;
  const remaining = Number(Math.max(0, billed - po.paidAmount).toFixed(2));
  if (remaining <= 0) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'shops', shopId, 'purchases', po.id), {
    paidAmount: Number((po.paidAmount + remaining).toFixed(2)),
    updatedAt: serverTimestamp(),
  });

  const expenseId = createSafeId('exp');
  batch.set(doc(db, 'shops', shopId, 'expenses', expenseId), {
    shopId,
    ownerId: po.ownerId,
    title: `Supplier bill ${po.poNumber}`,
    category: 'Stock Purchase',
    amount: remaining,
    paymentMethod: 'cash',
    branchName: po.branchName || 'Main Branch',
    reference: po.poNumber,
    notes: `Paid supplier bill for ${po.supplierName}`,
    expenseDate: new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (supplier) {
    batch.update(doc(db, 'shops', shopId, 'suppliers', supplier.id), {
      balanceDue: Number(Math.max(0, supplier.balanceDue - remaining).toFixed(2)),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
      shopId,
      ownerId: supplier.ownerId,
      partyType: 'supplier',
      partyId: supplier.id,
      partyName: sanitizeStr(supplier.company || supplier.name, 100),
      entryType: 'supplier_payment',
      amount: remaining,
      paymentMethod: 'cash',
      reference: po.poNumber,
      notes: `Settled remaining balance for ${po.poNumber}`,
      entryDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, `shops/${shopId}/purchases/${po.id}`);
  }
}

// ---------------------------------------------------------------------------
// Customer Due / Baki Ledger Operations
// ---------------------------------------------------------------------------
export async function collectCustomerDue(
  shopId: string,
  customer: Customer,
  amount: number,
  paymentMethod: LedgerPaymentMethod = 'cash',
  reference = '',
  notes = ''
): Promise<void> {
  const safePay = Number(Math.max(0, amount).toFixed(2));
  if (safePay <= 0) return;

  const path = `shops/${shopId}/customers/${customer.id}`;
  const prevDue = Number(customer.balanceDue || 0);
  const nextDue = Number(Math.max(0, prevDue - safePay).toFixed(2));
  const partyLabel = sanitizeStr(
    customer.shopName ? `${customer.shopName} (${customer.name})` : customer.name,
    100
  );

  const batch = writeBatch(db);
  batch.update(doc(db, 'shops', shopId, 'customers', customer.id), {
    balanceDue: nextDue,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
    shopId,
    ownerId: customer.ownerId,
    partyType: 'customer',
    partyId: customer.id,
    partyName: partyLabel,
    entryType: 'customer_collection',
    amount: safePay,
    paymentMethod: paymentMethod === 'credit' ? 'cash' : paymentMethod,
    reference: sanitizeStr(reference || `COL-${Date.now().toString().slice(-5)}`, 60),
    notes: sanitizeStr(notes || 'Customer due / baki collection', 200),
    entryDate: new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

export async function submitSrCustomerCollection(
  shopId: string,
  ownerId: string,
  srId: string,
  srName: string,
  customer: Customer,
  amount: number,
  paymentMethod: LedgerPaymentMethod,
  reference = '',
  notes = ''
): Promise<void> {
  const safeAmount = Number(Math.max(0, amount).toFixed(2));
  if (safeAmount <= 0) return;
  const id = createSafeId('srcoll');
  try {
    await setDoc(doc(db, 'shops', shopId, 'srCollectionRequests', id), {
      shopId,
      ownerId,
      srId: sanitizeStr(srId, 128),
      srName: sanitizeStr(srName, 100),
      partyType: 'customer',
      partyId: customer.id,
      partyName: sanitizeStr(customer.shopName ? `${customer.shopName} (${customer.name})` : customer.name, 100),
      amount: safeAmount,
      paymentMethod: paymentMethod === 'credit' ? 'cash' : paymentMethod,
      reference: sanitizeStr(reference, 60),
      notes: sanitizeStr(notes, 200),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleDataError(error, OperationType.CREATE, `shops/${shopId}/srCollectionRequests/${id}`);
  }
}

export async function decideSrCustomerCollection(
  shopId: string,
  requestId: string,
  decision: 'approve' | 'reject'
): Promise<void> {
  try {
    const response = await fetch(`/api/sr-collection-requests/${encodeURIComponent(requestId)}/decision`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shopId, decision }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not review SR collection.');
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, `shops/${shopId}/srCollectionRequests/${requestId}`);
  }
}

export async function addManualCustomerDue(
  shopId: string,
  customer: Customer,
  amount: number,
  reference = '',
  notes = ''
): Promise<void> {
  const safeAmt = Number(Math.max(0, amount).toFixed(2));
  if (safeAmt <= 0) return;

  const path = `shops/${shopId}/customers/${customer.id}`;
  const prevDue = Number(customer.balanceDue || 0);
  const partyLabel = sanitizeStr(
    customer.shopName ? `${customer.shopName} (${customer.name})` : customer.name,
    100
  );

  const batch = writeBatch(db);
  batch.update(doc(db, 'shops', shopId, 'customers', customer.id), {
    balanceDue: Number((prevDue + safeAmt).toFixed(2)),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
    shopId,
    ownerId: customer.ownerId,
    partyType: 'customer',
    partyId: customer.id,
    partyName: partyLabel,
    entryType: 'opening_due',
    amount: safeAmt,
    paymentMethod: 'credit',
    reference: sanitizeStr(reference || 'OPEN-BAKI', 60),
    notes: sanitizeStr(notes || 'Opening / previous baki balance added', 200),
    entryDate: new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Field SR Sales Orders & Distribution
// ---------------------------------------------------------------------------
export interface CreateSrOrderInput {
  srId: string;
  srName: string;
  routeArea: string;
  customerId: string;
  customerName: string;
  retailerShopName: string;
  customerPhone: string;
  items: SrOrderItem[];
  orderDate: string;
  discountAmount: number;
  paidAmount: number;
  paymentMethod: SrOrderPaymentMethod;
  notes: string;
}

export async function createSrOrder(
  shopId: string,
  ownerId: string,
  input: CreateSrOrderInput
): Promise<string> {
  const boundedItems = input.items.slice(0, 50);
  if (boundedItems.length === 0) {
    throw new Error('SR order requires at least one product line.');
  }
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.orderDate);
  const parsedOrderDate = dateParts ? new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]), 12) : null;
  const isValidDate = Boolean(parsedOrderDate && parsedOrderDate.getFullYear() === Number(dateParts?.[1])
    && parsedOrderDate.getMonth() === Number(dateParts?.[2]) - 1
    && parsedOrderDate.getDate() === Number(dateParts?.[3]));
  const todayDhaka = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  if (!isValidDate || input.orderDate > todayDhaka) {
    throw new Error('SR order date must be a valid date today or earlier.');
  }

  const orderId = createSafeId('sro');
  const orderNumber = `SR-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
  const itemCount = boundedItems.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = Number(boundedItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2));
  const discountAmount = Number(Math.min(subtotal, Math.max(0, input.discountAmount || 0)).toFixed(2));
  const totalAmount = Number(Math.max(0, subtotal - discountAmount).toFixed(2));
  const paidAmount = Number(Math.min(totalAmount, Math.max(0, input.paidAmount || 0)).toFixed(2));
  const dueAmount = Number(Math.max(0, totalAmount - paidAmount).toFixed(2));

  const path = `shops/${shopId}/srOrders/${orderId}`;
  try {
    await setDoc(doc(db, 'shops', shopId, 'srOrders', orderId), {
      shopId,
      ownerId,
      orderNumber,
      srId: sanitizeStr(input.srId, 128),
      srName: sanitizeStr(input.srName, 100) || 'Field SR',
      routeArea: sanitizeStr(input.routeArea, 100) || 'Mainimukh Bazar',
      customerId: sanitizeStr(input.customerId, 128),
      customerName: sanitizeStr(input.customerName, 100) || 'Retail Shop',
      retailerShopName: sanitizeStr(input.retailerShopName, 100),
      customerPhone: sanitizeStr(input.customerPhone, 25),
      items: boundedItems,
      itemCount,
      subtotal,
      discountAmount,
      totalAmount,
      paidAmount,
      dueAmount,
      paymentMethod: input.paymentMethod,
      status: 'pending',
      notes: sanitizeStr(input.notes, 240),
      createdAt: parsedOrderDate!,
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (error) {
    handleDataError(error, OperationType.CREATE, path);
  }
}

export async function approveSrOrder(shopId: string, order: SrOrder): Promise<void> {
  const path = `shops/${shopId}/srOrders/${order.id}`;
  try {
    await updateDoc(doc(db, 'shops', shopId, 'srOrders', order.id), {
      status: 'approved',
      paidAmount: order.paidAmount,
      dueAmount: order.dueAmount,
      paymentMethod: order.paymentMethod,
      notes: order.notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

export async function cancelSrOrder(shopId: string, order: SrOrder): Promise<void> {
  const path = `shops/${shopId}/srOrders/${order.id}`;
  try {
    await updateDoc(doc(db, 'shops', shopId, 'srOrders', order.id), {
      status: 'cancelled',
      paidAmount: order.paidAmount,
      dueAmount: order.dueAmount,
      paymentMethod: order.paymentMethod,
      notes: order.notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

export async function deliverSrOrderBatch(
  shopId: string,
  ownerId: string,
  order: SrOrder,
  collectedAmount: number,
  paymentMethod: SrOrderPaymentMethod,
  deliveryNotes: string,
  productsMap: Map<string, Product>,
  customer: Customer | null
): Promise<void> {
  const safePaid = Number(Math.min(order.totalAmount, Math.max(0, collectedAmount || 0)).toFixed(2));
  const dueAmount = Number(Math.max(0, order.totalAmount - safePaid).toFixed(2));
  const batch = writeBatch(db);

  batch.update(doc(db, 'shops', shopId, 'srOrders', order.id), {
    status: 'delivered',
    paidAmount: safePaid,
    dueAmount,
    paymentMethod,
    deliveredAt: serverTimestamp(),
    notes: sanitizeStr(deliveryNotes || order.notes, 240),
    updatedAt: serverTimestamp(),
  });

  // Record the completed SR delivery in the shared sales ledger. A stable ID
  // makes retries/update flows idempotent for the same field order.
  batch.set(doc(db, 'shops', shopId, 'sales', `sr_${order.id}`), {
    shopId,
    ownerId,
    invoiceNumber: order.orderNumber,
    cashierName: order.srName,
    branchName: order.routeArea,
    customerId: order.customerId,
    customerName: order.retailerShopName || order.customerName,
    customerPhone: order.customerPhone,
    items: order.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      barcode: '',
      unit: item.unit,
      primaryUnitsPerUnit: item.primaryUnitsPerUnit,
      qty: item.qty,
      unitPrice: item.unitPrice,
      costPrice: item.costPrice,
      vatRate: 0,
      lineTotal: item.lineTotal,
    })),
    itemCount: order.itemCount,
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    vatAmount: 0,
    vatEnabled: false,
    totalAmount: order.totalAmount,
    paidAmount: safePaid,
    changeAmount: 0,
    dueAmount,
    paymentMethod,
    paymentRef: '',
    status: 'completed',
    originType: 'sr',
    sourceOrderId: order.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Deduct distributed stock atomically, combining lines that use different units.
  const dispatchedByProduct = new Map<string, { product: Product; quantity: number }>();
  for (const item of order.items) {
    const product = productsMap.get(item.productId);
    if (product) {
      const current = dispatchedByProduct.get(product.id);
      dispatchedByProduct.set(product.id, {
        product,
        quantity: (current?.quantity || 0) + recordedQuantityInPrimaryUnits(product, item),
      });
    }
  }
  for (const { product, quantity } of dispatchedByProduct.values()) {
    batch.update(doc(db, 'shops', shopId, 'products', product.id), {
      stock: Math.max(0, Number((product.stock - quantity).toFixed(4))),
      updatedAt: serverTimestamp(),
    });
  }

  // Update retailer / customer account & immutable Baki ledger
  if (customer) {
    const prevDue = Number(customer.balanceDue || 0);
    const earnedPoints = Math.floor(order.totalAmount / 100);
    batch.update(doc(db, 'shops', shopId, 'customers', customer.id), {
      loyaltyPoints: customer.loyaltyPoints + earnedPoints,
      totalSpent: Number((customer.totalSpent + order.totalAmount).toFixed(2)),
      visitCount: customer.visitCount + 1,
      balanceDue: Number((prevDue + dueAmount).toFixed(2)),
      updatedAt: serverTimestamp(),
    });

    const today = new Date().toISOString().slice(0, 10);
    const partyLabel = sanitizeStr(
      order.retailerShopName ? `${order.retailerShopName} (${order.customerName})` : order.customerName,
      100
    );

    if (order.totalAmount > 0) {
      batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
        shopId,
        ownerId,
        srId: order.srId,
        partyType: 'customer',
        partyId: customer.id,
        partyName: partyLabel,
        entryType: 'sr_delivery',
        amount: order.totalAmount,
        paymentMethod: 'credit',
        reference: order.orderNumber,
        notes: `SR ${order.srName} delivery — ${order.routeArea}`,
        entryDate: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (safePaid > 0) {
      batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
        shopId,
        ownerId,
        srId: order.srId,
        partyType: 'customer',
        partyId: customer.id,
        partyName: partyLabel,
        entryType: 'customer_collection',
        amount: safePaid,
        paymentMethod: mapSrMethodToLedger(paymentMethod),
        reference: order.orderNumber,
        notes: `Cash/MFS collected on SR delivery (${order.srName})`,
        entryDate: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, `shops/${shopId}/srOrders/${order.id}`);
  }
}

export async function returnSrOrderItems(
  shopId: string,
  order: SrOrder,
  returnQuantities: number[],
  productsMap: Map<string, Product>,
  customer: Customer | null,
  returnNote: string
): Promise<SrOrder> {
  if (order.status !== 'delivered') throw new Error('Only delivered SR orders can be returned.');
  const returnedItems = order.items.map((item, index) => {
    const requested = Number(returnQuantities[index] || 0);
    const remaining = Math.max(0, item.qty - (item.returnedQty || 0));
    if (!Number.isFinite(requested) || requested < 0 || requested > remaining) {
      throw new Error(`Return quantity for ${item.name} exceeds the quantity delivered.`);
    }
    return { ...item, returnedQty: Number(((item.returnedQty || 0) + requested).toFixed(4)) };
  });
  const returnedNow = order.items.reduce((sum, item, index) => sum + Number(returnQuantities[index] || 0), 0);
  if (returnedNow <= 0) throw new Error('Enter at least one returned item quantity.');

  const adjustedItems = returnedItems
    .map((item) => ({ ...item, qty: Number((item.qty - (item.returnedQty || 0)).toFixed(4)), lineTotal: Number(((item.qty - (item.returnedQty || 0)) * item.unitPrice).toFixed(2)) }))
    .filter((item) => item.qty > 0);
  const subtotal = Number(adjustedItems.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
  const discountAmount = order.subtotal > 0 ? Number((order.discountAmount * subtotal / order.subtotal).toFixed(2)) : 0;
  const totalAmount = Number(Math.max(0, subtotal - discountAmount).toFixed(2));
  const returnValue = Number(Math.max(0, order.totalAmount - totalAmount).toFixed(2));
  const paidAmount = Number(Math.min(order.paidAmount, totalAmount).toFixed(2));
  const dueAmount = Number(Math.max(0, totalAmount - paidAmount).toFixed(2));
  const returnCount = (order.returnCount || 0) + 1;
  const nextRefundDue = Number(((order.refundDue || 0) + Math.max(0, order.paidAmount - totalAmount)).toFixed(2));
  const updatedOrder: SrOrder = {
    ...order, items: returnedItems, itemCount: adjustedItems.reduce((sum, item) => sum + item.qty, 0),
    subtotal, discountAmount, totalAmount, paidAmount, dueAmount, returnCount, refundDue: nextRefundDue,
    notes: sanitizeStr(returnNote || order.notes, 240),
  };

  const batch = writeBatch(db);
  const orderRef = doc(db, 'shops', shopId, 'srOrders', order.id);
  batch.update(orderRef, {
    items: returnedItems, itemCount: updatedOrder.itemCount, subtotal, discountAmount, totalAmount,
    paidAmount, dueAmount, returnCount, refundDue: nextRefundDue,
    notes: updatedOrder.notes, updatedAt: serverTimestamp(),
  });

  const oldSaleId = returnCount === 1 ? `sr_${order.id}` : `sr_${order.id}_adj_${returnCount - 1}`;
  const adjustedSaleId = `sr_${order.id}_adj_${returnCount}`;
  batch.update(doc(db, 'shops', shopId, 'sales', oldSaleId), { status: 'refunded', updatedAt: serverTimestamp() });
  batch.set(doc(db, 'shops', shopId, 'sales', adjustedSaleId), {
    shopId, ownerId: order.ownerId, invoiceNumber: `${order.orderNumber}-A${returnCount}`,
    cashierName: order.srName, branchName: order.routeArea, customerId: order.customerId,
    customerName: order.retailerShopName || order.customerName, customerPhone: order.customerPhone,
    items: adjustedItems.map((item) => ({ productId: item.productId, name: item.name, barcode: '', unit: item.unit,
      primaryUnitsPerUnit: item.primaryUnitsPerUnit, qty: item.qty, unitPrice: item.unitPrice,
      costPrice: item.costPrice, vatRate: 0, lineTotal: item.lineTotal })),
    itemCount: updatedOrder.itemCount, subtotal, discountAmount, vatAmount: 0, vatEnabled: false,
    totalAmount, paidAmount, changeAmount: 0, dueAmount, paymentMethod: order.paymentMethod,
    paymentRef: '', status: 'completed', originType: 'sr', sourceOrderId: order.id,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });

  const restoreByProduct = new Map<string, number>();
  for (let index = 0; index < order.items.length; index++) {
    const qty = Number(returnQuantities[index] || 0);
    const item = order.items[index];
    const product = productsMap.get(item.productId);
    if (!product || qty <= 0) continue;
    const primaryQty = recordedQuantityInPrimaryUnits(product, { ...item, qty });
    restoreByProduct.set(product.id, (restoreByProduct.get(product.id) || 0) + primaryQty);
  }
  for (const [productId, quantity] of restoreByProduct) {
    const product = productsMap.get(productId);
    if (!product) continue;
    batch.update(doc(db, 'shops', shopId, 'products', product.id), {
      stock: Math.min(10000000, Number((product.stock + quantity).toFixed(4))), updatedAt: serverTimestamp(),
    });
  }

  if (customer) {
    const prevDue = Number(customer.balanceDue || 0);
    batch.update(doc(db, 'shops', shopId, 'customers', customer.id), {
      balanceDue: Number(Math.max(0, prevDue - order.dueAmount + dueAmount).toFixed(2)),
      totalSpent: Number(Math.max(0, customer.totalSpent - returnValue).toFixed(2)),
      loyaltyPoints: Math.max(0, customer.loyaltyPoints - Math.floor(returnValue / 100)),
      updatedAt: serverTimestamp(),
    });
    if (returnValue > 0) batch.set(doc(db, 'shops', shopId, 'ledgerEntries', createSafeId('led')), {
      shopId, ownerId: order.ownerId, srId: order.srId, partyType: 'customer', partyId: customer.id,
      partyName: order.retailerShopName || order.customerName, entryType: 'sr_return', amount: returnValue,
      paymentMethod: 'credit', reference: `${order.orderNumber}-A${returnCount}`,
      notes: `SR product return adjustment (${order.srName})`, entryDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, `shops/${shopId}/srOrders/${order.id}`);
  }
  return updatedOrder;
}

export async function seedRangamatiDistributionData(
  shopId: string,
  ownerId: string,
  branchName: string
): Promise<void> {
  const batch = writeBatch(db);

  const sampleSrs = [
    {
      name: 'Md. Rafiqul Islam',
      phone: '01815-412090',
      routeArea: 'Mainimukh Bazar & Dongudu',
      monthlySalary: 14000,
      pinCode: '001101',
    },
    {
      name: 'Sujon Chakma',
      phone: '01718-654210',
      routeArea: 'Baghaichhari & Marishya Bazar',
      monthlySalary: 15000,
      pinCode: '001102',
    },
    {
      name: 'Tanvir Ahmed',
      phone: '01914-882340',
      routeArea: 'Rangamati Sadar & Naniarchar',
      monthlySalary: 14500,
      pinCode: '001103',
    },
  ];

  for (const sr of sampleSrs) {
    batch.set(doc(db, 'shops', shopId, 'staff', createSafeId('stf')), {
      shopId,
      ownerId,
      name: sr.name,
      phone: sr.phone,
      role: 'sr',
      branchName: sanitizeStr(branchName, 80) || 'Mainimukh Bazar',
      routeArea: sr.routeArea,
      monthlySalary: sr.monthlySalary,
      pinCode: sr.pinCode,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleRetailers = [
    {
      name: 'Haji Abdul Karim',
      shopName: 'Bismillah General Store',
      marketArea: 'Mainimukh Bazar',
      phone: '01812-304115',
      address: 'Station Road, Mainimukh Bazar, Rangamati',
      creditLimit: 50000,
    },
    {
      name: 'Ripon Tripura',
      shopName: 'Hill View Traders',
      marketArea: 'Dongudu & Langadu',
      phone: '01714-908221',
      address: 'Dongudu Bazar, Langadu, Rangamati',
      creditLimit: 35000,
    },
    {
      name: 'Nizam Uddin',
      shopName: 'Madina Variety & Grocery',
      marketArea: 'Marishya Bazar',
      phone: '01829-554120',
      address: 'Main Market, Baghaichhari, Rangamati',
      creditLimit: 40000,
    },
  ];

  for (const r of sampleRetailers) {
    batch.set(doc(db, 'shops', shopId, 'customers', createSafeId('cus')), {
      shopId,
      ownerId,
      name: r.name,
      shopName: r.shopName,
      marketArea: r.marketArea,
      customerType: 'wholesale',
      phone: r.phone,
      address: r.address,
      loyaltyPoints: 0,
      totalSpent: 0,
      visitCount: 0,
      balanceDue: 0,
      creditLimit: r.creditLimit,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleDataError(error, OperationType.WRITE, `shops/${shopId}/staff`);
  }
}

// ---------------------------------------------------------------------------
// Operating Expenses & Cashbook
// ---------------------------------------------------------------------------
export interface ExpenseInput {
  title: string;
  category: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  branchName: string;
  reference: string;
  notes: string;
  expenseDate: string;
}

export async function upsertExpense(
  shopId: string,
  ownerId: string,
  input: ExpenseInput,
  existingId?: string
): Promise<string> {
  const expenseId = existingId || createSafeId('exp');
  const path = `shops/${shopId}/expenses/${expenseId}`;
  const ref = doc(db, 'shops', shopId, 'expenses', expenseId);

  const clean = {
    title: sanitizeStr(input.title, 120) || 'Operating Expense',
    category: sanitizeStr(input.category, 50) || 'Other Operating',
    amount: Number(Math.min(100000000, Math.max(0.01, Number(input.amount) || 0)).toFixed(2)),
    paymentMethod: input.paymentMethod,
    branchName: sanitizeStr(input.branchName, 80) || 'Main Branch',
    reference: sanitizeStr(input.reference, 60),
    notes: sanitizeStr(input.notes, 200),
    expenseDate: sanitizeStr(input.expenseDate, 20) || new Date().toISOString().slice(0, 10),
  };

  try {
    if (existingId) {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        shopId,
        ownerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return expenseId;
  } catch (error) {
    handleDataError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExpense(shopId: string, expenseId: string): Promise<void> {
  const path = `shops/${shopId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'shops', shopId, 'expenses', expenseId));
  } catch (error) {
    handleDataError(error, OperationType.DELETE, path);
  }
}

// Loans and their repayment activity
export interface LoanInput {
  partyName: string;
  direction: 'given' | 'taken';
  principal: number;
  loanDate: string;
  dueDate: string;
  paymentMethod: ExpensePaymentMethod;
  branchName: string;
  reference: string;
  notes: string;
}

export async function createLoan(shopId: string, ownerId: string, input: LoanInput): Promise<string> {
  const id = createSafeId('loan');
  const path = `shops/${shopId}/loans/${id}`;
  const principal = Number(Math.min(100000000, Math.max(0.01, Number(input.principal) || 0)).toFixed(2));
  try {
    await setDoc(doc(db, 'shops', shopId, 'loans', id), {
      shopId, ownerId,
      partyName: sanitizeStr(input.partyName, 120),
      direction: input.direction,
      principal,
      outstanding: principal,
      loanDate: sanitizeStr(input.loanDate, 20) || new Date().toISOString().slice(0, 10),
      dueDate: sanitizeStr(input.dueDate, 20),
      paymentMethod: input.paymentMethod,
      branchName: sanitizeStr(input.branchName, 80) || 'Main Branch',
      reference: sanitizeStr(input.reference, 60),
      notes: sanitizeStr(input.notes, 200),
      activities: [],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleDataError(error, OperationType.CREATE, path);
  }
}

export async function recordLoanRepayment(shopId: string, loan: Loan, amount: number, date: string, note: string): Promise<void> {
  const path = `shops/${shopId}/loans/${loan.id}`;
  const payment = Number(Number(amount).toFixed(2));
  if (!Number.isFinite(payment) || payment <= 0 || payment > loan.outstanding) throw new Error('পরিশোধের অঙ্ক বাকি টাকার চেয়ে বেশি হতে পারবে না।');
  const activity: LoanActivity = {
    amount: payment,
    date: sanitizeStr(date, 20) || new Date().toISOString().slice(0, 10),
    note: sanitizeStr(note, 200),
  };
  try {
    await updateDoc(doc(db, 'shops', shopId, 'loans', loan.id), {
      outstanding: Number(Math.max(0, loan.outstanding - payment).toFixed(2)),
      activities: [...(loan.activities || []), activity],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Cash Register Shifts (Open / Close X-Z Report)
// ---------------------------------------------------------------------------
export async function openCashShift(
  shopId: string,
  ownerId: string,
  branchName: string,
  cashierName: string,
  openingCash: number,
  notes: string
): Promise<string> {
  const shiftId = createSafeId('shf');
  const path = `shops/${shopId}/shifts/${shiftId}`;
  const safeOpen = Number(Math.max(0, openingCash).toFixed(2));

  try {
    await setDoc(doc(db, 'shops', shopId, 'shifts', shiftId), {
      shopId,
      ownerId,
      branchName: sanitizeStr(branchName, 80) || 'Main Branch',
      cashierName: sanitizeStr(cashierName, 80) || 'Cashier',
      openingCash: safeOpen,
      cashSalesTotal: 0,
      mfsCardSalesTotal: 0,
      cashExpensesTotal: 0,
      expectedCash: safeOpen,
      countedCash: 0,
      variance: 0,
      status: 'open',
      notes: sanitizeStr(notes, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return shiftId;
  } catch (error) {
    handleDataError(error, OperationType.CREATE, path);
  }
}

export interface CloseShiftSummary {
  cashSalesTotal: number;
  mfsCardSalesTotal: number;
  cashExpensesTotal: number;
  countedCash: number;
  notes: string;
}

export async function closeCashShift(
  shopId: string,
  shift: Shift,
  summary: CloseShiftSummary
): Promise<void> {
  const path = `shops/${shopId}/shifts/${shift.id}`;
  const cashSalesTotal = Number(Math.max(0, summary.cashSalesTotal).toFixed(2));
  const mfsCardSalesTotal = Number(Math.max(0, summary.mfsCardSalesTotal).toFixed(2));
  const cashExpensesTotal = Number(Math.max(0, summary.cashExpensesTotal).toFixed(2));
  const expectedCash = Number(
    (shift.openingCash + cashSalesTotal - cashExpensesTotal).toFixed(2)
  );
  const countedCash = Number(Math.max(0, summary.countedCash).toFixed(2));
  const variance = Number((countedCash - expectedCash).toFixed(2));

  try {
    await updateDoc(doc(db, 'shops', shopId, 'shifts', shift.id), {
      cashSalesTotal,
      mfsCardSalesTotal,
      cashExpensesTotal,
      expectedCash,
      countedCash,
      variance,
      status: 'closed',
      notes: sanitizeStr(summary.notes, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleDataError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Staff, Roles & Field SRs
// ---------------------------------------------------------------------------
export interface StaffInput {
  name: string;
  phone: string;
  role: StaffRole;
  branchName: string;
  routeArea?: string;
  monthlySalary: number;
  isActive: boolean;
  pinCode?: string;
  pinCodeRequired?: boolean;
}

export async function upsertStaffMember(
  shopId: string,
  ownerId: string,
  input: StaffInput,
  existingId?: string
): Promise<string> {
  if (input.role === 'sr' && (!existingId || input.pinCodeRequired || input.pinCode) && !/^\d{6}$/.test(input.pinCode || '')) {
    throw new Error('SR login PIN must be exactly 6 digits.');
  }
  const staffId = existingId || createSafeId('stf');
  const path = `shops/${shopId}/staff/${staffId}`;
  const ref = doc(db, 'shops', shopId, 'staff', staffId);

  const clean = {
    name: sanitizeStr(input.name, 100) || 'Staff Member',
    phone: sanitizeStr(input.phone, 25) || '01700-000000',
    role: input.role,
    branchName: sanitizeStr(input.branchName, 80) || 'Main Branch',
    routeArea: sanitizeStr(input.routeArea || '', 100),
    monthlySalary: Number(Math.min(10000000, Math.max(0, Number(input.monthlySalary) || 0)).toFixed(2)),
    isActive: Boolean(input.isActive),
    ...(input.role === 'sr' && input.pinCode ? { pinCode: input.pinCode } : {}),
  };

  try {
    if (existingId) {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        shopId,
        ownerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return staffId;
  } catch (error) {
    handleDataError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStaffMember(shopId: string, staffId: string): Promise<void> {
  const path = `shops/${shopId}/staff/${staffId}`;
  try {
    await deleteDoc(doc(db, 'shops', shopId, 'staff', staffId));
  } catch (error) {
    handleDataError(error, OperationType.DELETE, path);
  }
}
