const express = require('express');
const mountWeb = require('../web');
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });

const authRoutes = require('./routes/authRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

mountWeb(app, 'auth');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} - ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
});

app.get('/health', (req, res) => {
    res.json({
        service: 'auth-service',
        status: 'running',
        port: PORT
    });
});

app.post('/logout', (_,res) => res.clearCookie('store_session').sendStatus(204));
app.use('/', authRoutes);
app.use('/api/auth', authRoutes);

app.listen(PORT, () => {
    console.log(`Auth service running on http://localhost:${PORT}`);
});

module.exports = app;
