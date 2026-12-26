const express = require('express');
const mountWeb = require('../web');
const path = require('path');
require('dotenv').config();

const productRoutes = require('./routes/productRoutes');
const pool = require('./config/db');

const app = express();
const PORT = process.env.PORT && process.env.PORT !== '3000' ? process.env.PORT : 3001;

mountWeb(app, 'products');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Giao diện web

// Log request
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} - ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
});

// Health check
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({
            status: 'ok',
            database: 'connected',
            uptime: process.uptime()
        });
    } catch (err) {
        res.status(500).json({
            status: 'error',
            database: 'disconnected',
            error: err.message
        });
    }
});

// Routes sản phẩm
app.use('/products', productRoutes);

// Fallback trang SPA
app.use((req, res) => {
    if (req.accepts('html')) {
        return res.sendFile(path.join(__dirname, '../public/index.html'));
    }
    res.status(404).json({
        success: false,
        message: 'Endpoint không tồn tại'
    });
});

// Xử lý lỗi tập trung
app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Lỗi máy chủ'
    });
});

app.listen(PORT, () => {
    console.log(`Product service running on http://localhost:${PORT}`);
});

module.exports = app;
