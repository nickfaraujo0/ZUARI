import "server-only";

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

export type TallyPayment = { date: Date; party: string; amount: number; narration: string; guid: string };

/**
 * Payment vouchers in Tally's XML import format. Party ledger is debited, the bank ledger credited.
 * Ledgers must already exist in Tally. Try a small batch first: ledger names and company setup vary.
 */
export function tallyPayments(company: string, bankLedger: string, rows: TallyPayment[]) {
  const v = rows.map((r) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="${x(r.guid)}" VCHTYPE="Payment" ACTION="Create" OBJVIEW="Accounting Voucher View"><DATE>${ymd(r.date)}</DATE><VOUCHERTYPENAME>Payment</VOUCHERTYPENAME><NARRATION>${x(r.narration)}</NARRATION><PARTYLEDGERNAME>${x(r.party)}</PARTYLEDGERNAME><ALLLEDGERENTRIES.LIST><LEDGERNAME>${x(r.party)}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-${r.amount.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>${x(bankLedger)}</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${r.amount.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${x(company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${v}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>\n`;
}

/** Ledger names the purchase and bill vouchers post to. `tally-ledgers` creates them so the vouchers import cleanly. */
export const LEDGERS = { works: "Works Contract Expenses", gst: "Input GST", tds: "TDS Payable", retention: "Retention Payable", purchase: (category: string) => `Purchases - ${category[0] + category.slice(1).toLowerCase()}` };
export type TallyParty = { name: string; gstin?: string | null };

const envelope = (report: string, company: string, body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${x(company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${body}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>\n`;

/** Ledger masters: every supplier and contractor as a Sundry Creditor (with GSTIN), plus the fixed ledgers above. */
export function tallyLedgers(company: string, parties: TallyParty[], categories: string[]) {
  const led = (name: string, parent: string, extra = "") => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${x(name)}" ACTION="Create"><NAME.LIST><NAME>${x(name)}</NAME></NAME.LIST><PARENT>${x(parent)}</PARENT>${extra}</LEDGER></TALLYMESSAGE>`;
  const fixed = [led(LEDGERS.works, "Direct Expenses"), led(LEDGERS.gst, "Duties &amp; Taxes"), led(LEDGERS.tds, "Duties &amp; Taxes"), led(LEDGERS.retention, "Current Liabilities"), ...categories.map((c) => led(LEDGERS.purchase(c), "Purchase Accounts"))];
  const seen = new Set<string>();
  const people = parties.filter((p) => !seen.has(p.name) && seen.add(p.name)).map((p) => led(p.name, "Sundry Creditors", `<ISBILLWISEON>Yes</ISBILLWISEON>${p.gstin ? `<PARTYGSTIN>${x(p.gstin)}</PARTYGSTIN>` : ""}`));
  return envelope("All Masters", company, [...fixed, ...people].join(""));
}

export type TallyPurchase = { date: Date; party: string; ledger: string; amount: number; ref?: string | null; narration: string; guid: string };
export type TallyBill = { date: Date; party: string; number: string; gross: number; gst: number; tds: number; retention: number; net: number; narration: string; guid: string };

const line = (ledger: string, credit: boolean, amount: number) => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${x(ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${credit ? "No" : "Yes"}</ISDEEMEDPOSITIVE><AMOUNT>${credit ? "" : "-"}${amount.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>`;
const voucher = (type: string, r: { date: Date; party: string; guid: string; narration: string; number?: string | null }, lines: string) =>
  `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="${x(r.guid)}" VCHTYPE="${type}" ACTION="Create" OBJVIEW="Accounting Voucher View"><DATE>${ymd(r.date)}</DATE><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME>${r.number ? `<VOUCHERNUMBER>${x(r.number)}</VOUCHERNUMBER><REFERENCE>${x(r.number)}</REFERENCE>` : ""}<NARRATION>${x(r.narration)}</NARRATION><PARTYLEDGERNAME>${x(r.party)}</PARTYLEDGERNAME>${lines}</VOUCHER></TALLYMESSAGE>`;

/**
 * Supplier invoices as Purchase vouchers (purchase ledger debited, supplier credited) and certified contractor bills as
 * Journal vouchers (works expense + input GST debited; contractor net, TDS and retention credited). Debits equal credits.
 */
export function tallyPurchases(company: string, purchases: TallyPurchase[], bills: TallyBill[]) {
  const p = purchases.map((r) => voucher("Purchase", r, line(r.party, true, r.amount) + line(r.ledger, false, r.amount)));
  const b = bills.map((r) => voucher("Journal", r, line(LEDGERS.works, false, r.gross) + (r.gst ? line(LEDGERS.gst, false, r.gst) : "") + line(r.party, true, r.net) + (r.tds ? line(LEDGERS.tds, true, r.tds) : "") + (r.retention ? line(LEDGERS.retention, true, r.retention) : "")));
  return envelope("Vouchers", company, [...p, ...b].join(""));
}
