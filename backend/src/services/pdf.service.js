import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import CompanyModel from "../model/companyModel.js";
import { convertAmountToIndianWords } from "../utils/converision.js";
import { logger } from "../utils/logger.js";
import QRCode from "qrcode";

// ─── Constants ────────────────────────────────────────────────────────────────
const IMAGE_PATH = path.join(process.cwd(), "src", "public", "images");
const CURRENCY = "₹";

const COL = {
  TYPE: 0,
  NAME: 1,
  HSN: 2,
  KARAT: 3,
  QTY: 4,
  GROSS_WT: 5,
  METAL_WT: 6,
  RATE: 7,
  VADD: 8,
  SGST: 9,
  CGST: 10,
  AMOUNT: 11,
};

const DEFAULT_FONTS = {
  Normal: path.join(process.cwd(), "src", "public", "fonts", "montserrat.ttf"),
  Bold: path.join(
    process.cwd(),
    "src",
    "public",
    "fonts",
    "montserrat.bold.ttf",
  ),
  Heading: path.join(
    process.cwd(),
    "src",
    "public",
    "fonts",
    "PlayfairDisplay.ttf",
  ),
  SemiBold: path.join(
    process.cwd(),
    "src",
    "public",
    "fonts",
    "montserrat.semibold.ttf",
  ),
};

// ─── Page layout ──────────────────────────────────────────────────────────────
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 28;
const CONTENT_W = PAGE_W - M * 2; // 539.28
const FOOTER_H = 185;

// ─── Palette ──────────────────────────────────────────────────────────────────
const CLR = {
  black: "#1A1A1A",
  dark: "#2D2D2D",
  mid: "#555555",
  light: "#888888",
  rule: "#CCCCCC",
  ruleHard: "#AAAAAA",
  gold: "#A0813A",
  bgHead: "#F5F5F5",
  bgStripe: "#FAFAFA",
  white: "#FFFFFF",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtIN = (v) => {
  const n = Number(v);
  return isNaN(n)
    ? "0.00"
    : n.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
};

const fmtIntIN = (v) => {
  const n = Number(v);
  return isNaN(n) ? "0" : n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
};

const getGSTRate = (inv, co) => {
  const s = co?.invoiceSettings;
  if (inv.gstRate !== undefined) return Number(inv.gstRate);
  if (s?.cgstRate !== undefined) return Number(s.cgstRate);
  if (s?.sgstRate !== undefined) return Number(s.sgstRate);
  return Number(co?.gstRate ?? 1.5);
};
const calcGST = (val, r) => (val * r) / 100;
const colTotal = (rows, ci) =>
  rows.reduce((s, r) => s + (parseFloat(String(r[ci] ?? 0).replace(/,/g, "")) || 0), 0);

const roundOff = (total) => {
  const rounded = Math.round(total);
  const diff = +(rounded - total).toFixed(2);
  return {
    display: diff >= 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2),
    rounded,
    diff,
  };
};

const fmtDate = (d) =>
  new Date(d || Date.now()).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

const fmtYear = (d) => {
  const dt = new Date(d || Date.now());
  const y = dt.getMonth() >= 3 ? dt.getFullYear() : dt.getFullYear() - 1;
  return `${y}-${String(y + 1).slice(-2)}`;
};

const fullAddr = (a) => {
  if (!a) return "";
  return [a.street, a.city, a.state, a.pincode]
    .map((p) => String(p ?? "").trim())
    .filter(Boolean)
    .join(", ");
};

const categories = { GOLD: "G", SILVER: "S", DIAMOND: "D" };

// ─── Font registration ────────────────────────────────────────────────────────
const registerFonts = (doc) => {
  const ok = Object.values(DEFAULT_FONTS).every(fs.existsSync);
  if (ok) {
    doc.registerFont("normal", DEFAULT_FONTS.Normal);
    doc.registerFont("bold", DEFAULT_FONTS.Bold);
    doc.registerFont("heading", DEFAULT_FONTS.Heading);
    doc.registerFont("semiBold", DEFAULT_FONTS.SemiBold);
  } else {
    doc.registerFont("normal", "Helvetica");
    doc.registerFont("bold", "Helvetica-Bold");
    doc.registerFont("heading", "Helvetica-Bold");
    doc.registerFont("semiBold", "Helvetica-Bold");
  }
};

