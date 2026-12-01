const express = require('express');
const { updateStaff, deleteStaff } = require('../controllers/staffController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.patch('/:id', protect, restrictTo('shopkeeper', 'admin'), updateStaff);
router.delete('/:id', protect, restrictTo('shopkeeper', 'admin'), deleteStaff);

module.exports = router;
