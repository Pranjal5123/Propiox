import express from 'express';
import fs from 'fs';
import { authenticate } from '../middleware/auth.js';
import { Settings } from '../models/index.js';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

const logosDir = path.join(__dirname, '../../uploads/logos');
fs.mkdirSync(logosDir, { recursive: true });

// Configure multer for logo uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, logosDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'logo-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed'));
  }
});

// Apply authentication to all routes
router.use(authenticate);

/**
 * GET /api/setting/list
 * List settings with pagination (for CRUD module)
 */
router.get('/setting/list', async (req, res) => {
  try {
    const { page = 1, items = 10 } = req.query;
    const allSettings = await Settings.listAll();
    
    const start = (parseInt(page) - 1) * parseInt(items);
    const end = start + parseInt(items);
    const paginatedSettings = allSettings.slice(start, end);

    res.json({
      success: true,
      result: paginatedSettings,
      pagination: {
        page: parseInt(page),
        items: parseInt(items),
        count: allSettings.length
      }
    });
  } catch (error) {
    console.error('List settings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to list settings'
    });
  }
});

/**
 * GET /api/setting/listAll
 * List all settings without pagination
 */
router.get('/setting/listAll', async (req, res) => {
  try {
    const result = await Settings.listAll();

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('ListAll settings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to list settings'
    });
  }
});

/**
 * GET /api/setting/read/:id
 * Read a single setting
 */
router.get('/setting/read/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await Settings.findById(parseInt(id));

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Setting not found'
      });
    }

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Read setting error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to read setting'
    });
  }
});

/**
 * POST /api/setting/create
 * Create a new setting
 */
router.post('/setting/create', async (req, res) => {
  try {
    const data = req.body;
    const result = await Settings.create(data);

    res.json({
      success: true,
      result,
      message: 'Setting created successfully'
    });
  } catch (error) {
    console.error('Create setting error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create setting'
    });
  }
});

/**
 * PATCH /api/setting/update/:id
 * Update a setting by ID
 */
router.patch('/setting/update/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const result = await Settings.updateById(parseInt(id), data);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Setting not found'
      });
    }

    res.json({
      success: true,
      result,
      message: 'Setting updated successfully'
    });
  } catch (error) {
    console.error('Update setting error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update setting'
    });
  }
});

/**
 * PATCH /api/setting/updateBySettingKey/:key
 * Update a setting by its key
 */
router.patch('/setting/updateBySettingKey/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const { settingValue } = req.body;
    
    const result = await Settings.updateByKey(key, settingValue);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Setting not found'
      });
    }

    res.json({
      success: true,
      result,
      message: 'Setting updated successfully'
    });
  } catch (error) {
    console.error('Update setting by key error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update setting'
    });
  }
});

/**
 * PATCH /api/setting/updateManySetting
 * Update multiple settings at once
 */
router.patch('/setting/updateManySetting', async (req, res) => {
  try {
    const settings = req.body;
    
    // Handle both array and object format
    let settingsArray = settings;
    if (!Array.isArray(settings)) {
      // Convert object to array of {settingKey, settingValue}
      settingsArray = Object.entries(settings).map(([key, value]) => ({
        settingKey: key,
        settingValue: value
      }));
    }

    await Settings.updateMany(settingsArray);
    const result = await Settings.listAll();

    res.json({
      success: true,
      result,
      message: 'Settings updated successfully'
    });
  } catch (error) {
    console.error('Update many settings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update settings'
    });
  }
});

/**
 * DELETE /api/setting/delete/:id
 * Delete a setting
 */
router.delete('/setting/delete/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await Settings.findById(parseInt(id));
    
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Setting not found'
      });
    }

    // Don't allow deleting core settings
    if (existing.isCoreSetting) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete core settings'
      });
    }

    await Settings.deleteById(parseInt(id));

    res.json({
      success: true,
      result: existing,
      message: 'Setting deleted successfully'
    });
  } catch (error) {
    console.error('Delete setting error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete setting'
    });
  }
});

/**
 * PATCH /api/setting/upload/:key
 * Upload file for a setting (e.g., logo)
 */
router.patch('/setting/upload/:key', upload.single('file'), async (req, res) => {
  try {
    const { key } = req.params;
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    const filePath = '/uploads/logos/' + req.file.filename;
    const result = await Settings.updateByKey(key, filePath);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Setting not found'
      });
    }

    res.json({
      success: true,
      result,
      message: 'File uploaded successfully'
    });
  } catch (error) {
    console.error('Upload setting file error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload file'
    });
  }
});

/**
 * GET /api/setting/category/:category
 * Get settings by category
 */
router.get('/setting/category/:category', async (req, res) => {
  try {
    const { category } = req.params;
    const result = await Settings.getByCategory(category);

    res.json({
      success: true,
      result
    });
  } catch (error) {
    console.error('Get settings by category error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get settings'
    });
  }
});

export default router;
