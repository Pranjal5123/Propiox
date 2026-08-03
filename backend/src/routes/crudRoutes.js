import express from 'express';
import fs from 'fs';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  getModel, 
  Lead,
  Invoice, 
  InvoiceItem, 
  Quote, 
  QuoteItem, 
  Payment,
  Admin 
} from '../models/index.js';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import XLSX from 'xlsx';
import { normalizeIndianPhone } from '../services/phone.util.js';
import { isValidLeadSortKey } from '../utils/leadSort.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Ensure upload directory exists (fresh cloud deploys often have no uploads/ folder).
const uploadsDir = path.join(__dirname, '../../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf|doc|docx|xls|xlsx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    if (extname) {
      return cb(null, true);
    }
    cb(new Error('Invalid file type'));
  }
});

/** Multer wrapper so upload errors return JSON instead of crashing the request. */
function uploadSingle(fieldName) {
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (err) => {
      if (err) {
        const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        return res.status(status).json({
          success: false,
          message: err.message || 'File upload failed',
        });
      }
      next();
    });
  };
}

// Apply authentication to all routes
router.use(authenticate);

const ADMIN_USER_MANAGER_ROLES = ['admin', 'owner'];

function denyUnlessAdminUserManager(req, res, entity) {
  if (entity === 'admin' && !ADMIN_USER_MANAGER_ROLES.includes(req.admin?.role)) {
    res.status(403).json({ success: false, message: 'Insufficient permissions' });
    return false;
  }
  return true;
}

function sanitizeOrderBy(raw) {
  if (!raw || typeof raw !== 'string') return undefined;
  let trimmed;
  try {
    trimmed = decodeURIComponent(raw.trim());
  } catch {
    return undefined;
  }
  if (/[;()=]/.test(trimmed)) return undefined;
  const match = trimmed.match(
    /^([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)\s+(ASC|DESC)$/i
  );
  if (!match) return undefined;
  return `${match[1]} ${match[2].toUpperCase()}`;
}

// ============= BULK LEAD ROUTES (ADMIN ONLY) =============

router.post('/lead/bulk-create', authorize('admin', 'owner'), async (req, res) => {
  try {
    const inputLeads = Array.isArray(req.body?.leads) ? req.body.leads : [];
    const MAX_BULK_LEADS = 1000;
    if (!inputLeads.length) {
      return res.status(400).json({
        success: false,
        message: 'leads array is required',
      });
    }
    if (inputLeads.length > MAX_BULK_LEADS) {
      return res.status(400).json({
        success: false,
        message: `Maximum ${MAX_BULK_LEADS} leads allowed per bulk upload`,
      });
    }

    const requiredFields = ['name', 'company name', 'email', 'slab', 'service', 'source', 'contact number'];
    const sanitized = inputLeads.map((lead, index) => {
      const clean = { ...lead };
      for (const field of requiredFields) {
        if (!String(clean[field] || '').trim()) {
          throw new Error(`Missing required field "${field}" at row ${index + 1}`);
        }
      }

      const fullName = String(clean.name).trim();
      const [firstName, ...lastNameParts] = fullName.split(/\s+/).filter(Boolean);
      clean.firstName = firstName || fullName;
      clean.lastName = lastNameParts.join(' ') || '-';
      clean.email = String(clean.email).trim();
      clean.phone = String(clean['contact number']).trim();
      clean.company = String(clean['company name']).trim();
      clean.source = String(clean.source).trim();
      const slab = String(clean.slab).trim();
      const service = String(clean.service).trim();
      clean.notes = [`Slab: ${slab}`, `Service: ${service}`].join(' | ');

      delete clean.name;
      delete clean['company name'];
      delete clean['contact number'];
      delete clean.slab;
      delete clean.service;
      delete clean.jobTitle;
      delete clean.country;
      delete clean.priority;
      clean.pipeline_stage = 'New Lead';
      return clean;
    });

    const result = await Lead.createMany(sanitized, { admin: req.admin });

    res.json({
      success: true,
      result,
      message: `${result.length} leads created successfully`,
    });
  } catch (error) {
    console.error('Bulk create lead error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to bulk create leads',
    });
  }
});

