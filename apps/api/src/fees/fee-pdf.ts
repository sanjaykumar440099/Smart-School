import { printPdf } from '../results/report.js';
import { decimal } from './fee-math.js';
import type { FeeCollection } from '@smart-school/database-clients/school';
const escape = (s: unknown) =>
  (typeof s==='string'||typeof s==='number'?String(s):'')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function words(n: number): string {
  const units =
    'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(
      ' ',
    );
  if (n < 20) return units[n];
  if (n < 100)
    return (
      '  Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ')[
        Math.floor(n / 10)
      ] + (n % 10 ? ' ' + units[n % 10] : '')
    );
  for (const [v, name] of [
    [10000000, 'Crore'],
    [100000, 'Lakh'],
    [1000, 'Thousand'],
    [100, 'Hundred'],
  ] as const)
    if (n >= v)
      return (
        words(Math.floor(n / v)) +
        ' ' +
        name +
        (n % v ? ' ' + words(n % v) : '')
      );
  return '';
}
function hindi(n: number): string {
  const names =
    'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(
      ' ',
    );
  if (n < 100) return names[n];
  for (const [v, name] of [
    [10000000, 'करोड़'],
    [100000, 'लाख'],
    [1000, 'हज़ार'],
    [100, 'सौ'],
  ] as const)
    if (n >= v)
      return (
        hindi(Math.floor(n / v)) +
        ' ' +
        name +
        (n % v ? ' ' + hindi(n % v) : '')
      );
  return '';
}
type Snapshot = {
  school: {
    name: string;
    address: string;
    phone: string;
    cashier?: string;
    slug: string;
  };
  student: string;
  roll: string;
  grade: string;
  admission: string;
  year: string;
  remaining: number;
  advance: number;
  lines: {
    name: string;
    period: string;
    original: number;
    discount: number;
    paid: number;
    applied: number;
    balance: number;
    journey?: { bus: string; route: string; stop: string };
  }[];
};
export function feePdf(
  record: FeeCollection,
  hi: boolean,
  small: boolean,
  logo: string,
) {
  const s = record.snapshot as unknown as Snapshot;
  const t = (en: string, h: string) => (hi ? h : en),
    m = (v: number) => '₹' + decimal(v);
  const sum = (key: 'applied' | 'balance' | 'discount' | 'original' | 'paid') =>
    s.lines.reduce((n, l) => n + l[key], 0);
  const { school } = s;
  const head = t(
    'Month · Particulars|Original|Discount|Payable|Prior|Paid now|Due',
    'माह · विवरण|मूल|छूट|देय|पूर्व जमा|जमा|शेष',
  ).split('|');
  const table = (
    name: string,
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
  ) =>
    '<tr><td>' +
    name +
    '</td>' +
    [a, b, a - b, c, d, e].map((x) => '<td>' + m(x) + '</td>').join('') +
    '</tr>';
  return printPdf(`<!doctype html><meta charset="UTF-8"><style>@page{size:${small ? 'A5' : 'A4'};margin:8mm}body{font: ${small ? '10' : '13'}px/1.6 Arial,"Nirmala UI",sans-serif;color:#151515}header{text-align:center;border-bottom:2px solid;padding:8px}h1,h2{margin:0}img{float:left;width:54px}section{display:flex;justify-content:space-between;gap:6px;margin:10px 0}table{border-collapse:collapse;width:100%;font-size:.93em}th,td{text-align:right;border-bottom:1px solid #aaa;padding:5px 2px}td:first-child,th:first-child{text-align:left}tr:last-child{font-weight:bold}footer{break-inside:avoid}tr{break-inside:avoid}</style>
 <header>${logo ? '<img src="data:image/webp;base64,' + logo + '">' : ''}<h1>${escape(school.name)}</h1>${escape(school.address)} ${escape(school.phone)}<h2>${t('FEE RECEIPT', 'शुल्क रसीद')}</h2></header>
 <section><b>${escape(school.slug)}/${record.receivedAt.getUTCFullYear()}/${String(record.number).padStart(5, '0')}</b><span>${escape(s.year)} · ${record.receivedAt.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' })}</span></section>
 <section><b>${escape(s.student)} · ${escape(s.grade)}</b><span>${t('Admission', 'प्रवेश')} ${escape(s.admission)} · ${t('Roll', 'अनुक्रमांक')} ${escape(s.roll)}</span></section>
 <table><thead><tr>${head.map((x) => '<th>' + x + '</th>').join('')}</tr></thead><tbody>
 ${s.lines.map((l) => table(l.period + ' · ' + escape(l.name) + (l.journey ? '<br>' + escape([l.journey.bus, l.journey.route, l.journey.stop].join(' · ')) : ''), l.original, l.discount, l.paid, l.applied, l.balance)).join('')}
 ${table(t('TOTAL', 'कुल'), sum('original'), sum('discount'), sum('paid'), sum('applied'), sum('balance'))}</tbody></table>
 <footer><section><b>${t('Amount received', 'प्राप्त राशि')} ${m(record.amount)}</b><span>${record.method} ${escape(record.reference)}</span></section>
 ${hi ? hindi(Math.floor(record.amount / 100)) + ' रुपये ' + (record.amount % 100 ? 'और ' + hindi(record.amount % 100) + ' पैसे ' : '') + 'मात्र' : words(Math.floor(record.amount / 100)) + ' Rupees ' + (record.amount % 100 ? 'and ' + words(record.amount % 100) + ' Paise ' : '') + 'Only'}<br>
 ${t('Advance applied', 'अग्रिम समायोजित')} ${m(s.advance)} · ${t('Unused credit', 'शेष अग्रिम')} ${m(s.remaining)}
 <section style="margin-top:36px"><span>${t('Received by', 'प्राप्तकर्ता')} · ${escape(school.cashier || 'Online')}</span><span>${t('Authorized signature', 'अधिकृत हस्ताक्षर')}</span></section></footer>`);
}