// ─── Drawing primitives ───────────────────────────────────────────────────────
const hline = (doc, y, x1 = M, x2 = PAGE_W - M, lw = 0.4, col = CLR.rule) =>
  doc
    .save()
    .strokeColor(col)
    .lineWidth(lw)
    .moveTo(x1, y)
    .lineTo(x2, y)
    .stroke()
    .restore();

const vline = (doc, x, y1, y2, lw = 0.4, col = CLR.rule) =>
  doc
    .save()
    .strokeColor(col)
    .lineWidth(lw)
    .moveTo(x, y1)
    .lineTo(x, y2)
    .stroke()
    .restore();

const fillRect = (doc, x, y, w, h, fill) =>
  doc.save().fillColor(fill).rect(x, y, w, h).fill().restore();

const strokeRect = (doc, x, y, w, h, col = CLR.rule, lw = 0.4) =>
  doc.save().strokeColor(col).lineWidth(lw).rect(x, y, w, h).stroke().restore();

// ─── 1. HEADER ───────────────────────────────────────────────────────────────
const generateHeader = (doc, company) => {
  let y = M;

  // "CUSTOMER COPY" stamp — top right
  doc
    .font("semiBold")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text("CUSTOMER COPY", PAGE_W - M - 84, y + 3, {
      width: 84,
      align: "right",
      characterSpacing: 0.6,
      lineBreak: false,
    });

  // GST INVOICE gold badge — centred
  // TAX INVOICE — centred (plain text, no filled box)
  const badgeW = 100,
    badgeH = 15;
  const bx = PAGE_W / 2 - badgeW / 2;
  doc
    .font("bold")
    .fontSize(7.5)
    .fillColor(CLR.gold) // use CLR.dark if you mainly print in B&W
    .text("TAX INVOICE", bx, y + 4, {
      width: badgeW,
      align: "center",
      characterSpacing: 1.4,
      lineBreak: false,
    });

  y += badgeH + 8;

  // Brand name — centred, full width
  doc
    .font("heading")
    .fontSize(22)
    .fillColor(CLR.black)
    .text((company.name ?? "").toUpperCase(), M, y + 2, {
      width: CONTENT_W,
      align: "center",
      characterSpacing: 1.0,
      lineBreak: false,
    });

  y += 32;

  // Subtle gold accent + hard rule
  hline(doc, y + 8, M, PAGE_W - M, 0.7, CLR.ruleHard);
  doc.y = y + 15;
};

