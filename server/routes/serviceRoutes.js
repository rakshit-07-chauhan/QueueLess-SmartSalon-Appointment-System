const express = require('express');
const { updateService, deleteService } = require('../controllers/serviceController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.patch('/:id', protect, restrictTo('shopkeeper', 'admin'), updateService);
router.delete('/:id', protect, restrictTo('shopkeeper', 'admin'), deleteService);

module.exports = router;