router.post('/lead/bulk-delete', authorize('admin', 'owner'), async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length) {
      return res.status(400).json({
        success: false,
        message: 'ids array is required',
      });
    }

    const deletedCount = await Lead.deleteMany(ids, { admin: req.admin });
    res.json({
      success: true,
      result: { deletedCount },
      message: `${deletedCount} leads deleted successfully`,
    });
  } catch (error) {
    console.error('Bulk delete lead error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to bulk delete leads',
    });
  }
});

router.get('/lead/export-dispositions', authorize('admin', 'owner'), async (req, res) => {
  try {
    const rows = await Lead.getDispositionExportRows({ admin: req.admin });
    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'No assigned leads found to export',
      });
    }

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 8 },
      { wch: 22 },
      { wch: 14 },
      { wch: 26 },
      { wch: 18 },
      { wch: 12 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 26 },
      { wch: 36 },
      { wch: 20 },
      { wch: 20 },
      { wch: 22 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Lead Dispositions');
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const filename = `lead-dispositions-${new Date().toISOString().slice(0, 10)}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
  } catch (error) {
    console.error('Lead disposition export error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to export lead dispositions',
    });
  }
});

router.get('/lead/bulk-assign-preview', authorize('admin', 'owner'), async (req, res) => {
  try {
    const { q, fields, page, items, assignment, dispo, pipeline, assignedTo } = req.query;
    const result = await Lead.getBulkAssignPreview({
      q,
      fields,
      page: parseInt(page, 10) || 1,
      items: parseInt(items, 10) || 25,
      assignment,
      dispo,
      pipeline,
      assignedTo,
      admin: req.admin,
    });
    res.json({ success: true, result });
  } catch (error) {
    console.error('Bulk assign preview error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load assign preview',
    });
  }
});

router.post('/lead/bulk-assign', authorize('admin', 'owner'), async (req, res) => {
  try {
    const scope = String(req.body?.scope || 'selected').trim();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const salespersonId = Number(req.body?.salespersonId);
    const {
      q,
      fields,
      page,
      items,
      sortKey,
      orderBy,
      assignment,
      dispo,
      pipeline,
      assignedTo,
    } = req.body || {};

    if (!Number.isInteger(salespersonId) || salespersonId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid salespersonId is required',
      });
    }

    const listContext = {
      q,
      fields,
      page: parseInt(page, 10) || 1,
      items: parseInt(items, 10) || 25,
      sortKey,
      orderBy,
      assignment,
      dispo,
      pipeline,
      assignedTo,
      admin: req.admin,
    };

    const targetIds = await Lead.resolveBulkAssignIds(
      { scope, ids, ...listContext },
      { admin: req.admin }
    );

    if (!targetIds.length) {
      return res.status(400).json({
        success: false,
        message:
          scope === 'selected'
            ? 'No leads selected. Choose a selection option or pick leads from the table.'
            : 'No unassigned leads found for this selection.',
      });
    }

    const assignResult = await Lead.bulkAssign(targetIds, salespersonId, { admin: req.admin });
    const { updatedCount, skippedCount = 0, skipped = [] } = assignResult;

    let message = `${updatedCount} leads assigned successfully`;
    if (skippedCount > 0) {
      message = `${updatedCount} leads assigned. ${skippedCount} skipped (already assigned to another salesperson).`;
    }
    if (updatedCount === 0 && skippedCount > 0) {
      return res.status(400).json({
        success: false,
        result: { updatedCount, skippedCount, skipped },
        message:
          'None of the selected leads could be assigned. Each is already assigned to another salesperson.',
      });
    }

    res.json({
      success: true,
      result: { updatedCount, skippedCount, skipped },
      message,
    });
  } catch (error) {
    console.error('Bulk assign lead error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to bulk assign leads',
    });
  }
});

router.post('/lead/check-duplicate', async (req, res) => {
  try {
    const { email, phone, excludeId } = req.body || {};
    const duplicateCheck = await Lead.findDuplicatesForCreate(
      { email, phone, excludeId },
      { admin: req.admin }
    );

    res.json({
      success: true,
      duplicate: duplicateCheck.blocked,
      hiddenDuplicate: duplicateCheck.hiddenDuplicate,
      matches: duplicateCheck.matches,
    });
  } catch (error) {
    console.error('Lead duplicate check error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to check for duplicate leads',
    });
  }
});

router.get('/lead/dashboard-stats', async (req, res) => {
  try {
    const result = await Lead.getDashboardStats({ admin: req.admin });
    res.json({ success: true, result });
  } catch (error) {
    console.error('Lead dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load dashboard stats',
    });
  }
});

router.get('/lead/salesperson-reports', async (req, res) => {
  try {
    const result = await Lead.getSalespersonReports({ admin: req.admin });
    res.json({ success: true, result });
  } catch (error) {
    console.error('Salesperson reports error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load salesperson reports',
    });
  }
});

router.get('/lead/salesperson/:id/metrics', async (req, res) => {
  try {
    const salespersonId = Number(req.params.id);
    const result = await Lead.getSalespersonDetailMetrics(salespersonId, {
      admin: req.admin,
      date: req.query?.date,
    });
    res.json({ success: true, result });
  } catch (error) {
    console.error('Salesperson detail metrics error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load salesperson detail metrics',
    });
  }
});

router.get('/lead/salesperson/:id/report-export', async (req, res) => {
  try {
    const salespersonId = Number(req.params.id);
    const reportDate =
      typeof req.query?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10);

    const result = await Lead.getSalespersonDetailMetrics(salespersonId, {
      admin: req.admin,
      date: reportDate,
    });

    const csv = Lead.buildSalespersonReportCsv(result);
    const code = result?.salesperson?.salespersonCode || salespersonId;
    const filename = `salesperson-report-${code}-${reportDate}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    console.error('Salesperson report export error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to export salesperson report',
    });
  }
});

