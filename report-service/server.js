require('dotenv').config();
const express = require('express');
const mountWeb = require('../web');
const openDatabase = require('./db');
const { createReport, fail, validId } = require('./controller');

function createApp(db, env = process.env) {
    const app = express();
    mountWeb(app, 'reports');
    app.use(express.json());
    const route = fn => (req,res,next) => fn(req,res,next).catch(next);
    app.get('/health', route(async (_, res) => {
        await db.query('SELECT 1');
        res.json({ok:true});
    }));
    app.use('/reports', async (req, res, next) => {
        const authorization = req.get('authorization');
        if (!/^Bearer \S+$/.test(authorization || '')) {
            return res.status(401).json({success:false, message:'Cần Bearer token'});
        }
        req.remote = async (url, method = 'GET') => {
            try {
                const response = await fetch(url, {
                    method, headers:{authorization}, redirect:'error', signal:AbortSignal.timeout(5000)
                });
                if ([401,403,404].includes(response.status)) fail(response.status,
                    response.status === 404 ? 'Không tìm thấy dữ liệu nguồn' : 'Token không hợp lệ');
                if (!response.ok) fail(502, 'Dịch vụ nguồn trả lỗi');
                const body = await response.json();
                if (!body.success) fail(502, 'Phản hồi không hợp lệ');
                return body.data;
            } catch (error) {
                if (error.status) throw error;
                fail(503, 'Không kết nối được dịch vụ nguồn');
            }
        };
        try {
            await req.remote(env.AUTH_SERVICE_URL || 'http://localhost:3000/api/auth/verify', 'POST');
            next();
        } catch (error) { next(error); }
    });

    for (const [type, table] of Object.entries({products:'product_reports', orders:'orders_reports'})) {
        const url = '/reports/' + type;
        // Table names come exclusively from the fixed route map.
        const get = async id => {
            const [rows] = await db.execute('SELECT * FROM ' + table + ' WHERE id=?',[id]);
            return rows[0];
        };
        app.get(url, route(async (_, res) => {
            const [data] = await db.query('SELECT * FROM ' + table + ' ORDER BY id DESC');
            res.json({success:true, total:data.length, data});
        }));
        app.post(url, route(async (req, res) => {
            const row = await createReport(type, req.body || {}, req.remote, env, db);
            const [result] = await db.query('INSERT INTO ' + table + ' SET ?', row);
            res.status(201).json({success:true, data:await get(result.insertId)});
        }));
        app.get(url+'/:id', route(async (req,res) => {
            const data = await get(validId(req.params.id));
            if (!data) fail(404,'Không tìm thấy báo cáo');
            res.json({success:true,data});
        }));
        app.delete(url+'/:id', route(async (req,res) => {
            const [result] = await db.execute('DELETE FROM ' + table + ' WHERE id=?',[validId(req.params.id)]);
            if (!result.affectedRows) fail(404,'Không tìm thấy báo cáo');
            res.json({success:true});
        }));
    }
    app.use((err, req, res, next) => {
        if (!err.status) console.error(err);
        res.status(err.status || 500).json({success:false, message:err.status ? err.message : 'Lỗi lưu trữ'});
    });
    return app;
}

if (require.main === module) {
    const port = Number(process.env.REPORT_PORT || 3003);
    openDatabase().then(db => {
        createApp(db).listen(port, () => console.log('Reporting Service http://localhost:' + port));
    }).catch(error => {
        console.error('Reporting database:', error.message);
        process.exitCode = 1;
    });
}
module.exports = createApp;
