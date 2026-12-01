/**
 * Xuất báo cáo doanh thu có nhận diện công ty.
 *
 * - Bản PDF: dựng HTML in ấn (A4), tự căn độ rộng cột, lặp tiêu đề bảng qua các trang,
 *   kèm logo, tên công ty, kỳ báo cáo, chữ ký và dòng bản quyền ở chân trang.
 * - Bản CSV: có khối tiêu đề thương hiệu, số liệu thô để Excel tính toán tiếp.
 *
 * Không dùng thư viện ngoài để giữ bundle nhẹ; mọi định dạng nằm trong tệp này.
 */

import type { Brand } from "./types";
import { amountInWords, type Voucher } from "./vouchers";
import { fmtDate, fmtNum, fmtVND } from "./utils";

export type ReportBrand = Brand | "ALL";

export const COMPANY = {
  legalName: "CÔNG TY TNHH UNIQUE&NICHE GROUP",
  product: "ỤM BÒ MILK SOFTWARE",
  tagline: "Trung tâm điều hành AI · Dữ liệu thật Haravan",
  brandLine: "Ụm Bò Milk · Bối Bối",
  reportName: "BÁO CÁO DOANH THU",
};

export const reportBrandLabel = (brand: ReportBrand): string =>
  brand === "UMBO" ? "Ụm Bò Milk" : brand === "BOIBOI" ? "Bối Bối" : "Toàn hệ thống";

export const copyrightLine = (): string =>
  `© ${new Date().getFullYear()} ${COMPANY.legalName} · ${COMPANY.product} · Báo cáo nội bộ, không phát hành ra ngoài khi chưa được duyệt.`;

export const copyrightShort = (): string =>
  `© ${new Date().getFullYear()} ${COMPANY.legalName} · Báo cáo nội bộ`;

/** Logo công ty đặt trong `public/`, dùng cho bản in và trang xem trước. */
export const LOGO_PATH = "/company-logo.jpg";

/** URL tuyệt đối để cửa sổ in (about:blank) vẫn tải được logo. */
export function logoUrl(): string {
  if (typeof window === "undefined") return LOGO_PATH;
  try {
    return new URL(LOGO_PATH, window.location.origin).href;
  } catch {
    return LOGO_PATH;
  }
}

export interface ReportKpi {
  label: string;
  value: string;
  sub?: string;
  tone?: "brand" | "violet" | "info" | "ok" | "warn" | "danger" | "slate";
}

export interface ReportColumn {
  key: string;
  label: string;
  align?: "left" | "right" | "center";
}

export interface ReportTable {
  title?: string;
  note?: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  totals?: Record<string, string | number>;
  compact?: boolean;
}

export interface ReportInsight {
  title: string;
  detail: string;
  tone?: string;
}

export interface ReportOptions {
  brand: ReportBrand;
  title: string;
  subtitle?: string;
  period: string;
  scope: string;
  preparedBy?: string;
  generatedAt?: string;
  kpis: ReportKpi[];
  insights?: ReportInsight[];
  tables: ReportTable[];
  notes?: string[];
  orientation?: "portrait" | "landscape";
  signatures?: boolean;
  showLogo?: boolean;
}

const escapeHtml = (value: unknown): string =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const toneColor: Record<string, string> = {
  brand: "#e8437a",
  violet: "#7147e8",
  info: "#22609f",
  ok: "#0f7a58",
  warn: "#a96500",
  danger: "#c22a2a",
  slate: "#5b6673",
};

const toneSoft: Record<string, string> = {
  brand: "#ffe6ef",
  violet: "#efeaff",
  info: "#e7f1ff",
  ok: "#e1f5ee",
  warn: "#fff1d9",
  danger: "#ffe8e8",
  slate: "#eef1f5",
};

