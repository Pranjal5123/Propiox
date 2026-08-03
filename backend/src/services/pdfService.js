import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import { Settings, Quote, Invoice, Payment } from '../models/index.js';
import { update } from '../config/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_ROOT = path.join(__dirname, '../../uploads');
const BACKEND_ASSETS_ROOT = path.join(__dirname, '../../assets');
const FRONTEND_PUBLIC_ROOT = path.join(__dirname, '../../../frontend/public');

/** Invoice PDF branding — EP_LOGO from frontend/public (also copied to backend/assets for deploy). */
const INVOICE_LOGO_BASENAME = 'EP_LOGO';

const INVOICE_LOGO_EXTENSIONS = ['.jpeg', '.jpg', '.png', '.webp'];

async function loadPdfSettings() {
  const rows = await Settings.listAll();
  const map = {};
  for (const row of rows) {
    map[row.settingKey] = row.settingValue ?? '';
  }

  let currencySymbol = (map.currency_symbol || '₹').trim();
  let currencyCode = (map.currency_code || 'INR').trim().toUpperCase();
  const symUpper = currencySymbol.toUpperCase();
  // ERP PDFs default to Indian Rupee — override legacy USD / $ from settings
  if (
    currencyCode === 'USD' ||
    currencySymbol === '$' ||
    symUpper === 'USD'
  ) {
    currencySymbol = '₹';
    currencyCode = 'INR';
  }

  return {
    companyName:
      map.company_name || map.propix_app_company_name || map.Propiox_app_company_name || 'Propiox',
    companyAddress: map.company_address || '',
    companyPhone: map.company_phone || map.propix_app_company_phone || map.Propiox_app_company_phone || '',
    companyEmail: map.company_email || map.propix_app_company_email || map.Propiox_app_company_email || '',
    companyWebsite: map.company_website || '',
    companyLogo:
      map.propix_app_company_logo || map.Propiox_app_company_logo || map.company_logo || '',
    currencySymbol,
    currencyCode,
    currencyPosition: map.currency_position || 'before',
    decimalSeparator: map.decimal_separator || '.',
    thousandSeparator: map.thousand_separator || ',',
    centPrecision: Number(map.cent_precision) || 2,
  };
}

function formatMoney(amount, settings) {
  const precision = settings.centPrecision;
  const num = Number(amount || 0).toFixed(precision);
  const parts = num.split('.');
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, settings.thousandSeparator);
  const formatted =
    parts.length > 1 ? `${intPart}${settings.decimalSeparator}${parts[1]}` : intPart;

  if (settings.currencyPosition === 'after') {
    return `${formatted} ${settings.currencySymbol}`;
  }
  return `${settings.currencySymbol}${formatted}`;
}

function formatDate(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-GB');
}

function getClientLabel(client) {
  if (!client) return 'Client';
  return client.company || 'Client';
}

function getClientContact(client) {
  if (!client) return [];
  const lines = [];
  const person = [client.managerName, client.managerSurname].filter(Boolean).join(' ');
  if (person) lines.push(person);
  if (client.address) lines.push(client.address);
  if (client.email) lines.push(client.email);
  if (client.phone) lines.push(client.phone);
  return lines;
}

function writePdfToFile(doc, filePath) {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    doc.end();
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
    doc.on('error', reject);
  });
}

