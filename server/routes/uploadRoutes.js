const express = require('express');
const { uploadImage } = require('../controllers/uploadController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Allow authenticated shopkeepers, staff, and admin to upload verified salon/service imagery
router.post('/image', protect, restrictTo('shopkeeper', 'staff', 'admin'), uploadImage);

module.exports = router;