router.post('/lead/bulk-unassign', authorize('admin', 'owner'), async (req, res) => {
  try {
    const scope = String(req.body?.scope || 'selected').trim();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const salespersonId =
      req.body?.salespersonId != null && req.body?.salespersonId !== ''
        ? Number(req.body.salespersonId)
        : null;
    const {
      q,
      fields,
      page,
      items,
      sortKey,
      orderBy,
      assignment,
      dispo,
      pipeline,
      assignedTo,
    } = req.body || {};

    if (scope === 'all_for_salesperson' && (!Number.isInteger(salespersonId) || salespersonId <= 0)) {
      return res.status(400).json({
        success: false,
        message: 'Valid salespersonId is required to unassign all leads for a salesperson',
      });
    }

    const listContext = {
      q,
      fields,
      page: parseInt(page, 10) || 1,
      items: parseInt(items, 10) || 25,
      sortKey,
      orderBy,
      assignment,
      dispo,
      pipeline,
      assignedTo,
      admin: req.admin,
    };

    const targetIds = await Lead.resolveBulkUnassignIds(
      { scope, ids, salespersonId, ...listContext },
      { admin: req.admin }
    );

    if (!targetIds.length) {
      return res.status(400).json({
        success: false,
        message:
          scope === 'selected'
            ? 'No assigned leads selected. Choose assigned leads or use unassign all for a salesperson.'
            : 'No assigned leads found for this selection.',
      });
    }

    const unassignResult = await Lead.bulkUnassign(targetIds, {
      admin: req.admin,
      salespersonId: scope === 'all_for_salesperson' ? salespersonId : null,
    });
    const { updatedCount, skippedCount = 0, skipped = [] } = unassignResult;

    let message = `${updatedCount} lead${updatedCount === 1 ? '' : 's'} unassigned successfully`;
    if (skippedCount > 0) {
      message = `${updatedCount} lead${updatedCount === 1 ? '' : 's'} unassigned. ${skippedCount} skipped.`;
    }
    if (updatedCount === 0) {
      return res.status(400).json({
        success: false,
        result: { updatedCount, skippedCount, skipped },
        message: 'None of the selected leads could be unassigned.',
      });
    }

    res.json({
      success: true,
      result: { updatedCount, skippedCount, skipped },
      message,
    });
  } catch (error) {
    console.error('Bulk unassign lead error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to unassign leads',
    });
  }
});