/** Tự tính độ rộng cột theo nội dung thực tế, tránh cột tiền bị bóp và cột chữ bị dài. */
export function autoColumnWidths(columns: ReportColumn[], rows: Record<string, string | number>[]): string[] {
  const sample = rows.slice(0, 250);
  const weights = columns.map((column) => {
    const maxLength = Math.max(
      column.label.length,
      ...sample.map((row) => String(row[column.key] ?? "").length),
    );
    const min = column.align === "right" ? 7 : 9;
    const max = column.align === "right" ? 18 : 34;
    return Math.min(max, Math.max(min, maxLength * 0.92));
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  return weights.map((weight) => `${((weight / total) * 100).toFixed(2)}%`);
}

function renderKpis(kpis: ReportKpi[]): string {
  if (kpis.length === 0) return "";
  return `<section class="kpi-grid">
    ${kpis.map((kpi) => {
      const tone = kpi.tone ?? "brand";
      return `<div class="kpi" style="border-top-color:${toneColor[tone]};background:${toneSoft[tone]}">
        <div class="kpi-label">${escapeHtml(kpi.label)}</div>
        <div class="kpi-value" style="color:${toneColor[tone]}">${escapeHtml(kpi.value)}</div>
        ${kpi.sub ? `<div class="kpi-sub">${escapeHtml(kpi.sub)}</div>` : ""}
      </div>`;
    }).join("")}
  </section>`;
}

function renderInsights(insights: ReportInsight[]): string {
  if (insights.length === 0) return "";
  return `<section class="insights">
    <div class="section-title">Nhận định thông minh cho kế toán</div>
    <div class="insight-grid">
      ${insights.map((insight) => {
        const tone = insight.tone ?? "info";
        return `<div class="insight" style="border-left-color:${toneColor[tone] ?? toneColor.info}">
          <div class="insight-title" style="color:${toneColor[tone] ?? toneColor.info}">${escapeHtml(insight.title)}</div>
          <div class="insight-detail">${escapeHtml(insight.detail)}</div>
        </div>`;
      }).join("")}
    </div>
  </section>`;
}

function renderTable(table: ReportTable): string {
  const widths = autoColumnWidths(table.columns, table.rows);
  const totalRow = table.totals
    ? `<tfoot><tr class="total-row">${table.columns.map((column) => `<td class="${column.align === "right" ? "right" : ""}">${escapeHtml(table.totals?.[column.key] ?? "")}</td>`).join("")}</tr></tfoot>`
    : "";
  return `<section class="report-section">
    ${table.title ? `<h2 class="section-title">${escapeHtml(table.title)}</h2>` : ""}
    ${table.note ? `<p class="section-note">${escapeHtml(table.note)}</p>` : ""}
    <table class="report-table ${table.compact ? "compact" : ""}">
      <colgroup>${widths.map((width) => `<col style="width:${width}">`).join("")}</colgroup>
      <thead><tr>${table.columns.map((column) => `<th class="${column.align === "right" ? "right" : column.align === "center" ? "center" : ""}">${escapeHtml(column.label)}</th>`).join("")}</tr></thead>
      <tbody>
        ${table.rows.length === 0
          ? `<tr><td class="empty" colspan="${table.columns.length}">Không có dòng dữ liệu trong phạm vi đã chọn.</td></tr>`
          : table.rows.map((row) => `<tr>${table.columns.map((column) => `<td class="${column.align === "right" ? "right" : column.align === "center" ? "center" : ""}">${escapeHtml(row[column.key] ?? "")}</td>`).join("")}</tr>`).join("")}
      </tbody>
      ${totalRow}
    </table>
  </section>`;
}

export function buildReportHtml(options: ReportOptions): string {
  const brand = options.brand;
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const orientation = options.orientation ?? "landscape";
  const showLogo = options.showLogo !== false;
  const signatures = options.signatures !== false;
  const brandTone = brand === "BOIBOI" ? toneColor.violet : toneColor.brand;
  const brandSoft = brand === "BOIBOI" ? toneSoft.violet : toneSoft.brand;

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(options.title)} · ${escapeHtml(COMPANY.legalName)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 ${orientation}; margin: 12mm 10mm 18mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: "Be Vietnam Pro", "Segoe UI", Arial, sans-serif;
    color: #241a1f; background: #fff; font-size: 9.6pt; line-height: 1.42;
    padding-bottom: 12mm;
  }
  .report { max-width: 1180px; margin: 0 auto; }
  .report-head {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 20px;
    border-bottom: 3px solid ${brandTone}; padding-bottom: 12px;
  }
  .brand-block { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .logo { flex: 0 0 auto; width: 74px; height: 74px; border: 1px solid #efe1e7; border-radius: 12px; overflow: hidden; background: #fff; }
  .logo img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .company { font-size: 11.4pt; font-weight: 800; letter-spacing: .3px; color: #241a1f; }
  .product { margin-top: 2px; font-size: 8.2pt; font-weight: 600; color: #56454e; letter-spacing: .5px; }
  .brand-line { margin-top: 3px; font-size: 7.8pt; color: #8d7881; }
  .doc-block { text-align: right; min-width: 260px; }
  .doc-kind { display: inline-block; padding: 3px 9px; border-radius: 999px; background: ${brandSoft}; color: ${brandTone}; font-size: 7.4pt; font-weight: 800; letter-spacing: 1.2px; }
  .doc-title { margin: 6px 0 2px; font-size: 17pt; font-weight: 800; line-height: 1.15; color: #241a1f; }
  .doc-period { font-size: 8.8pt; font-weight: 600; color: #56454e; }
  .doc-scope { margin-top: 2px; font-size: 7.8pt; color: #8d7881; }
  .meta {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px 14px;
    margin: 12px 0 14px; padding: 9px 12px; border: 1px solid #efe1e7; border-radius: 8px; background: #fdf9fb;
  }
  .meta-item { font-size: 7.7pt; color: #8d7881; }
  .meta-item b { display: block; margin-top: 1px; font-size: 8.5pt; font-weight: 600; color: #241a1f; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { border: 1px solid #efe1e7; border-top: 3px solid ${brandTone}; border-radius: 8px; padding: 8px 10px; }
  .kpi-label { font-size: 7.2pt; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: #56454e; }
  .kpi-value { margin-top: 3px; font-size: 14pt; font-weight: 800; line-height: 1.05; }
  .kpi-sub { margin-top: 3px; font-size: 7.2pt; color: #8d7881; }
  .section-title { margin: 0 0 7px; font-size: 10.4pt; font-weight: 800; color: #241a1f; break-after: avoid; }
  .section-note { margin: -3px 0 6px; font-size: 7.8pt; color: #8d7881; }
  .insights { margin-bottom: 14px; break-inside: avoid; }
  .insight-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; }
  .insight { border: 1px solid #efe1e7; border-left: 3px solid ${brandTone}; border-radius: 7px; padding: 7px 9px; background: #fff; }
  .insight-title { font-size: 8.2pt; font-weight: 700; }
  .insight-detail { margin-top: 2px; font-size: 7.5pt; color: #56454e; }
  .report-section { margin-bottom: 14px; }
  table.report-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8pt; }
  table.report-table.compact { font-size: 7.6pt; }
  table.report-table thead { display: table-header-group; }
  table.report-table th {
    background: ${brandTone}; color: #fff; font-weight: 700; text-align: left;
    padding: 5px 6px; border: 1px solid ${brandTone}; font-size: 7.3pt; letter-spacing: .25px;
  }
  table.report-table td { padding: 4.5px 6px; border: 1px solid #efe1e7; vertical-align: top; overflow-wrap: anywhere; }
  table.report-table tbody tr:nth-child(even) td { background: #fdf9fb; }
  table.report-table tbody tr { break-inside: avoid; }
  table.report-table td.right, table.report-table th.right { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.report-table td.center, table.report-table th.center { text-align: center; }
  table.report-table tfoot .total-row td { background: ${brandSoft}; color: #241a1f; font-weight: 800; border-top: 2px solid ${brandTone}; }
  table.report-table td.empty { text-align: center; color: #8d7881; padding: 14px; }
  .notes { margin: 12px 0 0; padding: 9px 12px; border: 1px dashed #e4d2db; border-radius: 8px; background: #fdf9fb; }
  .notes-title { font-size: 8pt; font-weight: 800; color: #56454e; text-transform: uppercase; letter-spacing: .6px; }
  .notes ul { margin: 4px 0 0; padding-left: 16px; }
  .notes li { margin: 2px 0; font-size: 7.6pt; color: #56454e; }
  .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 26px; break-inside: avoid; }
  .signature { text-align: center; }
  .signature .role { font-size: 8pt; font-weight: 700; color: #241a1f; }
  .signature .hint { margin-top: 2px; font-size: 7pt; color: #8d7881; }
  .signature .line { margin: 42px auto 4px; width: 78%; border-top: 1px solid #8d7881; }
  .signature .name { font-size: 8pt; font-weight: 600; color: #56454e; }
  .report-footer {
    position: fixed; left: 0; right: 0; bottom: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    padding: 5px 10mm; border-top: 1px solid #efe1e7; background: #fff;
    font-size: 6.9pt; color: #8d7881;
  }
  .footer-brand { display: flex; align-items: center; gap: 6px; font-weight: 700; color: #56454e; }
  .footer-dot { width: 6px; height: 6px; border-radius: 50%; background: ${brandTone}; }
  .page-hint { font-size: 6.6pt; color: #8d7881; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none !important; }
  }
  @media (max-width: 720px) {
    .report-head { flex-direction: column; }
    .doc-block { text-align: left; }
    .meta, .kpi-grid, .insight-grid, .signatures { grid-template-columns: 1fr 1fr; }
  }
</style>
</head>
<body>
  <div class="report">
    <header class="report-head">
      <div class="brand-block">
        ${showLogo ? `<div class="logo"><img src="${escapeHtml(logoUrl())}" alt="Logo ${escapeHtml(COMPANY.legalName)}"></div>` : ""}
        <div>
          <div class="company">${escapeHtml(COMPANY.legalName)}</div>
          <div class="product">${escapeHtml(COMPANY.product)} · ${escapeHtml(COMPANY.tagline)}</div>
          <div class="brand-line">${escapeHtml(COMPANY.brandLine)} · ${escapeHtml(reportBrandLabel(brand))}</div>
        </div>
      </div>
      <div class="doc-block">
        <div class="doc-kind">${escapeHtml(COMPANY.reportName)}</div>
        <h1 class="doc-title">${escapeHtml(options.title)}</h1>
        <div class="doc-period">${escapeHtml(options.period)}</div>
        <div class="doc-scope">${escapeHtml(options.scope)}</div>
        ${options.subtitle ? `<div class="doc-scope">${escapeHtml(options.subtitle)}</div>` : ""}
      </div>
    </header>

    <div class="meta">
      <div class="meta-item">Người lập<b>${escapeHtml(options.preparedBy ?? "Hệ thống")}</b></div>
      <div class="meta-item">Thời điểm xuất<b>${escapeHtml(`${fmtDate(generatedAt)} · ${new Date(generatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`)}</b></div>
      <div class="meta-item">Nguồn dữ liệu<b>Haravan (đọc trực tiếp)</b></div>
      <div class="meta-item">Đơn vị tiền tệ<b>VND</b></div>
    </div>

    ${renderKpis(options.kpis)}
    ${options.insights ? renderInsights(options.insights) : ""}
    ${options.tables.map(renderTable).join("")}
    ${options.notes && options.notes.length > 0 ? `<div class="notes"><div class="notes-title">Ghi chú & nguyên tắc lập báo cáo</div><ul>${options.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join("")}</ul></div>` : ""}
    ${signatures ? `<div class="signatures">
      <div class="signature"><div class="role">Người lập báo cáo</div><div class="hint">(Ký, ghi rõ họ tên)</div><div class="line"></div><div class="name">${escapeHtml(options.preparedBy ?? "")}</div></div>
      <div class="signature"><div class="role">Kế toán trưởng</div><div class="hint">(Ký, ghi rõ họ tên)</div><div class="line"></div><div class="name">&nbsp;</div></div>
      <div class="signature"><div class="role">Giám đốc</div><div class="hint">(Ký, đóng dấu)</div><div class="line"></div><div class="name">&nbsp;</div></div>
    </div>` : ""}
  </div>

  <footer class="report-footer">
    <span class="footer-brand"><span class="footer-dot"></span>${escapeHtml(COMPANY.legalName)} · ${escapeHtml(COMPANY.product)}</span>
    <span>${escapeHtml(copyrightShort())}</span>
  </footer>
</body>
</html>`;
}

export interface VoucherPrintOptions {
  preparedBy?: string;
  generatedAt?: string;
}

const pad2 = (value: number) => String(value).padStart(2, "0");

function renderVoucherPage(voucher: Voucher, options: VoucherPrintOptions): string {
  const date = new Date(voucher.dateISO);
  const valid = Number.isFinite(date.getTime());
  const day = valid ? pad2(date.getDate()) : "__";
  const month = valid ? pad2(date.getMonth() + 1) : "__";
  const year = valid ? date.getFullYear() : "____";
  const isReceipt = voucher.kind === "PT";
  const title = isReceipt ? "PHIẾU THU" : "PHIẾU CHI";
  const formNo = isReceipt ? "Mẫu số 01 - TT" : "Mẫu số 02 - TT";
  const partyLabel = isReceipt ? "Họ và tên người nộp tiền" : "Họ và tên người nhận tiền";
  const reasonLabel = isReceipt ? "Lý do nộp" : "Lý do chi";
  const partyRole = isReceipt ? "Người nộp tiền" : "Người nhận tiền";
  const accent = isReceipt ? "#0f7a58" : "#c22a2a";
  const accentSoft = isReceipt ? "#e1f5ee" : "#ffe8e8";

  return `<div class="v-page">
    <header class="v-head">
      <div class="v-brand">
        <img class="v-logo" src="${escapeHtml(logoUrl())}" alt="Logo ${escapeHtml(COMPANY.legalName)}">
        <div>
          <div class="v-company">${escapeHtml(COMPANY.legalName)}</div>
          <div class="v-product">${escapeHtml(COMPANY.product)} · ${escapeHtml(COMPANY.tagline)}</div>
          <div class="v-store">Cửa hàng: ${escapeHtml(voucher.brandLabel)}${voucher.storeLabel ? ` · ${escapeHtml(voucher.storeLabel)}` : ""}</div>
        </div>
      </div>
      <div class="v-form">
        <div class="v-form-no">${formNo}</div>
        <div class="v-form-note">(Ban hành theo Thông tư số 200/2014/TT-BTC<br>ngày 22/12/2014 của Bộ Tài chính)</div>
      </div>
    </header>

    <h1 class="v-title" style="color:${accent}">${title}</h1>
    <p class="v-date">Ngày ${day} tháng ${month} năm ${year}</p>
    <p class="v-number">Số: <b>${escapeHtml(voucher.number)}</b></p>

    <table class="v-fields">
      <tbody>
        <tr><td class="v-label">${partyLabel}:</td><td class="v-value"><b>${escapeHtml(voucher.partyName)}</b></td></tr>
        <tr><td class="v-label">Địa chỉ:</td><td class="v-value">${escapeHtml(voucher.partyAddress || "……………………………………")}</td></tr>
        <tr><td class="v-label">${reasonLabel}:</td><td class="v-value">${escapeHtml(voucher.reason)}</td></tr>
        <tr><td class="v-label">Phương thức thanh toán:</td><td class="v-value">${escapeHtml(voucher.methodLabel)}</td></tr>
        <tr><td class="v-label">Đơn hàng Haravan:</td><td class="v-value">${escapeHtml(voucher.orderCode)} · ${escapeHtml(voucher.brandLabel)}</td></tr>
        ${voucher.note ? `<tr><td class="v-label">Ghi chú đơn:</td><td class="v-value">${escapeHtml(voucher.note)}</td></tr>` : ""}
      </tbody>
    </table>

    <div class="v-money">
      <div class="v-money-box" style="border-color:${accent};background:${accentSoft}">
        <span>Số tiền</span>
        <b style="color:${accent}">${escapeHtml(fmtVND(voucher.amount))}</b>
      </div>
      <div class="v-money-words">
        <span>Viết bằng chữ</span>
        <i>${escapeHtml(amountInWords(voucher.amount))}</i>
      </div>
    </div>

    <p class="v-attach">Chứng từ gốc kèm theo: 01 chứng từ (đơn hàng <b>${escapeHtml(voucher.orderCode)}</b>).</p>

    <div class="v-signs">
      <div class="v-sign"><div class="v-role">Giám đốc</div><div class="v-hint">(Ký, họ tên)</div><div class="v-line"></div></div>
      <div class="v-sign"><div class="v-role">Kế toán trưởng</div><div class="v-hint">(Ký, họ tên)</div><div class="v-line"></div></div>
      <div class="v-sign"><div class="v-role">Thủ quỹ</div><div class="v-hint">(Ký, họ tên)</div><div class="v-line"></div></div>
      <div class="v-sign"><div class="v-role">${partyRole}</div><div class="v-hint">(Ký, họ tên)</div><div class="v-line"></div><div class="v-name">${escapeHtml(voucher.partyName)}</div></div>
      <div class="v-sign"><div class="v-role">Người lập phiếu</div><div class="v-hint">(Ký, họ tên)</div><div class="v-line"></div><div class="v-name">${escapeHtml(options.preparedBy ?? "")}</div></div>
    </div>
  </div>`;
}

function buildVoucherDocument(vouchers: Voucher[], options: VoucherPrintOptions): string {
  const first = vouchers[0];
  const isBatch = vouchers.length > 1;
  const docTitle = isBatch
    ? "BỘ PHIẾU THU – PHIẾU CHI"
    : first
      ? `${first.kindLabel.toUpperCase()} · ${first.number}`
      : "PHIẾU THU – PHIẾU CHI";

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(docTitle)} · ${escapeHtml(COMPANY.legalName)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 12mm 15mm 20mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: "Times New Roman", "Be Vietnam Pro", serif;
    color: #1f1a1c; background: #fff; font-size: 11.6pt; line-height: 1.5;
  }
  .v-page { max-width: 720px; margin: 0 auto; padding-bottom: 8mm; break-after: page; }
  .v-page:last-of-type { break-after: auto; }
  .v-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; border-bottom: 1px solid #d9c7cf; padding-bottom: 8px; }
  .v-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .v-logo { width: 58px; height: 58px; object-fit: contain; border: 1px solid #efe1e7; border-radius: 8px; background: #fff; }
  .v-company { font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 10.4pt; font-weight: 800; letter-spacing: .2px; }
  .v-product { font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 7.4pt; font-weight: 600; color: #56454e; }
  .v-store { font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 7.2pt; color: #8d7881; }
  .v-form { text-align: center; flex: 0 0 auto; }
  .v-form-no { font-size: 9.6pt; font-weight: 700; }
  .v-form-note { margin-top: 2px; font-size: 7pt; font-style: italic; color: #56454e; line-height: 1.3; }
  .v-title { margin: 16px 0 2px; text-align: center; font-size: 21pt; font-weight: 800; letter-spacing: 2px; }
  .v-date { margin: 0; text-align: center; font-size: 11pt; font-style: italic; }
  .v-number { margin: 2px 0 14px; text-align: center; font-size: 10.6pt; }
  .v-fields { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  .v-fields td { padding: 3px 0; vertical-align: top; }
  .v-label { width: 33%; white-space: nowrap; }
  .v-value { border-bottom: 1px dotted #b9a7b0; padding-left: 4px; }
  .v-money { display: grid; grid-template-columns: 1fr 1.25fr; gap: 8px; margin-bottom: 10px; }
  .v-money-box, .v-money-words { border: 1px solid #d9c7cf; border-radius: 6px; padding: 7px 10px; }
  .v-money-box span, .v-money-words span { display: block; font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 7pt; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; color: #56454e; }
  .v-money-box b { display: block; margin-top: 2px; font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 15pt; font-weight: 800; }
  .v-money-words i { display: block; margin-top: 3px; font-size: 10.2pt; }
  .v-attach { margin: 0 0 18px; font-size: 10.4pt; }
  .v-signs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; text-align: center; break-inside: avoid; }
  .v-role { font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 8.4pt; font-weight: 700; }
  .v-hint { font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 6.8pt; font-style: italic; color: #8d7881; }
  .v-line { margin: 46px auto 3px; width: 82%; border-top: 1px dotted #8d7881; }
  .v-name { font-size: 9pt; font-weight: 600; color: #56454e; }
  .v-footer {
    position: fixed; left: 0; right: 0; bottom: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    padding: 5px 15mm; border-top: 1px solid #efe1e7; background: #fff;
    font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 6.8pt; color: #8d7881;
  }
  .v-footer b { color: #56454e; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
  ${vouchers.map((voucher) => renderVoucherPage(voucher, options)).join("\n")}
  <footer class="v-footer">
    <span><b>${escapeHtml(COMPANY.legalName)}</b> · ${escapeHtml(COMPANY.product)}</span>
    <span>${escapeHtml(copyrightShort())}</span>
  </footer>
</body>
</html>`;
}

/** In một phiếu thu hoặc phiếu chi theo mẫu kế toán Việt Nam. */
export function buildVoucherHtml(voucher: Voucher, options: VoucherPrintOptions = {}): string {
  return buildVoucherDocument([voucher], options);
}

/** In toàn bộ phiếu trong kỳ, mỗi phiếu một trang A4. */
export function buildVoucherBatchHtml(vouchers: Voucher[], options: VoucherPrintOptions = {}): string {
  return buildVoucherDocument(vouchers, options);
}

export function openReportForPrint(html: string): void {
  const win = window.open("", "_blank", "width=1240,height=920");
  if (!win) {
    throw new Error("Trình duyệt đã chặn cửa sổ in. Hãy cho phép popup cho trang này rồi thử lại.");
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  let printed = false;
  const trigger = () => {
    if (printed) return;
    printed = true;
    try {
      win.focus();
      win.print();
    } catch {
      /* người dùng có thể in lại bằng Ctrl+P */
    }
  };
  /** Chờ logo và mọi ảnh tải xong để bản PDF không bị thiếu nhận diện công ty. */
  const images = Array.from(win.document.images);
  const pending = images
    .filter((image) => !image.complete)
    .map((image) => new Promise<void>((resolve) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
    }));
  void Promise.all(pending).then(() => window.setTimeout(trigger, 180));
  window.setTimeout(trigger, 1500);
}

/* ------------------------------------------------------------------ */
/*  CSV có tiêu đề thương hiệu                                          */
/* ------------------------------------------------------------------ */

export interface CsvColumn {
  key: string;
  label: string;
  numeric?: boolean;
}

export interface CsvOptions {
  brand: ReportBrand;
  title: string;
  period: string;
  scope: string;
  preparedBy?: string;
  generatedAt?: string;
  columns: CsvColumn[];
  rows: Record<string, string | number>[];
  totals?: Record<string, string | number>;
  notes?: string[];
}

const csvCell = (value: unknown): string => {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
};

export function buildBrandedCsv(options: CsvOptions): string {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const lines: string[] = [];
  lines.push(csvCell(COMPANY.legalName));
  lines.push(csvCell(`${COMPANY.product} · ${COMPANY.tagline}`));
  lines.push(csvCell(`${COMPANY.reportName} · ${options.title}`));
  lines.push(csvCell(`Kỳ báo cáo: ${options.period}`));
  lines.push(csvCell(`Phạm vi: ${options.scope}`));
  lines.push(csvCell(`Người lập: ${options.preparedBy ?? "Hệ thống"}`));
  lines.push(csvCell(`Xuất lúc: ${fmtDate(generatedAt)} ${new Date(generatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`));
  lines.push("");
  lines.push(options.columns.map((column) => csvCell(column.label)).join(","));
  for (const row of options.rows) {
    lines.push(options.columns.map((column) => {
      const value = row[column.key];
      if (column.numeric && typeof value === "number") return String(Math.round(value));
      return csvCell(value);
    }).join(","));
  }
  if (options.totals) {
    lines.push(options.columns.map((column) => {
      const value = options.totals?.[column.key];
      if (value === undefined || value === "") return csvCell("");
      if (column.numeric && typeof value === "number") return String(Math.round(value));
      return csvCell(value);
    }).join(","));
  }
  if (options.notes && options.notes.length > 0) {
    lines.push("");
    for (const note of options.notes) lines.push(csvCell(`• ${note}`));
  }
  lines.push("");
  lines.push(csvCell(copyrightLine()));
  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadTextFile(content: string, filename: string, mime = "text/csv;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function safeFileName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "bao-cao";
}

/* Tiện ích định dạng dùng chung cho trang tài chính. */
export const money = (value: number) => fmtVND(value);
export const number = (value: number) => fmtNum(value);
