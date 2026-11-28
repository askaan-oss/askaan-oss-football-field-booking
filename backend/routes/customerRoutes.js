const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/authMiddleware');
const { getCustomerMatchStats } = require('../controllers/customerStatsController');

// Thống kê số trận khách hàng đã đá (hỗ trợ :id = 'me' hoặc ID khách hàng)
router.get('/:id/match-stats', verifyToken, getCustomerMatchStats);

module.exports = router;