router.get('/lead/notification-feed', async (req, res) => {
  try {
    const result = await Lead.getNotificationFeed({ admin: req.admin });
    res.json({ success: true, result });
  } catch (error) {
    console.error('Lead notification feed error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load notifications',
    });
  }
});

router.get('/admin/salesperson-ids', authorize('admin', 'owner'), async (req, res) => {
  try {
    const result = await Admin.listSalespersonsWithCodes();
    res.json({
      success: true,
      result,
      message: `${result.length} salesperson ID(s) loaded`,
    });
  } catch (error) {
    console.error('Salesperson IDs list error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load salesperson IDs',
    });
  }
});

/**
 * Helper function to calculate invoice/quote totals
 */
const calculateTotals = (items, taxRate) => {
  const subTotal = items.reduce((sum, item) => {
    return sum + (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0);
  }, 0);
  
  const taxTotal = subTotal * (parseFloat(taxRate) || 0) / 100;
  const total = subTotal + taxTotal;
  
  return { subTotal, taxTotal, total };
};

const normalizeLineItems = (items = []) =>
  items
    .filter((item) => item && String(item.itemName || '').trim())
    .map((item) => ({
      itemName: String(item.itemName).trim(),
      description: item.description ?? '',
      quantity: Number(item.quantity) || 1,
      price: Number(item.price) || 0,
    }));

const buildQuotePayload = (data, client, totals, adminId = null) => {
  const payload = {
    number: parseInt(data.number, 10),
    year: parseInt(data.year, 10),
    date: data.date,
    expiredDate: data.expiredDate,
    client_id: client?.id ?? client,
    status: data.status || 'draft',
    notes: data.notes ?? null,
    taxRate: parseFloat(data.taxRate) || 0,
    subTotal: totals.subTotal,
    taxTotal: totals.taxTotal,
    total: totals.total,
    discount: parseFloat(data.discount) || 0,
  };

  if (adminId != null) {
    payload.created_by = adminId;
  }

  return payload;
};

// Entities whose DB tables include a created_by column
const ENTITIES_WITH_CREATED_BY = new Set([
  'client',
  'customer',
  'lead',
  'employee',
  'invoice',
  'quote',
  'payment',
  'order',
  'inventory',
  'booking',
  'project',
  'unit',
]);

/**
 * Create a dynamic route handler for CRUD operations
 */

// ============= CREATE ROUTES =============

/**
 * POST /:entity/create
 * Create a new record
 */
