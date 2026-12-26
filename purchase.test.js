const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const test = require('node:test');

test('Mua hàng, giao hàng và đối chiếu báo cáo', async t => {
    const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'});
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',e => console.error(e.message));
    page.on('dialog',d => d.accept());
    await page.route('**/*', route => new URL(route.request().url()).hostname === 'localhost'
        ? route.continue() : route.abort());
    const get = async path => {
        const response = await page.request.get('http://localhost:'+path);
        assert.equal(response.status(),200);
        return (await response.json()).data;
    };
    await page.goto('http://localhost:3000/');
    await page.fill('#inputLoginUser','admin');
    await page.fill('#inputLoginPass','123456');
    await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#inputOtp');
    await page.fill('#inputOtp',await page.textContent('#generatedOtpCode'));
    await page.click('#twoFactorForm button[type=submit]');
    await page.waitForURL('http://localhost:3001/');
    const before = await get('3001/products/1');
    await page.click('a[href$="product_id=1"]');
    await page.fill('#orderCustomerName','Khách kiểm thử');
    await page.fill('#orderCustomerEmail','test@example.com');
    await page.click('#orderCreateForm button[type=submit]');
    await page.click('#orderStatusActionButtons button:first-child');
    await page.click('#orderStatusActionButtons a');
    const id = (await page.locator('#costs input').first().getAttribute('name'));
    assert.equal(id,'1');
    await page.fill('#costs input','12000000');
    await page.click('#editor button');
    await page.getByText('Đã lưu báo cáo.').waitFor();
    await page.locator('#results button').first().click();
    await page.waitForSelector('dialog[open]');
    const [order] = await get('3003/reports/orders');
    const [product] = await get('3003/reports/products');
    assert.equal(product.order_report_id,order.id);
    assert.equal(product.stock,before.quantity-1);
    assert.equal(product.total_sold,1);
    assert.equal(order.total_profit,Number(before.price)-12000000);
    assert.equal(product.profit,order.total_profit);
    await page.click('dialog button');
    await page.click('#products');
    await page.locator('#results button').first().click();
    await page.waitForSelector('dialog[open]');

    const api = page.request;
    const created = await api.post('http://localhost:3002/orders',{data:{
        customer_name:'Đơn hủy',customer_email:'cancel@example.com',items:[{product_id:1,quantity:1}]
    }});
    assert.equal(created.status(),201);
    const url = 'http://localhost:3002/orders/'+(await created.json()).data.id;
    assert.equal((await get('3001/products/1')).quantity,before.quantity-2);
    const cancel = () => api.put(url,{data:{status:'cancelled'}});
    assert.equal((await cancel()).status(),200);
    assert.equal((await cancel()).status(),409);
    assert.equal((await get('3001/products/1')).quantity,before.quantity-1);
});
