import express from 'express';
import fs from 'fs';
import {
  ensureEntityPdf,
  parseDownloadFilename,
  getExpectedFilename,
} from '../services/pdfService.js';

const router = express.Router();

const SUPPORTED_ENTITIES = new Set(['quote', 'invoice', 'payment']);

/**
 * GET /download/:entity/:filename
 * Generate (if needed) and download ERP PDF documents.
 * Example: /download/quote/quote-12.pdf
 */
router.get('/:entity/:filename', async (req, res) => {
  try {
    const { entity, filename } = req.params;

    if (!SUPPORTED_ENTITIES.has(entity)) {
      return res.status(404).json({ success: false, message: 'Unsupported document type' });
    }

    const recordId = parseDownloadFilename(entity, filename);
    if (!recordId) {
      return res.status(400).json({ success: false, message: 'Invalid PDF filename' });
    }

    const filePath = await ensureEntityPdf(entity, recordId);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: `${entity} not found` });
    }

    const downloadName = getExpectedFilename(entity, recordId);
    res.download(filePath, downloadName, (error) => {
      if (error && !res.headersSent) {
        console.error('PDF download error:', error.message);
        res.status(500).json({ success: false, message: 'Failed to download PDF' });
      }
    });
  } catch (error) {
    console.error('PDF generation error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to generate PDF',
    });
  }
});

export default router;
