require('dotenv').config({path:require('node:path').join(__dirname,'.env')});

module.exports = function databaseConfig(name, port) {
    const prefix = name.toUpperCase() + '_DB_';
    return {
        host: process.env[prefix+'HOST'] || '127.0.0.1',
        user: process.env[prefix+'USER'] || name + '_app',
        password: process.env[prefix+'PASSWORD'],
        port: Number(process.env[prefix+'PORT'] || port)
    };
};