router.post('/:entity/create', uploadSingle('file'), async (req, res) => {
  try {
    const { entity } = req.params;
    let data = { ...req.body };

    // Restrict admin-only entity creation to admin or owner roles
    const adminOnlyEntities = ['admin', 'tax', 'paymentMode'];
    if (adminOnlyEntities.includes(entity) && !['admin', 'owner'].includes(req.admin?.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    // Add created_by only for tables that have the column
    if (ENTITIES_WITH_CREATED_BY.has(entity)) {
      data.created_by = req.adminId;
    } else {
      delete data.created_by;
    }

    // Handle file upload
    if (req.file) {
      data.photo = '/uploads/' + req.file.filename;
    }

    // Special handling for invoice
    if (entity === 'invoice') {
      const items = data.items ? (typeof data.items === 'string' ? JSON.parse(data.items) : data.items) : [];
      const client = data.client ? (typeof data.client === 'string' ? JSON.parse(data.client) : data.client) : null;
      
      // Calculate totals
      const { subTotal, taxTotal, total } = calculateTotals(items, data.taxRate);
      
      const invoiceData = {
        number: parseInt(data.number),
        year: parseInt(data.year),
        date: data.date,
        expiredDate: data.expiredDate,
        client_id: client?.id || client,
        status: data.status || 'draft',
        notes: data.notes,
        taxRate: parseFloat(data.taxRate) || 0,
        subTotal,
        taxTotal,
        total,
        discount: parseFloat(data.discount) || 0,
        created_by: req.adminId
      };

      const invoice = await Invoice.create(invoiceData);
      
      // Create items
      if (items.length > 0) {
        await InvoiceItem.createMany(invoice.id, items);
      }

      const result = await Invoice.findById(invoice.id);
      
      return res.json({
        success: true,
        result,
        message: 'Invoice created successfully'
      });
    }

    // Special handling for quote
    if (entity === 'quote') {
      const rawItems = data.items ? (typeof data.items === 'string' ? JSON.parse(data.items) : data.items) : [];
      const items = normalizeLineItems(rawItems);
      const client = data.client ? (typeof data.client === 'string' ? JSON.parse(data.client) : data.client) : null;
      const totals = calculateTotals(items, data.taxRate);
      const quoteData = buildQuotePayload(data, client, totals, req.adminId);

      const quote = await Quote.create(quoteData);
      
      if (items.length > 0) {
        await QuoteItem.createMany(quote.id, items);
      }

      const result = await Quote.findById(quote.id);
      
      return res.json({
        success: true,
        result,
        message: 'Quote created successfully'
      });
    }

    // Special handling for payment
    if (entity === 'payment') {
      const paymentMode = data.paymentMode ? (typeof data.paymentMode === 'string' ? JSON.parse(data.paymentMode) : data.paymentMode) : null;
      
      const paymentData = {
        invoice_id: parseInt(data.invoice),
        number: parseInt(data.number),
        date: data.date,
        amount: parseFloat(data.amount),
        paymentMode_id: paymentMode?.id || paymentMode,
        ref: data.ref,
        description: data.description,
        created_by: req.adminId
      };

      const payment = await Payment.create(paymentData);
      const updatedInvoice = await Invoice.findById(paymentData.invoice_id);
      
      return res.json({
        success: true,
        result: {
          ...payment,
          invoice: updatedInvoice
        },
        message: 'Payment recorded successfully'
      });
    }

    // Special handling for admin
    if (entity === 'admin') {
      if (data.role === 'owner' && req.admin?.role !== 'owner') {
        return res.status(403).json({
          success: false,
          message: 'Only the account owner can assign the owner role',
        });
      }

      if (req.admin?.role === 'admin' && !['admin', 'employee'].includes(data.role)) {
        return res.status(403).json({
          success: false,
          message: 'You can only create Admin or Salesperson accounts',
        });
      }

      const email = typeof data.email === 'string' ? data.email.trim() : '';
      if (!email) {
        return res.status(400).json({ success: false, message: 'Email is required' });
      }
      const existingEmail = await Admin.findByEmail(email);
      if (existingEmail) {
        return res.status(400).json({
          success: false,
          message: 'Email already registered',
        });
      }
      data.email = email;

      if (data.phone !== undefined && data.phone !== null && String(data.phone).trim() !== '') {
        const norm = normalizeIndianPhone(String(data.phone));
        if (!norm.ok) {
          return res.status(400).json({ success: false, message: norm.error });
        }
        const existingPhone = await Admin.findByPhone(norm.phone10);
        if (existingPhone) {
          return res.status(400).json({
            success: false,
            message: 'This mobile number is already registered',
          });
        }
        data.phone = norm.phone10;
      }

      delete data.salesperson_code;

      const admin = await Admin.create(data);
      const profile = await Admin.getProfile(admin.id);

      const createdLabel =
        profile?.role === 'employee' && profile?.salesperson_code
          ? ` Salesperson ID: ${profile.salesperson_code}.`
          : '';
      
      return res.json({
        success: true,
        result: profile,
        message: `Admin created successfully.${createdLabel}`,
      });
    }

    // Generic create
    if (entity === 'client' || entity === 'customer' || entity === 'lead') {
      data.created_by = req.adminId;
      if (entity === 'lead') {
        const mergeIntoId = data.mergeIntoId ? Number(data.mergeIntoId) : null;
        delete data.mergeIntoId;

        if (req.admin.role === 'employee' && !mergeIntoId) {
          return res.status(403).json({
            success: false,
            message: 'Salespeople cannot create new leads',
          });
        }

        if (mergeIntoId) {
          data.company = '';
          delete data.jobTitle;
          delete data.country;
          delete data.priority;
          if (req.admin.role === 'employee') {
            data.assigned_to = req.adminId;
            delete data.priority;
          }

          const merged = await Lead.mergeInto(mergeIntoId, data, { admin: req.admin });
          if (!merged) {
            return res.status(404).json({
              success: false,
              message: 'Lead not found or you do not have permission to merge into this lead',
            });
          }

          return res.json({
            success: true,
            result: merged,
            merged: true,
            message: 'Lead merged successfully',
          });
        }

        const duplicateCheck = await Lead.findDuplicatesForCreate(
          { email: data.email, phone: data.phone },
          { admin: req.admin }
        );

        if (duplicateCheck.blocked) {
          return res.json({
            success: false,
            duplicate: true,
            hiddenDuplicate: duplicateCheck.hiddenDuplicate,
            matches: duplicateCheck.matches,
            message: duplicateCheck.hiddenDuplicate
              ? 'A lead with this email or phone already exists. Contact your manager to merge records.'
              : 'A lead with this email or phone already exists',
          });
        }

        data.company = '';
        delete data.jobTitle;
        delete data.country;
        delete data.priority;
      }
      if (req.admin.role === 'employee') {
        data.assigned_to = req.adminId;
        delete data.priority; // Employees cannot set priority on creation
      }
    }

    const model = getModel(entity);
    const result = await model.create(data, { admin: req.admin });

    res.json({
      success: true,
      result,
      message: `${entity} created successfully`
    });
  } catch (error) {
    console.error('Create error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create record'
    });
  }
});

// ============= READ ROUTES =============

/**
 * GET /:entity/read/:id
 * Read a single record
 */
router.get('/:entity/read/:id', async (req, res) => {
  try {
    const { entity, id } = req.params;
    if (!denyUnlessAdminUserManager(req, res, entity)) return;

    const model = getModel(entity);

    const readOptions = { admin: req.admin };
    if (entity === 'lead') {
      readOptions.includeTimeline = true;
    }

    const result = await model.findById(parseInt(id), readOptions);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: `${entity} not found`
      });
    }

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Read error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to read record'
    });
  }
});

