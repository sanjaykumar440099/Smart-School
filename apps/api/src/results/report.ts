import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import QRCode from 'qrcode';
import type { ReportDecision } from '@smart-school/database-clients/school';
import type { ExaminationsService } from '../examinations/examinations.service.js';
import { localName, type ResultConfig } from './settings.js';
type Cards = Awaited<ReturnType<ExaminationsService['reportCards']>>;
const requireFile = createRequire(import.meta.url);
const font = readFileSync(
  requireFile.resolve(
    '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2',
  ),
).toString('base64');
const esc = (value: unknown) =>
  (typeof value === 'string' || typeof value === 'number' ? String(value) : '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export async function report({
  cards,
  student: s,
  decision: d,
  cfg,
  school: b,
  base,
  logo,
  days,
  roll,
  reference,
  token,
  hi,
}: {
  cards: Cards;
  student: Cards['students'][number];
  decision: ReportDecision | null;
  cfg: ResultConfig;
  school: Record<string, string>;
  base: string;
  logo: string;
  days: { status: string }[];
  roll: string | null;
  reference: string;
  token: string;
  hi: boolean;
}) {
  const t = (en: string, hn: string) => (hi ? hn : en);
  const field = (key: string) => esc((hi && b[key + 'Hi']) || b[key]);
  const date = (value: Date | string) =>
    new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(value));
  const primary = /^#[a-f0-9]{6}$/i.test(b.primary) ? b.primary : '#102a43';
  const exam = cards.examination,
    sec = cards.section;
  const absent = t('Absent', 'अनुपस्थित'),
    pass = t('Passed', 'उत्तीर्ण'),
    fail = t('Failed', 'अनुत्तीर्ण');
  const status =
    d?.outcome === 'COMPARTMENT'
      ? t('Compartment', 'पूरक परीक्षा')
      : s.results.every((r) => r.status === 'ABSENT')
        ? absent
        : s.passed
          ? pass
          : fail;
  const qr = await QRCode.toDataURL(base + '/verify-result/' + token, {
    width: 240,
    margin: 2,
  });
  const present = days.filter((x) =>
    ['PRESENT', 'LATE'].includes(x.status),
  ).length;
  const working = days.filter((x) => x.status !== 'EXCUSED').length;
  const info = (label: string, value: unknown) =>
    value !== undefined && value !== null && value !== ''
      ? `<div><small>${label}</small><b>${esc(value)}</b></div>`
      : '';
  const stamp = (src: string, label: string) =>
    src ? `<div><img src="${esc(src)}"><small>${label}</small></div>` : '';
  return `<!doctype html><html lang="${hi ? 'hi' : 'en'}"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>
@font-face{font-family:Hindi;src:url(data:font/woff2;base64,${font})}
*{box-sizing:border-box}body{font:14px/1.45 Arial,Hindi,sans-serif;color:#152c42;margin:0;overflow-wrap:anywhere}
main{border:2px solid ${primary};padding:22px;max-width:860px;margin:auto;background:white}
header,footer,section{display:flex;align-items:center;justify-content:space-between;gap:14px}header{justify-content:center;text-align:center}
img{width:74px;height:74px;object-fit:contain}h1{font-size:25px;line-height:1.25;color:${primary};margin:0}h2{text-align:center;font-size:17px;border-block:1px solid #98adbd;padding:9px;margin:14px 0;background:#eef5f7}
small{display:block;font-size:12px;color:#405770}section{flex-wrap:wrap;margin:13px 0}section div{flex:1 1 19%}
table{width:100%;border-collapse:collapse;text-align:center;font-size:13px}td,th{padding:8px 5px;border:1px solid #a1b1be}td:nth-child(2){text-align:left}th{background:${primary};color:white}tr,footer,section,header{break-inside:avoid}
.summary{background:#edf7f4;padding:14px;border-left:4px solid #16877a}.summary b{font-size:17px}
footer{margin-top:18px;padding-top:12px;border-top:1px solid #a1b1be;font-size:12px}footer div:last-child{margin-left:auto;text-align:right}footer img{width:88px;height:88px}
@media screen and (max-width:550px){main{padding:9px}body{font-size:12px}header{flex-direction:column}section div{flex-basis:40%}table{font-size:11px}td,th{padding:6px 2px}footer{flex-wrap:wrap}}
@page{size:A4 portrait;margin:12mm}
@media print{thead{display:table-header-group}th{color:black;background:#eee}main{box-decoration-break:clone}body{color:black}}
</style></head><body><main>
<header>${logo ? `<img src="${logo}">` : ''}<div><h1>${field('title')}</h1>${field('tagline')}<br>${field('footerAddress') || field('address')}<small>${[...new Set([b.phone, b.footerPhone, b.email, b.footerEmail, base])].filter(Boolean).map(esc).join(' · ')}</small>${cfg.affiliation ? `<small>${field('affiliation')} ${esc(cfg.affiliationNumber)} ${esc(cfg.registrationNumber)}</small>` : ''}</div></header>
<h2>${t('Report card', 'अंकपत्र')} · ${esc(localName(exam.name, hi))} · ${esc(exam.academicYear.name)}</h2>
<section>${cfg.photo && d?.authorizedPhoto && d.authorizedPhoto.length <= 140000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.authorizedPhoto) ? '<img alt="" width="44" height="54" style="object-fit:contain" src="' + esc(d.authorizedPhoto) + '">' : ''}${info(t('Student', 'विद्यार्थी'), [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' '))}${info(t('Class / Section', 'कक्षा / अनुभाग'), localName(sec.schoolClass.name, hi) + ' ' + sec.name)}${info(t('Roll number', 'अनुक्रमांक'), roll)}${info(t('Admission no.', 'प्रवेश संख्या'), s.admissionNumber)}</section>
<table><thead><tr><th>#</th><th>${t('Subject', 'विषय')}</th><th>${t('Max', 'पूर्णांक')}</th><th>${t('Pass', 'उत्तीर्ण अंक')}</th><th>${t('Obtained', 'प्राप्तांक')}</th>${cfg.grades ? `<th>${t('Grade', 'ग्रेड')}</th>` : ''}<th>${t('Status', 'स्थिति')}</th></tr></thead><tbody>
${s.results
  .map((r, i) => {
    const grade =
      r.marks === null
        ? null
        : exam.gradeBands.find(
            (g) =>
              (100 * r.marks!) / r.maximumMarks >= g.minimumPercent.toNumber(),
          )?.grade;
    return `<tr><td>${i + 1}</td><td>${esc(localName(r.subject.name, hi))}</td><td>${r.maximumMarks}</td><td>${r.passingMarks}</td><td>${r.marks ?? '—'}</td>${cfg.grades ? `<td>${esc(grade || '—')}</td>` : ''}<td>${r.status === 'ABSENT' ? absent : r.status === 'EXCUSED' ? t('Excused', 'छूट') : Number(r.marks) >= r.passingMarks ? pass : fail}</td></tr>`;
  })
  .join('')}
</tbody></table>
<section class="summary">${info(t('Total marks', 'कुल अंक'), s.totalMarks + ' / ' + s.maximumMarks)}${info(t('Percentage', 'प्रतिशत'), s.percentage === null ? '—' : s.percentage + '%')}${info(t('Overall grade', 'समग्र ग्रेड'), s.grade)}${info(t('Result', 'परिणाम'), status)}</section>
${working ? `<section>${info(t('Attendance', 'उपस्थिति'), Math.round((10000 * present) / working) / 100 + '%')}${info(t('Working days', 'कार्य दिवस'), working)}${info(t('Present', 'उपस्थित'), present)}${info(absent, working - present)}</section>` : ''}
<section>${cfg.rank ? info(t('Class rank', 'कक्षा स्थान'), d?.classRank) + info(t('Section rank', 'अनुभाग स्थान'), d?.sectionRank) : ''}${d?.outcome === 'PROMOTED' ? info(t('Promotion', 'प्रोन्नति'), t('Promoted', 'प्रोन्नत')) : ''}${info(t('Next class', 'अगली कक्षा'), d?.nextClass)}${info(t('Next session', 'अगला सत्र'), d?.nextSession ? date(d.nextSession) : null)}</section>
${cfg.teacher ? info(t('Teacher remarks', 'शिक्षक टिप्पणी'), d?.teacherRemark) : ''}${cfg.principal ? info(t('Principal remarks', 'प्रधानाचार्य टिप्पणी'), d?.principalRemark) : ''}
<p>${esc((hi && cfg.footerHi) || cfg.footer)}</p>
<footer><img src="${qr}"><div>${t('Scan to verify', 'सत्यापन हेतु स्कैन करें')}<br>${reference}<small>${t('Published', 'प्रकाशित')} · ${date(cfg.from)}<br>${t('Generated', 'जारी')} · ${date(new Date())}</small></div>${stamp(cfg.seal, t('Seal', 'मुहर'))}${stamp(cfg.signature, t('Principal', 'प्रधानाचार्य'))}</footer></main></body></html>`;
}
let active = 0;
export async function printPdf(html: string) {
  if (active >= 3) throw new Error('PDF generation busy');
  active++;
  try {
    const browser = await chromium.launch(
      process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : { channel: 'chrome' },
    );
    try {
      const page = await browser.newPage({ offline: true });
      await page.setContent(html);
      await page.evaluate('document.fonts.ready');
      return await page.pdf({
        format: 'A4',
        preferCSSPageSize: true,
        printBackground: true,
      });
    } finally {
      await browser.close();
    }
  } finally {
    active--;
  }
}
