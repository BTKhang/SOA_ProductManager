const cors = require('cors');
const path = require('node:path');
const origins = [3000,3001,3002,3003].map(port => 'http://localhost:' + port);

module.exports = function mountWeb(app, page) {
    app.use(cors({origin:origins, credentials:true}));
    app.use((req,res,next) => {
        const token = req.headers.cookie?.match(/(?:^|;\s*)store_session=([^;]+)/)?.[1];
        if (token && !req.headers.authorization) {
            if (req.headers.origin && !origins.includes(req.headers.origin)) return res.sendStatus(403);
            req.headers.authorization = 'Bearer ' + token;
        }
        next();
    });
    const send = file => (_,res) => res.sendFile(path.join(__dirname,'public',file));
    app.get('/', send(page === 'products' ? 'index.html' : page+'.html'));
    for (const file of ['app.js','style.css','layout.css',page+'.js']) app.get('/'+file,send(file));
};