// ============= UPDATE ROUTES =============

/**
 * PATCH /:entity/update/:id
 * Update a record
 */
router.patch('/:entity/update/:id', uploadSingle('file'), async (req, res) => {
  try {
    const { entity, id } = req.params;
    let data = { ...req.body };

    // Restrict admin-only entity updates to admin or owner roles
    const adminOnlyEntities = ['admin', 'tax', 'paymentMode'];
    if (adminOnlyEntities.includes(entity) && !['admin', 'owner'].includes(req.admin?.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    if (entity === 'admin' && data.role === 'owner' && req.admin?.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only the account owner can assign the owner role',
      });
    }

    if (entity === 'admin') {
      delete data.salesperson_code;
    }

    // Handle file upload
    if (req.file) {
      data.photo = '/uploads/' + req.file.filename;
    }

    // Special handling for invoice
    if (entity === 'invoice') {
      const items = data.items ? (typeof data.items === 'string' ? JSON.parse(data.items) : data.items) : null;
      const client = data.client ? (typeof data.client === 'string' ? JSON.parse(data.client) : data.client) : null;
      
      if (items) {
        const { subTotal, taxTotal, total } = calculateTotals(items, data.taxRate);
        data.subTotal = subTotal;
        data.taxTotal = taxTotal;
        data.total = total;
        
        // Delete existing items and recreate
        await InvoiceItem.deleteByInvoiceId(parseInt(id));
        await InvoiceItem.createMany(parseInt(id), items);
      }

      if (client) {
        data.client_id = client.id || client;
      }

      delete data.items;
      delete data.client;
    }

    // Special handling for quote
    if (entity === 'quote') {
      const rawItems = data.items ? (typeof data.items === 'string' ? JSON.parse(data.items) : data.items) : null;
      const client = data.client ? (typeof data.client === 'string' ? JSON.parse(data.client) : data.client) : null;

      let quoteUpdateData = null;

      if (rawItems) {
        const items = normalizeLineItems(rawItems);
        const totals = calculateTotals(items, data.taxRate);
        quoteUpdateData = buildQuotePayload(data, client, totals);

        await QuoteItem.deleteByQuoteId(parseInt(id));
        if (items.length > 0) {
          await QuoteItem.createMany(parseInt(id), items);
        }
      } else if (client) {
        quoteUpdateData = { client_id: client.id ?? client };
      }

      if (quoteUpdateData) {
        const result = await Quote.updateById(parseInt(id), quoteUpdateData);
        if (!result) {
          return res.status(404).json({ success: false, message: 'quote not found' });
        }
        const fullResult = await Quote.findById(parseInt(id));
        return res.json({
          success: true,
          result: fullResult,
          message: 'Quote updated successfully',
        });
      }

      delete data.items;
      delete data.client;
    }

    // Special handling for payment
    if (entity === 'payment') {
      const paymentMode = data.paymentMode ? (typeof data.paymentMode === 'string' ? JSON.parse(data.paymentMode) : data.paymentMode) : null;
      
      if (paymentMode) {
        data.paymentMode_id = paymentMode.id || paymentMode;
      }
      delete data.paymentMode;
    }

    if (entity === 'client' || entity === 'customer' || entity === 'lead') {
      if (entity === 'lead') {
        data.company = '';
        delete data.jobTitle;
        delete data.country;
        delete data.priority;
      }
      if (req.admin.role === 'employee') {
        delete data.assigned_to;
        delete data.priority;
      }
    }

    const model = getModel(entity);
    const result = await model.updateById(parseInt(id), data, { admin: req.admin });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: `${entity} not found`
      });
    }

    res.json({
      success: true,
      result,
      message: `${entity} updated successfully`
    });
  } catch (error) {
    console.error('Update error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update record'
    });
  }
});

