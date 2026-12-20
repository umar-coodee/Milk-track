import type { BillLine } from './billing';

export type Lang = 'en' | 'ur_latn' | 'ur';

export type BillMessageInput = {
  vendorName: string;
  month: string; // YYYY-MM
  billCode: string;
  houseLabel: string; // e.g. "14-B"
  customerName: string;
  lines: BillLine[];
  adjustments: { type: string; amount: number; reason: string }[];
  previousBalance: number;
  roundedTotal: number;
  emptyBottlesDue: number;
  paymentDetails?: string | null;
  liveLink?: string | null;
};

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_UR = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'];

const T = {
  en: { bill: 'Bill', billNo: 'Bill #', prev: 'Prev. Balance', due: 'Total Due', empties: 'Empty Water Bottles Due', pay: 'JazzCash / EasyPaisa', link: 'Check live calendar & report issues:', bottles: 'bottles', credit: 'Credit', surcharge: 'Surcharge', discount: 'Discount', deposit: 'Bottle deposit', opening: 'Opening balance' },
  ur_latn: { bill: 'Ka Bill', billNo: 'Bill #', prev: 'Pichla Baqaya', due: 'Kul Raqam', empties: 'Khali Paani Bottles Baqi', pay: 'JazzCash / EasyPaisa', link: 'Apna live calendar dekhein:', bottles: 'bottles', credit: 'Credit', surcharge: 'Extra Charge', discount: 'Discount', deposit: 'Bottle Deposit', opening: 'Shuruati Baqaya' },
  ur: { bill: 'بل', billNo: 'بل نمبر', prev: 'سابقہ بقایا', due: 'کل واجب الادا رقم', empties: 'خالی پانی کی بوتلیں باقی', pay: 'جیز کیش / ایزی پیسہ', link: 'لائیو کیلنڈر دیکھیں:', bottles: 'بوتلیں', credit: 'کریڈٹ', surcharge: 'اضافی چارج', discount: 'رعایت', deposit: 'بوتل ڈپازٹ', opening: 'ابتدائی بقایا' },
} as const;

export function money(n: number, lang: Lang = 'en'): string {
  const s = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const sign = n < 0 ? '-' : '';
  return lang === 'ur' ? `${sign}${s} روپے` : `${sign}Rs ${s}`;
}
const qtyStr = (n: number) => Number(n.toFixed(2)).toString();

function dayNum(d: string) { return Number(d.slice(8, 10)); }
function monthIdx(d: string) { return Number(d.slice(5, 7)) - 1; }

function lineRange(l: BillLine, lang: Lang): string {
  const m = lang === 'ur' ? MONTHS_UR[monthIdx(l.from_date)] : MONTHS_EN[monthIdx(l.from_date)];
  const a = dayNum(l.from_date), b = dayNum(l.to_date);
  if (lang === 'en') return a === b ? `${m} ${a}` : `${m} ${a}–${b}`;
  return a === b ? `${a} ${m}` : `${a}–${b} ${m}`;
}

export function buildBillMessage(input: BillMessageInput, lang: Lang = 'en'): string {
  const t = T[lang];
  const [y, mo] = input.month.split('-').map(Number);
  const monthLabel = lang === 'ur' ? `${MONTHS_UR[mo - 1]} ${y}` : `${MONTHS_EN[mo - 1]} ${y}`;
  const out: string[] = [];
  out.push(lang === 'en' ? `*${input.vendorName} — ${monthLabel} Bill*` : lang === 'ur_latn' ? `*${input.vendorName} — ${monthLabel} ${t.bill}*` : `*${input.vendorName} — ${monthLabel} ${t.bill}*`);
  out.push(`${t.billNo}: ${input.billCode} | House ${input.houseLabel} (${input.customerName})`);
  out.push('');

  const perProduct = new Map<string, number>();
  input.lines.forEach((l) => perProduct.set(l.product_id, (perProduct.get(l.product_id) ?? 0) + 1));
  for (const l of input.lines) {
    const split = (perProduct.get(l.product_id) ?? 0) > 1 && !l.is_one_off;
    const name = split ? `${l.product_name} (${lineRange(l, lang)})` : l.product_name;
    const unit = l.unit_label === 'bottle' ? (lang === 'ur' ? ` ${t.bottles}` : ` ${t.bottles}`) : ` ${l.unit_label}`;
    const rate = lang === 'ur' ? `${qtyStr(l.unit_price)}` : `Rs ${qtyStr(l.unit_price)}`;
    const total = money(l.line_total, lang);
    out.push(lang === 'ur'
      ? `• ${name}: ${qtyStr(l.qty)}${unit} × ${rate} = ${total}`
      : `• ${name}: ${qtyStr(l.qty)}${unit} × ${rate} = ${total}`);
  }
  if (input.previousBalance !== 0) out.push(`• ${t.prev}: ${input.previousBalance > 0 ? '+' : ''}${money(input.previousBalance, lang)}`);
  for (const a of input.adjustments) {
    const label = ({ credit: t.credit, surcharge: t.surcharge, discount: t.discount, bottle_deposit: t.deposit, opening_balance: t.opening } as Record<string, string>)[a.type] ?? a.type;
    out.push(`• ${label} (${a.reason}): ${a.amount > 0 ? '+' : ''}${money(a.amount, lang)}`);
  }
  out.push('──────────────────');
  out.push(`*${t.due}: ${money(input.roundedTotal, lang)}*`);
  if (input.emptyBottlesDue > 0) out.push(`${t.empties}: ${input.emptyBottlesDue}`);
  if (input.paymentDetails) { out.push(''); out.push(input.paymentDetails); }
  if (input.liveLink) { out.push(t.link); out.push(input.liveLink); }
  return out.join('\n');
}

export function waLink(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
