const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
require('dotenv').config();

const pool = require('./config/db');
const { initSocket } = require('./socket');

// Khởi tạo app Express & HTTP Server cho WebSocket
const app = express();
const server = http.createServer(app);

// Khởi tạo Socket.io Server thời gian thực
initSocket(server);

// Middlewares cơ bản (Hỗ trợ upload ảnh Base64 dung lượng cao tới 50MB)
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Phục vụ thư mục chứa file tĩnh (ảnh upload)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Import Routes
const authRoutes = require('./routes/authRoutes');
const pitchRoutes = require('./routes/pitchRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const matchmakingRoutes = require('./routes/matchmakingRoutes');
const paymentSettingsRoutes = require('./routes/paymentSettingsRoutes');
const customerRoutes = require('./routes/customerRoutes');

// Đăng ký API Routes
app.use('/api/auth', authRoutes);
app.use('/api/pitches', pitchRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/matchmaking', matchmakingRoutes);
app.use('/api/payment-settings', paymentSettingsRoutes);
app.use('/api/customers', customerRoutes);

// Tuyến đường kiểm tra máy chủ
app.get('/', (req, res) => {
  res.send('API Hệ Thống Quản Lý Đặt Sân Bóng Đang Hoạt Động!');
});

// Khởi chạy server kèm WebSocket
const PORT = process.env.PORT || 5000;
if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Backend (Express + WebSocket Socket.io) đang lắng nghe tại http://0.0.0.0:${PORT}`);
  });
}

module.exports = { app, server };