// ─── 2. SELLER + CUSTOMER INFO ────────────────────────────────────────────────
const generateCustomerInfo = (doc, invoice, company) => {
  const topY = doc.y;
  const midX = PAGE_W / 2 + 2;

  // ── LEFT: Seller
  doc
    .font("bold")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text("SELLER DETAILS", M, topY, {
      characterSpacing: 0.7,
      lineBreak: false,
    });

  let ly = topY + 11;
  doc.font("bold").fontSize(9.5).fillColor(CLR.black).text(company.name, M, ly);
  ly = doc.y + 1.5;

  const phone = Array.isArray(company.phone)
    ? company.phone.join(" / ")
    : (company.phone ?? "");
  const stateCode = company.address?.statecode ?? "20";

  const sellerLines = [
    fullAddr(company.address),
    `Ph: ${phone}`,
    `GSTIN: ${company.gstin ?? ""}`,
    `HM No.: ${company.hallMarkNumber ?? ""}  |  State Code: ${stateCode}`,
    ...(company.email ? [`Email: ${company.email}`] : []),
  ];
  sellerLines.forEach((line) => {
    doc
      .font("normal")
      .fontSize(7.5)
      .fillColor(CLR.mid)
      .text(line, M, ly, { width: midX - M - 12 });
    ly = doc.y + 1.2;
  });
  const leftEndY = ly;

  // ── RIGHT: Invoice metadata + Customer
  let ry = topY;
  doc
    .font("bold")
    .fontSize(7.5)
    .fillColor(CLR.dark)
    .text(`Invoice No: ${invoice.invoiceNumber ?? ""}`, midX, ry, {
      lineBreak: false,
    });
  doc
    .font("normal")
    .fontSize(7)
    .fillColor(CLR.mid)
    .text(
      `  |  Date: ${fmtDate(invoice.createdAt)}  |  FY: ${fmtYear(invoice.createdAt)}`,
      doc.x,
      ry + 0.3,
      { lineBreak: false },
    );

  ry += 11;
  doc
    .font("normal")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text("Tax Payable on Reverse Charge: No", midX, ry, { lineBreak: false });

  ry += 12;
  doc
    .font("bold")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text("CUSTOMER DETAILS", midX, ry, { characterSpacing: 0.7 });
  ry = doc.y + 2;

  doc
    .font("bold")
    .fontSize(9.5)
    .fillColor(CLR.black)
    .text(invoice.customer?.name ?? "", midX, ry);
  ry = doc.y + 1.5;

  const custState = invoice.customer?.state ?? company.address?.state ?? "";
  const custStateCode = invoice.customer?.statecode ?? company.address?.statecode ?? "";
  const custLines = [
    invoice.customer?.address ?? "",
    `Place of Supply: ${custState}${custStateCode ? ` (${custStateCode})` : ""}`,
    `Ph: ${invoice.customer?.phone ?? ""}`,
    ...(invoice.customer?.pan
      ? [`PAN: ${String(invoice.customer.pan).toUpperCase()}`]
      : []),
  ].filter(Boolean);

  custLines.forEach((line) => {
    doc
      .font("normal")
      .fontSize(7.5)
      .fillColor(CLR.mid)
      .text(line, midX, ry, { width: PAGE_W - M - midX - 4 });
    ry = doc.y + 1.2;
  });
  const rightEndY = ry;

  const sectionH = Math.max(leftEndY, rightEndY) - topY + 6;

  // Vertical divider between columns
  vline(doc, midX - 8, topY - 4, topY + sectionH + 4, 0.4, CLR.rule);

  hline(doc, topY + sectionH + 4, M, PAGE_W - M, 0.7, CLR.ruleHard);
  doc.y = topY + sectionH + 18;
};

// ─── 3. ITEMS TABLE ──────────────────────────────────────────────────────────
const buildRows = (invoice, rate) =>
  (invoice.items ?? []).map((item) => {
    const metalVal = Number(item.total) || 0;
    const makingCharges = Number(item.makingCharges) || 0;
    const otherCharges = Number(item.otherCharges) || 0;
    const baseAmount = metalVal + makingCharges;
    const gst = calcGST(baseAmount, rate);
    const grossWt = Number(item.grossWeight ?? item.weight ?? 0).toFixed(3);
    const metalWt = Number(item.weight ?? 0).toFixed(3);
    const goldRate = Number(item.rate ?? 0) * 10;
    const desc = item.huid
      ? `${item.name ?? ""} (${item.huid})`
      : (item.name ?? "");

    return [
      categories[item.category] ?? "", // COL.TYPE     0
      desc, // COL.NAME     1
      item.hsnNumber ?? "", // COL.HSN      2
      item.karat ?? "", // COL.KARAT    3
      `${item.quantity ?? 1}N`, // COL.QTY      4
      grossWt, // COL.GROSS_WT 5
      metalWt, // COL.METAL_WT 6
      fmtIntIN(goldRate), // COL.RATE     7
      fmtIN(makingCharges), // COL.VADD     8
      fmtIN(gst), // COL.SGST     9
      fmtIN(gst), // COL.CGST     10
      fmtIN(baseAmount + gst * 2 + otherCharges), // COL.AMOUNT   11
    ];
  });

