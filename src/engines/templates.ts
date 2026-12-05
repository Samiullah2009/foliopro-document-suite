import { DocFormat, SheetData, SlideData } from '../types/document';
import { createBudgetTemplateSheets } from './excelEngine';
import { createDefaultSlide } from './pptxEngine';

export interface ProTemplate {
  id: string;
  title: string;
  subtitle: string;
  format: DocFormat;
  badgeColor: string;
  html?: string;
  md?: string;
  slides?: () => SlideData[];
  sheets?: () => SheetData[];
}

export const PRO_TEMPLATES: ProTemplate[] = [
  {
    id: 'word_proposal',
    title: 'Executive Business Proposal',
    subtitle: 'Structured deliverables, pricing table, and sign-off section',
    format: 'docx',
    badgeColor: '#2563EB',
    html: `<h1>Strategic Partnership Proposal</h1>
<p><strong>Prepared For:</strong> Executive Leadership · <strong>Date:</strong> ${new Date().toLocaleDateString()} · <strong>Status:</strong> Draft for Review</p>
<h2>1. Executive Summary</h2>
<p>This proposal outlines a focused 12-week delivery plan to modernize mobile document workflows, reduce memory overhead below 50 MB, and ship offline-ready deliverables across Android and desktop clients.</p>
<h2>2. Scope &amp; Investment Breakdown</h2>
<table>
  <thead><tr><th>Deliverable</th><th>Timeline</th><th>Owner</th><th>Investment</th></tr></thead>
  <tbody>
    <tr><td>Architecture &amp; Core Engines</td><td>Weeks 1–4</td><td>Systems Lead</td><td>$4,500</td></tr>
    <tr><td>Mobile Gesture &amp; UI Polish</td><td>Weeks 5–8</td><td>Design Engineering</td><td>$3,800</td></tr>
    <tr><td>QA, Signing &amp; Store Release</td><td>Weeks 9–12</td><td>Release Ops</td><td>$2,200</td></tr>
  </tbody>
</table>
<blockquote><p>Success Metric: 100% offline document fidelity with sub-200ms interaction latency on 1 GB RAM hardware.</p></blockquote>
<h2>3. Next Steps &amp; Approval</h2>
<ol><li>Confirm timeline milestones and stakeholder sign-off.</li><li>Provision production signing keystore in repository secrets.</li></ol>`,
  },
  {
    id: 'word_resume',
    title: 'Modern Executive Resume',
    subtitle: 'ATS-clean typography with experience and core skills matrix',
    format: 'docx',
    badgeColor: '#2563EB',
    html: `<h1>Jordan Alvarez</h1>
<p><strong>Principal Mobile &amp; Systems Engineer</strong> · San Francisco, CA · jordan@example.com</p>
<hr />
<h2>Professional Summary</h2>
<p>8+ years engineering ultra-lightweight mobile productivity suites, offline storage engines, and real-time rendering pipelines for constrained hardware.</p>
<h2>Experience</h2>
<h3>Staff Software Engineer — Meridian Docs (2023–Present)</h3>
<ul>
  <li>Reduced PDF canvas RAM consumption by 64% using windowed page pooling.</li>
  <li>Architected zero-server OOXML DOCX &amp; PPTX binary exporters.</li>
</ul>
<h3>Senior Frontend Engineer — Apex Studio (2020–2023)</h3>
<ul>
  <li>Built 60fps pinch-to-zoom and stylus ink annotation overlays.</li>
  <li>Led WCAG AA accessibility and pure-OLED dark theme adoption.</li>
</ul>
<h2>Technical Skills</h2>
<p>TypeScript · React · Android WebView · PDF.js · WebAssembly · IndexedDB</p>`,
  },
  {
    id: 'word_nda',
    title: 'Mutual NDA Agreement',
    subtitle: 'Ready-to-customize confidentiality agreement with signature table',
    format: 'docx',
    badgeColor: '#2563EB',
    html: `<h1>Mutual Non-Disclosure Agreement</h1>
<p>This Mutual Non-Disclosure Agreement ("Agreement") is entered into as of <strong>${new Date().toLocaleDateString()}</strong> by and between <strong>Party A</strong> and <strong>Party B</strong>.</p>
<h2>1. Confidential Information</h2>
<p>"Confidential Information" means all non-public technical, financial, product, and business information disclosed in written, electronic, or visual form.</p>
<h2>2. Obligations of Receiving Party</h2>
<ul><li>Maintain strict confidentiality using at least reasonable care.</li><li>Restrict access strictly to personnel with a verified need to know.</li><li>Return or permanently destroy confidential records upon written request.</li></ul>
<h2>3. Signatures</h2>
<table><thead><tr><th>Party A Representative</th><th>Party B Representative</th></tr></thead><tbody><tr><td>Name: ______________________<br/>Date: ______________________</td><td>Name: ______________________<br/>Date: ______________________</td></tr></tbody></table>`,
  },
  {
    id: 'excel_budget',
    title: 'Monthly Budget & Variance',
    subtitle: 'Live =SUM & subtraction formulas with currency formatting',
    format: 'xlsx',
    badgeColor: '#059669',
    sheets: () => createBudgetTemplateSheets(),
  },
  {
    id: 'excel_sales',
    title: 'Quarterly Sales Tracker',
    subtitle: 'Revenue pipeline with =SUM, =AVERAGE, and =MAX formulas',
    format: 'xlsx',
    badgeColor: '#059669',
    sheets: () => [
      {
        id: `sheet_sales_${Date.now().toString(36)}`,
        name: 'Q4 Pipeline',
        rows: 22,
        cols: 8,
        freezeHeader: true,
        cells: {
          '0,0': { value: 'Region', bold: true, bgColor: '#EFF6FF' },
          '0,1': { value: 'Units', bold: true, bgColor: '#EFF6FF', align: 'right' },
          '0,2': { value: 'Unit Price', bold: true, bgColor: '#EFF6FF', align: 'right' },
          '0,3': { value: 'Gross Revenue', bold: true, bgColor: '#EFF6FF', align: 'right' },
          '1,0': { value: 'North America' },
          '1,1': { value: '145', align: 'right' },
          '1,2': { value: '49', align: 'right', numFormat: 'currency' },
          '1,3': { value: '', formula: '=B2*C2', align: 'right', numFormat: 'currency' },
          '2,0': { value: 'Europe' },
          '2,1': { value: '112', align: 'right' },
          '2,2': { value: '49', align: 'right', numFormat: 'currency' },
          '2,3': { value: '', formula: '=B3*C3', align: 'right', numFormat: 'currency' },
          '3,0': { value: 'Asia Pacific' },
          '3,1': { value: '198', align: 'right' },
          '3,2': { value: '45', align: 'right', numFormat: 'currency' },
          '3,3': { value: '', formula: '=B4*C4', align: 'right', numFormat: 'currency' },
          '4,0': { value: 'Total Revenue', bold: true, bgColor: '#F8FAFC' },
          '4,1': { value: '', formula: '=SUM(B2:B4)', bold: true, align: 'right', bgColor: '#F8FAFC' },
          '4,2': { value: '', formula: '=AVERAGE(C2:C4)', bold: true, align: 'right', numFormat: 'currency', bgColor: '#F8FAFC' },
          '4,3': { value: '', formula: '=SUM(D2:D4)', bold: true, align: 'right', numFormat: 'currency', bgColor: '#F8FAFC' },
        },
      },
    ],
  },
  {
    id: 'pptx_startup',
    title: 'Investor Pitch Deck (5 Slides)',
    subtitle: 'Title, Problem/Solution split, Traction KPI, Roadmap & Closing',
    format: 'pptx',
    badgeColor: '#D97706',
    slides: () => [
      createDefaultSlide('title', 'Series A Investor Deck', 'Building Fast Offline Productivity for the Next Billion Devices'),
      createDefaultSlide('split', 'Problem vs. Opportunity', '• Most office suites require 400+ MB RAM\n• FolioPro runs under 45 MB offline\n• Built for emerging & entry-level smartphones'),
      createDefaultSlide('metric', 'Traction & Efficiency', '• 60fps hardware-composited zoom\n• True #000000 OLED battery saver\n• Full PDF, Word, Excel & PowerPoint fidelity'),
      createDefaultSlide('content', '2027 Product Roadmap', '• Q1: Native Android file associations & v2.00 release\n• Q2: Formula-rich Excel & OOXML smart charts\n• Q3: Encrypted local document vault & batch PDF tools'),
      createDefaultSlide('quote', 'Speed and simplicity are features — not compromises.', 'Thank You · Q&A'),
    ],
  },
  {
    id: 'pptx_keynote',
    title: 'Product Launch Keynote',
    subtitle: 'High-contrast executive slides with speaker notes',
    format: 'pptx',
    badgeColor: '#D97706',
    slides: () => [
      createDefaultSlide('title', 'FolioPro v2.00 Launch', 'Reimagining Mobile Document Creation'),
      createDefaultSlide('metric', 'Zero-Lag Performance', '• Edge-to-edge immersive reading\n• 1-tap Word, Excel, PowerPoint & PDF export\n• Zero background telemetry'),
      createDefaultSlide('content', 'Designed for Every Hand', '• Thumb-zone formatting controls\n• Swipe down anytime for system bars\n• Smooth pinch-to-zoom across all formats'),
    ],
  },
  {
    id: 'md_spec',
    title: 'Technical RFC & Spec',
    subtitle: 'Markdown architecture spec with live split preview',
    format: 'md',
    badgeColor: '#0284C7',
    md: `# Architecture RFC: Edge-to-Edge Document Suite\n\n## Overview\nDesigned for **1 GB RAM / 1000 mAh** devices with strict memory pooling and zero idle timers.\n\n## Core Guarantees\n- **60fps Pinch-Zoom:** GPU transform during gesture, single crisp raster pass on finger lift.\n- **Formula Spreadsheets:** Native \`.xlsx\`, \`.ods\`, and \`.csv\` calculation engine.\n- **Zero Cache Bloat:** Strict Workbox cache cleanup and manual cache purge control.\n`,
  },
];
