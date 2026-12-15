import React, { useMemo, useState } from 'react';
import { HandCoins, Plus, X, History } from 'lucide-react';
import { type Loan, type ExpensePaymentMethod, type Shop, formatBDT } from '../types/pos';
import { createLoan, recordLoanRepayment, type LoanInput } from '../services/operationsService';

interface Props { shop: Shop; activeBranchName: string; loans: Loan[] }
const today = () => new Date().toISOString().slice(0, 10);
const blank = (branchName: string): LoanInput => ({ partyName: '', direction: 'given', principal: 0, loanDate: today(), dueDate: '', paymentMethod: 'cash', branchName, reference: '', notes: '' });

export const LoansView: React.FC<Props> = ({ shop, activeBranchName, loans }) => {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<LoanInput>(() => blank(activeBranchName));
  const [repayLoan, setRepayLoan] = useState<Loan | null>(null);
  const [repayAmount, setRepayAmount] = useState(0);
  const [repayDate, setRepayDate] = useState(today());
  const [repayNote, setRepayNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [historyLoan, setHistoryLoan] = useState<Loan | null>(null);
  const active = useMemo(() => loans.filter((loan) => loan.outstanding > 0), [loans]);
  const given = active.filter((loan) => loan.direction === 'given').reduce((sum, loan) => sum + loan.outstanding, 0);
  const taken = active.filter((loan) => loan.direction === 'taken').reduce((sum, loan) => sum + loan.outstanding, 0);

  const saveLoan = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await createLoan(shop.id, shop.ownerId, form); setFormOpen(false); setForm(blank(activeBranchName)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Loan save করা যায়নি।'); }
    finally { setBusy(false); }
  };
  const saveRepayment = async (event: React.FormEvent) => {
    event.preventDefault(); if (!repayLoan) return;
    setBusy(true); setError('');
    try { await recordLoanRepayment(shop.id, repayLoan, repayAmount, repayDate, repayNote); setRepayLoan(null); }
    catch (e) { setError(e instanceof Error ? e.message : 'পরিশোধের entry করা যায়নি।'); }
    finally { setBusy(false); }
  };
  const openRepayment = (loan: Loan, full: boolean) => { setRepayLoan(loan); setRepayAmount(full ? loan.outstanding : 0); setRepayDate(today()); setRepayNote(''); setError(''); };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-bold text-slate-900">Loans</h1><p className="mt-1 text-sm text-slate-500">Track money lent and borrowed, with partial or full repayments.</p></div><button onClick={() => { setForm(blank(activeBranchName)); setError(''); setFormOpen(true); }} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white"><Plus size={17}/> Record Loan</button></div>
    <div className="grid gap-3 sm:grid-cols-3"><Metric label="You Lent · Receivable" value={given}/><Metric label="You Borrowed · Payable" value={taken}/><Metric label="Open Loans" value={active.length} count/></div>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{['Party / Loan','Type','Date','Principal','Outstanding','Status','Actions'].map((x)=><th key={x} className="px-4 py-3 font-semibold">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{loans.map((loan)=><tr key={loan.id}><td className="px-4 py-3"><div className="font-semibold text-slate-800">{loan.partyName}</div><div className="text-xs text-slate-500">{loan.reference || loan.branchName}</div></td><td className="px-4 py-3">{loan.direction === 'given' ? 'Given' : 'Taken'}</td><td className="px-4 py-3">{loan.loanDate}</td><td className="px-4 py-3">{formatBDT(loan.principal)}</td><td className="px-4 py-3 font-semibold">{formatBDT(loan.outstanding)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs ${loan.outstanding ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{loan.outstanding ? 'Active' : 'Paid'}</span></td><td className="px-4 py-3"><div className="flex gap-2">{loan.outstanding > 0 && <><button onClick={()=>openRepayment(loan,false)} className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700">Add payment</button><button onClick={()=>openRepayment(loan,true)} title="Record full repayment" className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white">Full</button></>}<button onClick={()=>setHistoryLoan(loan)} className="rounded-md p-2 text-slate-500" title="Activity"><History size={17}/></button></div></td></tr>)}{loans.length===0&&<tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500"><HandCoins className="mx-auto mb-2"/><p>No loans recorded yet.</p></td></tr>}</tbody></table></div></div>
    {formOpen&&<Modal title="Record a Loan" close={()=>setFormOpen(false)}><form onSubmit={saveLoan} className="grid gap-4 sm:grid-cols-2"><Field label="Person / Organization"><input required value={form.partyName} onChange={e=>setForm({...form,partyName:e.target.value})} className={input}/></Field><Field label="Loan direction"><select value={form.direction} onChange={e=>setForm({...form,direction:e.target.value as LoanInput['direction']})} className={input}><option value="given">I gave a loan</option><option value="taken">I took a loan</option></select></Field><Field label="Loan amount (BDT)"><input required min="0.01" step="0.01" type="number" value={form.principal||''} onChange={e=>setForm({...form,principal:Number(e.target.value)})} className={input}/></Field><Field label="Loan date"><input required type="date" value={form.loanDate} onChange={e=>setForm({...form,loanDate:e.target.value})} className={input}/></Field><Field label="Due date (optional)"><input type="date" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})} className={input}/></Field><Field label="Given / received via"><select value={form.paymentMethod} onChange={e=>setForm({...form,paymentMethod:e.target.value as ExpensePaymentMethod})} className={input}>{['cash','bkash','nagad','bank'].map(m=><option key={m} value={m}>{m}</option>)}</select></Field><Field label="Reference"><input value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})} className={input}/></Field><Field label="Notes"><input value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} className={input}/></Field>{error&&<p className="text-sm text-red-600 sm:col-span-2">{error}</p>}<div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={()=>setFormOpen(false)} className="rounded-lg border px-4 py-2">Cancel</button><button disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white">{busy?'Saving…':'Save Loan'}</button></div></form></Modal>}
    {repayLoan&&<Modal title={repayLoan.direction==='given'?'Record repayment received':'Record repayment paid'} close={()=>setRepayLoan(null)}><p className="mb-4 text-sm text-slate-600">{repayLoan.partyName} · Outstanding {formatBDT(repayLoan.outstanding)}</p><form onSubmit={saveRepayment} className="space-y-4"><Field label="Repayment amount (BDT)"><input required autoFocus min="0.01" max={repayLoan.outstanding} step="0.01" type="number" value={repayAmount||''} onChange={e=>setRepayAmount(Number(e.target.value))} className={input}/></Field><div className="flex gap-2"><button type="button" onClick={()=>setRepayAmount(repayLoan.outstanding)} className="rounded-md border px-3 py-1.5 text-sm">Full outstanding</button><span className="self-center text-xs text-slate-500">Partial payment supported</span></div><Field label="Payment date"><input required type="date" value={repayDate} onChange={e=>setRepayDate(e.target.value)} className={input}/></Field><Field label="Note"><input value={repayNote} onChange={e=>setRepayNote(e.target.value)} className={input}/></Field>{error&&<p className="text-sm text-red-600">{error}</p>}<div className="flex justify-end gap-2"><button type="button" onClick={()=>setRepayLoan(null)} className="rounded-lg border px-4 py-2">Cancel</button><button disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white">Save repayment</button></div></form></Modal>}
    {historyLoan&&<Modal title={`Activity · ${historyLoan.partyName}`} close={()=>setHistoryLoan(null)}><div className="space-y-3">{historyLoan.activities?.length?historyLoan.activities.map((a,i)=><div key={`${a.date}-${i}`} className="flex justify-between rounded-lg bg-slate-50 p-3"><div><div className="font-medium">{a.date}</div>{a.note&&<div className="text-xs text-slate-500">{a.note}</div>}</div><div className="font-semibold text-emerald-700">{formatBDT(a.amount)}</div></div>):<p className="text-sm text-slate-500">No repayment activity yet.</p>}</div></Modal>}
  </div>;
};

const input='w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500';
const Field:React.FC<React.PropsWithChildren<{label:string}>>=({label,children})=><label className="block space-y-1.5"><span className="text-xs font-semibold text-slate-600">{label}</span>{children}</label>;
const Modal:React.FC<React.PropsWithChildren<{title:string;close:()=>void}>>=({title,close,children})=><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={e=>{if(e.target===e.currentTarget)close();}}><div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-xl"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button onClick={close} className="rounded-md p-1 text-slate-500"><X size={20}/></button></div>{children}</div></div>;
const Metric:React.FC<{label:string;value:number;count?:boolean}>=({label,value,count})=><div className="rounded-xl border border-slate-200 bg-white p-4"><div className="text-xs font-medium text-slate-500">{label}</div><div className="mt-2 text-xl font-bold text-slate-900">{count?value:formatBDT(value)}</div></div>;