const generateItemsTable = (doc, invoice, company) => {
  const rate = getGSTRate(invoice, company);
  const rows = buildRows(invoice, rate);
  const rateLabel = `${rate.toFixed(2)}%`;

  const cols = [
    { label: "Type", w: 28, align: "center" },
    { label: "HSN", w: 30, align: "center" },
    { label: "Product Description", w: 96, align: "left" },
    { label: "Purity", w: 34, align: "center" },
    { label: "Qty", w: 22, align: "center" },
    { label: "Gross\nWt (g)", w: 40, align: "right" },
    { label: "Net\nWt (g)", w: 40, align: "right" },
    { label: "Rate\n(₹/10g)", w: 46, align: "right" },
    { label: "VADD\n(₹)", w: 46, align: "right" },
    { label: `CGST\n${rateLabel}`, w: 42, align: "right" },
    { label: `SGST\n${rateLabel}`, w: 42, align: "right" },
    { label: "Product Value\n(₹)", w: 73, align: "right" },
  ];
  const tableX = M - 8;
  const tableW = CONTENT_W + 16;
  cols[cols.length - 1].w += tableW - cols.reduce((s, c) => s + c.w, 0);

  const displayRows = rows.map((r) => [
    r[COL.TYPE],
    r[COL.HSN],
    r[COL.NAME],
    r[COL.KARAT],
    r[COL.QTY],
    r[COL.GROSS_WT],
    r[COL.METAL_WT],
    r[COL.RATE],
    r[COL.VADD],
    r[COL.SGST],
    r[COL.CGST],
    r[COL.AMOUNT],
  ]);

  const HEADER_H = 26;
  const ROW_H = 21;
  let y = doc.y;
  const tableTop = y;

  // ── Header
  fillRect(doc, tableX, y, tableW, HEADER_H, CLR.bgHead);
  hline(doc, y + HEADER_H, tableX, tableX + tableW, 0.8, CLR.ruleHard);

  let x = tableX;
  cols.forEach((col) => {
    const lines = col.label.split("\n");
    const lineH = 8.5;
    const totalH = lines.length * lineH;
    let ty = y + (HEADER_H - totalH) / 2 + 1;
    lines.forEach((line) => {
      doc
        .font("bold")
        .fontSize(6.5)
        .fillColor(CLR.dark)
        .text(line, x + 2, ty, {
          width: col.w - 4,
          align: col.align,
          lineBreak: false,
        });
      ty += lineH;
    });
    x += col.w;
  });

  // ── Data rows (calmer font hierarchy: only Product Value is semiBold)
  y += HEADER_H;
  displayRows.forEach((row, ri) => {
    fillRect(
      doc,
      tableX,
      y,
      tableW,
      ROW_H,
      ri % 2 === 0 ? CLR.white : CLR.bgStripe,
    );
    hline(doc, y, tableX, tableX + tableW, 0.3, CLR.rule);

    x = tableX;
    cols.forEach((col, ci) => {
      doc
        .font(ci === 11 ? "semiBold" : "normal")
        .fontSize(7.5)
        .fillColor(CLR.dark)
        .text(String(row[ci] ?? ""), x + 3, y + 6.5, {
          width: col.w - 6,
          align: col.align,
          lineBreak: false,
        });
      x += col.w;
    });
    y += ROW_H;
  });

  // ── Totals row (all numeric columns summed)
  fillRect(doc, tableX, y, tableW, ROW_H, CLR.bgHead);
  hline(doc, y, tableX, tableX + tableW, 0.8, CLR.ruleHard);

  const totalQty = (invoice.items ?? []).reduce(
    (s, i) => s + Number(i.quantity ?? 1),
    0,
  );
  const totalGrossW = colTotal(rows, COL.GROSS_WT).toFixed(3);
  const totalNetW = colTotal(rows, COL.METAL_WT).toFixed(3);
  const totalVadd = colTotal(rows, COL.VADD);
  const totalCgst = colTotal(rows, COL.SGST);
  const totalSgst = colTotal(rows, COL.CGST);
  const totalAmt = colTotal(rows, COL.AMOUNT);

  const totalsDisplay = [
    "",
    "",
    "Total",
    "",
    `${totalQty}N`,
    totalGrossW,
    totalNetW,
    "",
    fmtIN(totalVadd),
    fmtIN(totalCgst),
    fmtIN(totalSgst),
    fmtIN(totalAmt),
  ];

  x = tableX;
  cols.forEach((col, ci) => {
    const val = totalsDisplay[ci];
    if (val) {
      doc
        .font("bold")
        .fontSize(7.5)
        .fillColor(CLR.dark)
        .text(val, x + 3, y + 6.5, {
          width: col.w - 6,
          align: ci === 2 ? "left" : col.align,
          lineBreak: false,
        });
    }
    x += col.w;
  });

  y += ROW_H;
  hline(doc, y, tableX, tableX + tableW, 0.8, CLR.ruleHard);

  // Outer border + vertical column dividers
  strokeRect(doc, tableX, tableTop, tableW, y - tableTop, CLR.ruleHard, 0.5);
  x = tableX;
  cols.slice(0, -1).forEach((col) => {
    x += col.w;
    vline(doc, x, tableTop, y, 0.3, CLR.rule);
  });

  doc.y = y + 12;

  // ── Totals calculation
  const otherChargesTotal = (invoice.items ?? []).reduce(
    (sum, i) => sum + (Number(i.otherCharges) || 0),
    0,
  );
  const netInvoice = totalAmt;
  const rateMulti = 1 + (rate / 100) * 2;
  const preGSTTotal = (netInvoice - otherChargesTotal) / rateMulti;
  const gstAmt = calcGST(preGSTTotal, rate);
  const rounded = roundOff(netInvoice);

  drawTotalsSection(doc, {
    tableX,
    tableW,
    rate,
    preGSTTotal,
    gstAmt,
    otherChargesTotal,
    rounded,
    invoice,
  });

  return rounded.rounded;
};

