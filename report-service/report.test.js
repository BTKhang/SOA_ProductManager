const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const openDatabase = require('./db');
const createApp = require('./server');

test('Reporting HTTP API', async t => {
    const listen = app => {
        const server = app.listen(0);
        t.after(() => server.close());
        return 'http://localhost:' + server.address().port;
    };
    const source = express();
    const items = [{product_id:1,quantity:2,unit_price:'10.15'}, {product_id:2,quantity:1,unit_price:'2.00'}];
    const orders = [{id:1,status:'completed'}, {id:2,status:'pending'}];
    source.use((req,res,next) => req.get('authorization') === 'Bearer valid' ? next() : res.sendStatus(401));
    source.post('/verify',(_,res)=>res.json({success:true}));
    source.get('/products/1',(_,res)=>res.json({success:true,data:{name:'A',quantity:8}}));
    source.get('/orders',(_,res)=>res.json({success:true,data:orders}));
    source.get('/orders/:id',(req,res)=>res.json({success:true,data:{...orders[req.params.id-1],items}}));
    source.get('/order_items',(_,res)=>res.json({success:true,data:[
        ...items.map(i=>({...i,order_id:1})), {...items[0],order_id:2}
    ]}));
    const url = listen(source);
    const pool = await openDatabase();
    const db = await pool.getConnection();
    await db.beginTransaction();
    t.after(async () => { await db.rollback(); db.release(); await pool.end(); });
    const base = listen(createApp(db,{AUTH_SERVICE_URL:url+'/verify',PRODUCT_SERVICE_URL:url+'/products',
        ORDER_SERVICE_URL:url+'/orders',ORDER_ITEMS_URL:url+'/order_items'})) + '/reports/';
    async function call(path, method='GET', body, expected=200, token='valid') {
        const res = await fetch(base+path,{method,body:JSON.stringify(body),
            headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
        const json = await res.json();
        assert.equal(res.status,expected,JSON.stringify(json));
        return json.data;
    }
    await call('orders','GET',undefined,401,'bad');
    await call('orders','POST',{order_id:2},409);
    await call('orders','POST',{order_id:1,unit_costs:{1:5}},400);
    const o = await call('orders','POST',{order_id:1,unit_costs:{1:5,2:3}},201);
    assert.deepEqual([o.total_sold,o.total_revenue,o.total_cost,o.total_profit],[3,22.3,13,9.3]);
    const p = await call('products','POST',{product_id:1,unit_cost:6},201);
    assert.deepEqual([p.stock,p.total_sold,p.revenue,p.cost,p.profit],[8,2,20.3,12,8.3]);
    const linked = await call('products','POST',{product_id:1,order_report_id:o.id},201);
    assert.equal(linked.cost,10);
    for (const type of ['orders','products']) {
        assert.ok((await call(type)).length);
        const id = type === 'orders' ? o.id : p.id;
        assert.equal((await call(type+'/'+id)).id,id);
        await call(type+'/'+id,'DELETE');
        await call(type+'/'+id,'GET',undefined,404);
    }
    assert.equal((await call('products/'+linked.id)).order_report_id,null);
});
