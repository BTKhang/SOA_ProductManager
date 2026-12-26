require('dotenv').config();
const { spawn } = require('node:child_process');
const path = require('node:path');

const services = ['auth-service/server.js', 'src/app.js', 'order-service/server.js', 'report-service/server.js'];
const children = services.map(file => spawn(process.execPath, [path.join(__dirname, file)], {stdio:'inherit'}));
function stop() {
    children.forEach(child => child.kill());
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