function resolveUploadPath(relativePath) {
  if (!relativePath) return null;
  const normalized = String(relativePath).replace(/^\/uploads\/?/, '').replace(/^uploads\/?/, '');
  if (!normalized) return null;
  const fullPath = path.join(UPLOADS_ROOT, normalized);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

function resolveInvoiceLogoPath() {
  const searchDirs = [BACKEND_ASSETS_ROOT, FRONTEND_PUBLIC_ROOT];
  for (const dir of searchDirs) {
    for (const ext of INVOICE_LOGO_EXTENSIONS) {
      const candidate = path.join(dir, `${INVOICE_LOGO_BASENAME}${ext}`);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

function drawCompanyHeader(doc, settings, options = {}) {
  const marginLeft = doc.page.margins.left;
  const marginRight = doc.page.margins.right;
  const startY = doc.y;
  const logoBox = { width: 80, height: 50 };
  let textX = marginLeft;
  let headerBottom = startY;

  const logoPath =
    options.logoPath ||
    resolveUploadPath(settings.companyLogo);
  if (logoPath) {
    try {
      doc.image(logoPath, marginLeft, startY, {
        fit: [logoBox.width, logoBox.height],
        align: 'left',
        valign: 'top',
      });
      textX = marginLeft + logoBox.width + 14;
      headerBottom = startY + logoBox.height;
    } catch (error) {
      console.warn('Could not embed company logo in PDF:', error.message);
    }
  }

  const contentWidth = doc.page.width - marginRight - textX;

  doc.font('Helvetica-Bold').fontSize(18).text(settings.companyName, textX, startY, {
    width: contentWidth,
    align: 'left',
  });

  const nameBottom = doc.y;
  headerBottom = Math.max(headerBottom, nameBottom);

  doc.font('Helvetica').fontSize(9);
  const details = [
    settings.companyAddress,
    settings.companyPhone,
    settings.companyEmail,
    settings.companyWebsite,
  ].filter(Boolean);

  if (details.length) {
    doc.text(details.join(' | '), textX, nameBottom + 4, {
      width: contentWidth,
      align: 'left',
    });
    headerBottom = Math.max(headerBottom, doc.y);
  }

  doc.x = marginLeft;
  doc.y = headerBottom + 14;
}

function drawMetaBlock(doc, rows, startX, startY) {
  let y = startY;
  doc.font('Helvetica').fontSize(9);
  for (const [label, value] of rows) {
    doc.font('Helvetica-Bold').text(`${label}:`, startX, y, { continued: true, width: 120 });
    doc.font('Helvetica').text(` ${value ?? '—'}`);
    y = doc.y + 2;
  }
  return y;
}

function drawLineItems(doc, items, settings, startY) {
  const columns = [
    { label: 'Item', x: 50, width: 120 },
    { label: 'Description', x: 175, width: 150 },
    { label: 'Qty', x: 335, width: 40, align: 'right' },
    { label: 'Price', x: 385, width: 70, align: 'right' },
    { label: 'Total', x: 465, width: 80, align: 'right' },
  ];

  let y = startY;
  doc.font('Helvetica-Bold').fontSize(9);
  for (const col of columns) {
    doc.text(col.label, col.x, y, { width: col.width, align: col.align || 'left' });
  }
  y += 16;
  doc.moveTo(50, y).lineTo(545, y).strokeColor('#cccccc').stroke();
  y += 8;

  doc.font('Helvetica').fontSize(9);
  const safeItems = Array.isArray(items) ? items : [];

  if (!safeItems.length) {
    doc.text('No line items', 50, y);
    return doc.y + 10;
  }

  for (const item of safeItems) {
    if (y > 720) {
      doc.addPage();
      y = 50;
    }
    const qty = Number(item.quantity) || 0;
    const price = Number(item.price) || 0;
    const lineTotal = Number(item.total) || qty * price;

    doc.text(String(item.itemName || '—'), columns[0].x, y, { width: columns[0].width });
    doc.text(String(item.description || ''), columns[1].x, y, { width: columns[1].width });
    doc.text(String(qty), columns[2].x, y, { width: columns[2].width, align: 'right' });
    doc.text(formatMoney(price, settings), columns[3].x, y, {
      width: columns[3].width,
      align: 'right',
    });
    doc.text(formatMoney(lineTotal, settings), columns[4].x, y, {
      width: columns[4].width,
      align: 'right',
    });
    y += 18;
  }

  return y + 8;
}

function drawTotals(doc, record, settings, startY) {
  const xLabel = 380;
  const xValue = 465;
  let y = startY;

  const rows = [
    ['Sub Total', formatMoney(record.subTotal, settings)],
    [`Tax (${Number(record.taxRate) || 0}%)`, formatMoney(record.taxTotal, settings)],
    ['Total', formatMoney(record.total, settings)],
  ];

  doc.font('Helvetica').fontSize(9);
  for (const [label, value] of rows) {
    doc.text(label, xLabel, y, { width: 80, align: 'right' });
    doc.font('Helvetica-Bold').text(value, xValue, y, { width: 80, align: 'right' });
    doc.font('Helvetica');
    y += 16;
  }

  if (record.discount) {
    doc.text('Discount', xLabel, y, { width: 80, align: 'right' });
    doc.text(formatMoney(record.discount, settings), xValue, y, { width: 80, align: 'right' });
  }
}

async function buildErpDocumentPdf({ title, record, client, items, settings, extraMeta = [], logoPath }) {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  drawCompanyHeader(doc, settings, { logoPath });

  doc.font('Helvetica-Bold').fontSize(16).text(title);
  doc.moveDown(0.5);

  const metaY = doc.y;
  drawMetaBlock(
    doc,
    [
      ['Number', `${record.number}/${record.year}`],
      ['Date', formatDate(record.date)],
      ['Expiry', formatDate(record.expiredDate)],
      ['Status', record.status || 'draft'],
      ...extraMeta,
    ],
    50,
    metaY
  );

  doc.moveDown(1);
  doc.font('Helvetica-Bold').fontSize(10).text('Bill To');
  doc.font('Helvetica').fontSize(9);
  doc.text(getClientLabel(client));
  for (const line of getClientContact(client)) {
    doc.text(line);
  }

  doc.moveDown(1);
  const afterItemsY = drawLineItems(doc, items, settings, doc.y + 4);
  drawTotals(doc, record, settings, afterItemsY + 10);

  if (record.notes) {
    doc.moveDown(2);
    doc.font('Helvetica-Bold').fontSize(10).text('Notes');
    doc.font('Helvetica').fontSize(9).text(String(record.notes));
  }

  return doc;
}

async function savePdfPath(table, id, relativePath) {
  await update(table, { pdfPath: relativePath }, 'id = ?', [id]);
}

export async function generateQuotePdf(quoteId) {
  const quote = await Quote.findById(quoteId);
  if (!quote) return null;

  const settings = await loadPdfSettings();
  const doc = await buildErpDocumentPdf({
    title: 'QUOTE',
    record: quote,
    client: quote.client,
    items: quote.items,
    settings,
  });

  const relativePath = `quote/quote-${quoteId}.pdf`;
  const filePath = path.join(UPLOADS_ROOT, relativePath);
  await writePdfToFile(doc, filePath);
  await savePdfPath('quotes', quoteId, relativePath);
  return filePath;
}

export async function generateInvoicePdf(invoiceId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) return null;

  const settings = await loadPdfSettings();
  const invoiceLogoPath =
    resolveInvoiceLogoPath() || resolveUploadPath(settings.companyLogo);
  const doc = await buildErpDocumentPdf({
    title: 'INVOICE',
    record: invoice,
    client: invoice.client,
    items: invoice.items,
    settings,
    extraMeta: [['Payment Status', invoice.paymentStatus || invoice.status || '—']],
    logoPath: invoiceLogoPath,
  });

  const relativePath = `invoice/invoice-${invoiceId}.pdf`;
  const filePath = path.join(UPLOADS_ROOT, relativePath);
  await writePdfToFile(doc, filePath);
  await savePdfPath('invoices', invoiceId, relativePath);
  return filePath;
}

export async function generatePaymentPdf(paymentId) {
  const payment = await Payment.findById(paymentId);
  if (!payment) return null;

  const settings = await loadPdfSettings();
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  drawCompanyHeader(doc, settings);

  doc.font('Helvetica-Bold').fontSize(16).text('PAYMENT RECEIPT');
  doc.moveDown(0.5);

  drawMetaBlock(
    doc,
    [
      ['Payment #', `${payment.number}/${payment.year || new Date(payment.date).getFullYear()}`],
      ['Date', formatDate(payment.date)],
      ['Amount', formatMoney(payment.amount, settings)],
      ['Reference', payment.ref || '—'],
      ['Invoice', payment.invoice ? `${payment.invoice.number}/${payment.invoice.year}` : '—'],
      ['Client', payment.invoice?.clientName || '—'],
      ['Mode', payment.paymentMode?.name || '—'],
    ],
    50,
    doc.y
  );

  if (payment.description) {
    doc.moveDown(1.5);
    doc.font('Helvetica-Bold').fontSize(10).text('Description');
    doc.font('Helvetica').fontSize(9).text(String(payment.description));
  }

  const relativePath = `payment/payment-${paymentId}.pdf`;
  const filePath = path.join(UPLOADS_ROOT, relativePath);
  await writePdfToFile(doc, filePath);
  return filePath;
}

const GENERATORS = {
  quote: generateQuotePdf,
  invoice: generateInvoicePdf,
  payment: generatePaymentPdf,
};

export async function ensureEntityPdf(entity, id) {
  const generator = GENERATORS[entity];
  if (!generator) return null;
  return generator(Number(id));
}

export function parseDownloadFilename(entity, filename) {
  const pattern = new RegExp(`^${entity}-(\\d+)\\.pdf$`, 'i');
  const match = String(filename || '').match(pattern);
  if (!match) return null;
  return Number(match[1]);
}

export function getExpectedFilename(entity, id) {
  return `${entity}-${id}.pdf`;
}