// ============= DELETE ROUTES =============

/**
 * DELETE /:entity/delete/:id
 * Soft delete a record
 */
router.delete('/:entity/delete/:id', authorize('admin', 'owner', 'employee'), async (req, res) => {
  try {
    const { entity, id } = req.params;

    // Restrict admin-only entity deletion to admin or owner roles
    const adminOnlyEntities = ['admin', 'tax', 'paymentMode'];
    if (adminOnlyEntities.includes(entity) && !['admin', 'owner'].includes(req.admin?.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const model = getModel(entity);
    
    const existing = await model.findById(parseInt(id), { admin: req.admin });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `${entity} not found`
      });
    }

    await model.deleteById(parseInt(id), { admin: req.admin });

    res.json({
      success: true,
      result: existing,
      message: `${entity} deleted successfully`
    });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to delete record'
    });
  }
});

// ============= LIST ROUTES =============

/**
 * GET /:entity/list
 * List records with pagination
 */
router.get('/:entity/list', async (req, res) => {
  try {
    const { entity } = req.params;
    if (!denyUnlessAdminUserManager(req, res, entity)) return;

    const {
      page = 1,
      items = 10,
      filter,
      equal,
      q,
      fields,
      orderBy,
      sortKey,
      assignment,
      dispo,
      pipeline,
      assignedTo,
    } = req.query;

    const model = getModel(entity);
    const listOptions = {
      page: parseInt(page),
      items: parseInt(items),
      filter,
      equal,
      q,
      fields,
      assignment,
      dispo,
      pipeline,
      assignedTo,
      admin: req.admin,
    };

    if (entity === 'lead') {
      const trimmedSortKey = sortKey ? String(sortKey).trim() : '';
      if (trimmedSortKey && isValidLeadSortKey(trimmedSortKey)) {
        listOptions.sortKey = trimmedSortKey;
      }
      if (orderBy) {
        listOptions.orderBy = orderBy;
      }
    } else {
      const safeOrderBy = sanitizeOrderBy(orderBy);
      if (safeOrderBy) {
        listOptions.orderBy = safeOrderBy;
      }
    }

    const { results, pagination } = await model.list(listOptions);

    res.json({
      success: true,
      result: results,
      pagination
    });
  } catch (error) {
    console.error('List error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to list records'
    });
  }
});

