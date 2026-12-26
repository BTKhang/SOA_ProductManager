const mysql = require('mysql2/promise');
const config = require('../databaseConfig');
const fs = require('node:fs');

module.exports = async function openDatabase() {
    const pool = mysql.createPool({
        ...config('report',3313), database:'report_service_db', decimalNumbers:true
    });
    const sql = fs.readFileSync(__dirname+'/database_report.sql','utf8');
    try {
        for (const statement of sql.split(';')) {
            if (statement.trim()) await pool.query(statement);
        }
        return pool;
    } catch (error) {
        await pool.end();
        throw error;
    }
};