// ─── 4. TOTALS SECTION ───────────────────────────────────────────────────────
const drawTotalsSection = (
  doc,
  {
    tableX,
    tableW,
    rate,
    preGSTTotal,
    gstAmt,
    otherChargesTotal,
    rounded,
    invoice,
  },
) => {
  const y0 = doc.y;
  const leftW = tableW * 0.55;
  const rightW = tableW - leftW;
  const rightX = tableX + leftW;

  // ── LEFT: Payment details
  doc
    .font("bold")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text("PAYMENT DETAILS", tableX + 4, y0, { characterSpacing: 0.7 });

  const PAY_H = 16;
  const payTop = doc.y + 3;

  const payCols = [
    { label: "Payment Mode", w: leftW * 0.34 },
    { label: "Customer", w: leftW * 0.38 },
    { label: "Amount (₹)", w: leftW * 0.28 },
  ];
  payCols[payCols.length - 1].w += leftW - payCols.reduce((s, c) => s + c.w, 0);

  fillRect(doc, tableX, payTop, leftW, PAY_H, CLR.bgHead);
  hline(doc, payTop + PAY_H, tableX, tableX + leftW, 0.5, CLR.ruleHard);
  strokeRect(doc, tableX, payTop, leftW, PAY_H * 3, CLR.rule, 0.4);

  let px = tableX;
  payCols.forEach((pc) => {
    doc
      .font("bold")
      .fontSize(6.5)
      .fillColor(CLR.dark)
      .text(pc.label, px + 2, payTop + 5, {
        width: pc.w - 4,
        align: "center",
        lineBreak: false,
      });
    px += pc.w;
  });

  const custName = invoice.customer?.name ?? "";
  const payData = ["Cash / UPI", custName, fmtIN(rounded.rounded)];
  const payTotR = ["Total Amount Paid", "", fmtIN(rounded.rounded)];

  [payData, payTotR].forEach((row, ri) => {
    const rowY = payTop + PAY_H + ri * PAY_H;
    if (ri === 1) {
      fillRect(doc, tableX, rowY, leftW, PAY_H, CLR.bgHead);
      hline(doc, rowY, tableX, tableX + leftW, 0.5, CLR.ruleHard);
    }
    px = tableX;
    payCols.forEach((pc, ci) => {
      doc
        .font(ri === 1 ? "bold" : "normal")
        .fontSize(7.5)
        .fillColor(CLR.dark)
        .text(String(row[ci] ?? ""), px + 2, rowY + 4.5, {
          width: pc.w - 4,
          align: "center",
          lineBreak: false,
        });
      px += pc.w;
    });
  });

  // ── RIGHT: Charges breakdown
  const chargeRows = [
    {
      label: "Taxable Amount",
      val: `${CURRENCY} ${fmtIN(preGSTTotal)}`,
      bold: false,
    },
    {
      label: `CGST @ ${rate.toFixed(2)}%`,
      val: `${CURRENCY} ${fmtIN(gstAmt)}`,
      bold: false,
    },
    {
      label: `SGST @ ${rate.toFixed(2)}%`,
      val: `${CURRENCY} ${fmtIN(gstAmt)}`,
      bold: false,
    },
    {
      label: "Other Charges",
      val: `${CURRENCY} ${fmtIN(otherChargesTotal)}`,
      bold: false,
    },
    { label: "Round Off", val: `${CURRENCY} ${rounded.display}`, bold: false },
    {
      label: "Total Amount to be Paid",
      val: `${CURRENCY} ${fmtIN(rounded.rounded)}`,
      bold: true,
    },
  ];

  const CR_H = 15;

  chargeRows.forEach((cr, i) => {
    let cry = y0 + i * CR_H;
    const isLast = i === chargeRows.length - 1;

    if (isLast) {
      cry += 8;
      fillRect(doc, rightX, cry, rightW, CR_H + 3, CLR.bgHead);
      hline(doc, cry, rightX, rightX + rightW, 0.8, CLR.dark);
    }

    doc
      .font(cr.bold ? "bold" : "normal")
      .fontSize(isLast ? 8 : 7.5)
      .fillColor(isLast ? CLR.black : CLR.mid)
      .text(cr.label, rightX + 6, cry + (isLast ? 4 : 2), {
        width: rightW * 0.6,
        lineBreak: false,
      });

    doc
      .font(cr.bold ? "bold" : "semiBold")
      .fontSize(isLast ? 8 : 7.5)
      .fillColor(isLast ? CLR.black : CLR.dark)
      .text(cr.val, rightX + 6, cry + (isLast ? 4 : 2), {
        width: rightW - 12,
        align: "right",
        lineBreak: false,
      });

    if (isLast)
      hline(doc, cry + CR_H + 3, rightX, rightX + rightW, 0.8, CLR.dark);
  });

  const sectionBottom = y0 + chargeRows.length * CR_H + 10;

  // Vertical divider between payment (left) and charges (right)
  vline(doc, rightX, y0 - 12, sectionBottom + 34, 0.4, CLR.rule);

  // ── Amount in words
  doc
    .font("bold")
    .fontSize(7)
    .fillColor(CLR.mid)
    .text("Amount in Words: ", rightX + 6, sectionBottom + 8, {
      continued: true,
      width: rightW - 12,
    })
    .font("semiBold")
    .fillColor(CLR.dark)
    .text(convertAmountToIndianWords(rounded.rounded), { width: rightW - 12 });

  hline(doc, sectionBottom + 34, tableX, tableX + tableW, 0.7, CLR.ruleHard);
  doc.y = sectionBottom + 40;
};