/**
 * GET /:entity/listAll
 * List all records without pagination
 */
router.get('/:entity/listAll', async (req, res) => {
  try {
    const { entity } = req.params;
    if (!denyUnlessAdminUserManager(req, res, entity)) return;

    const model = getModel(entity);
    
    const result = await model.listAll(undefined, undefined, { admin: req.admin });

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('ListAll error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to list records'
    });
  }
});

// ============= SEARCH ROUTES =============

/**
 * GET /:entity/search
 * Search records
 */
router.get('/:entity/search', async (req, res) => {
  try {
    const { entity } = req.params;
    if (!denyUnlessAdminUserManager(req, res, entity)) return;

    const { q, fields } = req.query;
    
    const model = getModel(entity);
    const result = await model.search({ q, fields, admin: req.admin });

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to search records'
    });
  }
});

// ============= FILTER ROUTES =============

/**
 * GET /:entity/filter
 * Filter records by field
 */
router.get('/:entity/filter', async (req, res) => {
  try {
    const { entity } = req.params;
    const { filter, equal } = req.query;
    
    const model = getModel(entity);
    const result = await model.filter(filter, equal);

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Filter error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to filter records'
    });
  }
});

// ============= SUMMARY ROUTES =============

/**
 * GET /:entity/summary
 * Get summary statistics
 */
router.get('/:entity/summary', async (req, res) => {
  try {
    const { entity } = req.params;
    
    let result;
    
    if (entity === 'invoice') {
      result = await Invoice.getSummary();
    } else if (entity === 'quote') {
      result = await Quote.getSummary();
    } else if (entity === 'payment') {
      result = await Payment.getSummary();
    } else {
      const model = getModel(entity);
      const count = await model.count();
      result = { total: count };
    }

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Summary error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to get summary'
    });
  }
});

// ============= CONVERT ROUTE (Quote to Invoice) =============

/**
 * GET /:entity/convert/:id
 * Convert quote to invoice
 */
router.get('/:entity/convert/:id', async (req, res) => {
  try {
    const { entity, id } = req.params;

    if (entity !== 'quote') {
      return res.status(400).json({
        success: false,
        message: 'Convert only supported for quotes'
      });
    }

    const invoice = await Quote.convertToInvoice(parseInt(id));

    if (!invoice) {
      return res.status(400).json({
        success: false,
        message: 'Quote not found or already converted'
      });
    }

    res.json({
      success: true,
      result: invoice,
      message: 'Quote converted to invoice successfully'
    });
  } catch (error) {
    console.error('Convert error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to convert'
    });
  }
});

// ============= MAIL ROUTE =============

/**
 * POST /:entity/mail
 * Send email for entity (invoice, quote, etc.)
 */
router.post('/:entity/mail', async (req, res) => {
  try {
    const { entity } = req.params;
    const { id, email, subject, message: emailMessage } = req.body;

    // TODO: Implement email sending with nodemailer
    // For now, just return success
    console.log(`Sending ${entity} email to ${email} for ID ${id}`);

    res.json({
      success: true,
      result: { sent: true },
      message: 'Email sent successfully'
    });
  } catch (error) {
    console.error('Mail error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to send email'
    });
  }
});

// ============= UPLOAD ROUTE =============

/**
 * PATCH /:entity/upload/:id
 * Upload file for entity
 */
router.patch('/:entity/upload/:id', uploadSingle('file'), async (req, res) => {
  try {
    const { entity, id } = req.params;

    if (entity === 'setting') {
      return res.status(400).json({
        success: false,
        message: 'Use /api/setting/upload/:key for setting file uploads',
      });
    }

    if (entity !== 'admin') {
      return res.status(400).json({
        success: false,
        message: `File upload is not supported for entity: ${entity}`,
      });
    }
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    const model = getModel(entity);
    const filePath = '/uploads/' + req.file.filename;
    
    const result = await model.updateById(parseInt(id), { photo: filePath });

    res.json({
      success: true,
      result,
      message: 'File uploaded successfully'
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to upload file'
    });
  }
});

export default router;