// ─── 5. FOOTER ───────────────────────────────────────────────────────────────
const generateFooter = (doc, company, invoice, qrBuffer = null) => {
  const FOOTER_TOP = PAGE_H - FOOTER_H - 28;
  if (doc.y > FOOTER_TOP - 10) doc.addPage();
  doc.y = FOOTER_TOP;

  hline(doc, FOOTER_TOP, M, PAGE_W - M, 0.7, CLR.ruleHard);

  const tcW = CONTENT_W * 0.6;
  const sigW = CONTENT_W - tcW - 10;
  const sigX = M + tcW + 10;

  const qrSize = 64;
  const termsW = qrBuffer ? tcW - qrSize - 16 : tcW - 6;

  // ── Terms & Conditions
  doc
    .font("bold")
    .fontSize(7)
    .fillColor(CLR.dark)
    .text("Terms & Conditions:", M, FOOTER_TOP + 8);

  const terms = company.termsConditions ?? [];
  terms.forEach((term, i) => {
    doc
      .font("normal")
      .fontSize(6.5)
      .fillColor(CLR.mid)
      .text(`${i + 1}. ${term}`, M, doc.y + 1.5, { width: termsW });
  });

  // ── QR code box (between Terms & Conditions and Signatory)
  if (qrBuffer) {
    const qrX = M + tcW - qrSize - 6;
    const qrY = FOOTER_TOP + 10;
    const qrMode = company.invoiceSettings?.qrMode ?? "off";
    const qrCaptions = {
      upi: "Scan to Pay (UPI)",
      invoice_details: "Invoice Details",
      google_review: "Review Us",
      whatsapp: "WhatsApp Us",
    };
    const qrCaption = qrCaptions[qrMode] ?? "Scan QR";

    strokeRect(doc, qrX - 3, qrY - 3, qrSize + 6, qrSize + 16, CLR.rule, 0.4);
    doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
    doc
      .font("semiBold")
      .fontSize(5.8)
      .fillColor(CLR.mid)
      .text(qrCaption, qrX - 2, qrY + qrSize + 3, {
        width: qrSize + 4,
        align: "center",
        lineBreak: false,
      });
  }

  // Customer acknowledgement line
  doc
    .font("normal")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text(
      "Read & understood. Agreed to terms and conditions.",
      M,
      FOOTER_TOP + FOOTER_H - 38,
      { width: tcW },
    );
  doc
    .font("semiBold")
    .fontSize(7)
    .fillColor(CLR.dark)
    .text(`Customer: ${invoice?.customer?.name ?? ""}`, M, doc.y + 2);

  // ── Authorised signatory box (fixed stamp clearance)
  const sigBoxY = FOOTER_TOP + 8;
  const sigBoxH = 84;
  strokeRect(doc, sigX, sigBoxY, sigW, sigBoxH, CLR.rule, 0.4);

  doc
    .font("bold")
    .fontSize(7.5)
    .fillColor(CLR.dark)
    .text(`For ${company.name}`, sigX, sigBoxY + 6, {
      width: sigW,
      align: "center",
    });

  const logoPath = path.join(IMAGE_PATH, "logo.png");
  if (fs.existsSync(logoPath)) {
    // Fit strictly within 46x46 above "Authorised Signatory" so it never overlaps
    doc.image(logoPath, sigX + (sigW - 46) / 2, sigBoxY + 20, {
      fit: [46, 46],
      align: "center",
      valign: "center",
    });
  }

  doc
    .font("normal")
    .fontSize(6.5)
    .fillColor(CLR.light)
    .text("Authorised Signatory", sigX, sigBoxY + sigBoxH - 12, {
      width: sigW,
      align: "center",
    });

  // ── Bank details box
  if (company.bank) {
    const bankFields = [
      { label: "Bank", value: company.bank.bankName ?? "" },
      { label: "Branch", value: company.bank.branch ?? "" },
      { label: "A/C No", value: company.bank.accountNumber ?? "" },
      { label: "Holder Name", value: company.bank.holderName ?? "" },
      { label: "IFSC", value: company.bank.ifsc ?? "" },
    ];
    const LINE_H = 12;
    const bankBoxH = 16 + bankFields.length * LINE_H + 4;
    const bankY = sigBoxY + sigBoxH + 6;

    strokeRect(doc, sigX, bankY, sigW, bankBoxH, CLR.rule, 0.4);
    doc
      .font("bold")
      .fontSize(6.8)
      .fillColor(CLR.dark)
      .text("Bank Details", sigX, bankY + 5, {
        width: sigW,
        align: "center",
        characterSpacing: 0.4,
      });

    bankFields.forEach(({ label, value }, i) => {
      const fy = bankY + 17 + i * LINE_H;
      doc
        .font("semiBold")
        .fontSize(6.6)
        .fillColor(CLR.mid)
        .text(`${label}: `, sigX + 6, fy, {
          continued: true,
          lineBreak: false,
        });
      doc
        .font("normal")
        .fontSize(6.6)
        .fillColor(CLR.dark)
        .text(value, { lineBreak: false });
    });
  }
};

// ─── Watermark (subtle, drawn behind content) ────────────────────────────────
const drawWatermark = (doc, company) => {
  const settings = company.invoiceSettings ?? {};
  const requestedMode = settings.watermarkMode ?? "text";
  if (requestedMode === "off") return;

  const logoPath = path.join(IMAGE_PATH, "invoice_logo.png");
  const mode =
    requestedMode === "logo" && fs.existsSync(logoPath) ? "logo" : "text";

  const rawOpacity = Number(settings.watermarkOpacity);
  const opacity = Number.isFinite(rawOpacity)
    ? Math.min(0.25, Math.max(0.04, rawOpacity))
    : 0.1;

  doc.save();
  doc.opacity(opacity);

  if (mode === "logo") {
    const size = 240;
    const x = (PAGE_W - size) / 2;
    const y = (PAGE_H - size) / 2;
    doc.image(logoPath, x, y, { width: size });
  } else {
    const text = (company.name ?? "").toUpperCase();
    doc.translate(PAGE_W / 2, PAGE_H / 2);
    doc.rotate(-35);
    doc
      .font("heading")
      .fontSize(42)
      .fillColor(CLR.gold)
      .text(text, -260, -24, {
        width: 520,
        align: "center",
        lineBreak: false,
      });
  }

  doc.restore();
};

// ─── 6. Outer border ─────────────────────────────────────────────────────────
const drawOuterBorder = (doc) =>
  strokeRect(
    doc,
    M - 8,
    M - 8,
    PAGE_W - (M - 8) * 2,
    PAGE_H - (M - 8) * 2,
    CLR.rule,
    0.4,
  );

// ─── PUBLIC API ───────────────────────────────────────────────────────────────
const INVOICE_DIR = path.join(process.cwd(), "src", "public", "invoices");

export const createPDF = async (invoice, res = null) => {
  let company = invoice._company ?? null;
  if (!company) {
    company = await CompanyModel.findById(invoice.companyId)
      .populate("address")
      .populate("bank")
      .lean();
  }
  if (!company) throw new Error("Company not found: " + invoice.companyId);

  const doc = new PDFDocument({ size: "A4", margin: 0, layout: "portrait" });
  registerFonts(doc);

  const fileName = `${invoice.invoiceNumber}.pdf`;
  let filePath = null;
  let diskStream = null;
  let fullPath = null;
  const companyId = company._id.toString();

  if (res) {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    doc.pipe(res);
  } else {
    fullPath = path.join(INVOICE_DIR, companyId, fileName);
    logger.info("File path for invoice " + fullPath);
    filePath = `invoices/${companyId}/${fileName}`;
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    diskStream = fs.createWriteStream(fullPath);
    doc.pipe(diskStream);
  }

  const qrBuffer = await generateQrBuffer(
    invoice,
    company,
    invoice.totalAmount,
  );

  try {
    doc.y = M;
    drawWatermark(doc, company);
    generateHeader(doc, company);
    generateCustomerInfo(doc, invoice, company);
    generateItemsTable(doc, invoice, company);
    generateFooter(doc, company, invoice, qrBuffer);
    drawOuterBorder(doc);
  } finally {
    doc.end();
  }

  if (diskStream) {
    await new Promise((resolve, reject) => {
      diskStream.on("finish", resolve);
      diskStream.on("error", reject);
    });
    return { fullPath, filePath, fileName, companyId: company._id };
  }

  return { fileName };
};

const buildQrPayload = (invoice, company, finalAmount) => {
  const settings = company.invoiceSettings ?? {};
  const mode = settings.qrMode ?? "off";
  const link = String(settings.qrLink ?? "").trim();

  if (mode === "off") return null;

  if (mode === "upi") {
    const upiId = link || company.upiId || process.env.SHOP_UPI_ID;
    if (!upiId) return null;
    const pn = encodeURIComponent(company.name ?? "Jewellers");
    const am = Math.round(Number(finalAmount || 0)).toFixed(2);
    const tn = encodeURIComponent(invoice.invoiceNumber ?? "Invoice");
    return `upi://pay?pa=${upiId}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
  }

  if (mode === "google_review") {
    return link || null;
  }

  if (mode === "whatsapp") {
    const digits = link.replace(/\D/g, "");
    if (!digits) return null;
    const msg = encodeURIComponent(
      `Hi ${company.name ?? ""}, query regarding invoice ${invoice.invoiceNumber ?? ""}.`,
    );
    return `https://wa.me/${digits}?text=${msg}`;
  }

  const lines = [
    `STORE: ${company.name ?? ""}`,
    `GSTIN: ${company.gstin ?? ""}`,
    `INVOICE NO: ${invoice.invoiceNumber ?? ""}`,
    `DATE: ${fmtDate(invoice.createdAt)}`,
    `VALUE: ${fmtIN(Math.round(Number(finalAmount || 0)))}`,
    `CUSTOMER: ${invoice.customer?.name ?? ""}`,
  ];
  if (invoice.customer?.pan) {
    lines.push(`PAN: ${String(invoice.customer.pan).toUpperCase()}`);
  }
  return lines.join("\n");
};

const generateQrBuffer = async (invoice, company, finalAmount) => {
  try {
    const payload = buildQrPayload(invoice, company, finalAmount);
    if (!payload) return null;
    return await QRCode.toBuffer(payload, {
      type: "png",
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: CLR.black, light: CLR.white },
    });
  } catch (err) {
    logger.warn("QR generation failed: " + err.message);
    return null;
  }
};