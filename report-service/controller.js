function fail(status, message) {
    throw Object.assign(new Error(message), {status});
}

function validId(value) {
    if (!['number','string'].includes(typeof value) || !/^[1-9]\d*$/.test(value) ||
        !Number.isSafeInteger(Number(value))) fail(400, 'ID phải là số nguyên dương');
    return Number(value);
}

// Calculate in minor units before converting to the API's decimal amounts.
function cents(value, label) {
    if (!['string','number'].includes(typeof value) || !/^\d+(\.\d{1,2})?$/.test(value))
        fail(400, 'Thiếu hoặc sai ' + label);
    const [whole, fraction = ''] = String(value).split('.');
    return checked(Number(whole + fraction.padEnd(2,'0')));
}

function checked(n) {
    if (!Number.isSafeInteger(n) || Math.abs(n) > 999999999999999) fail(422, 'Giá trị vượt giới hạn');
    return n;
}

function totals(items, costs) {
    let sold = 0, revenue = 0, cost = 0;
    for (const item of items) {
        const qty = validId(item.quantity);
        sold = checked(sold + qty);
        revenue = checked(revenue + cents(item.unit_price,'giá bán') * qty);
        cost = checked(cost + cents(costs[item.product_id], 'giá vốn sản phẩm #' + item.product_id) * qty);
    }
    return {total_sold:sold, revenue:revenue/100, cost:cost/100, profit:(revenue-cost)/100};
}

async function createReport(type, body, read, env, db) {
    const orders = env.ORDER_SERVICE_URL || 'http://localhost:3002/orders';
    if (type === 'orders') {
        const order_id = validId(body.order_id);
        const order = await read(orders + '/' + order_id);
        if (order.status !== 'completed') fail(409,'Chỉ lập báo cáo cho đơn đã hoàn thành');
        if (!order.items?.length) fail(422,'Đơn hàng trống');
        let costs = body.unit_costs;
        if (Array.isArray(body.items)) {
            // Đối chiếu từng dòng với giá bán và số lượng đã chốt ở Order.
            const remaining = [...order.items];
            costs = {};
            for (const row of body.items) {
                const id = validId(row?.product_id);
                const qty = validId(row.total_sold);
                const price = cents(row.revenue,'đơn giá bán');
                const cost = cents(row.cost,'giá vốn') / 100;
                const index = remaining.findIndex(i => i.product_id === id && i.quantity === qty
                    && cents(i.unit_price,'đơn giá bán') === price);
                if (index < 0 || (costs[id] != null && costs[id] !== cost))
                    fail(409,'Dòng hàng không khớp với đơn đã hoàn thành');
                remaining.splice(index,1);
                costs[id] = cost;
            }
            if (remaining.length) fail(400,'Thiếu mặt hàng trong báo cáo');
        }
        if (!costs || typeof costs !== 'object' || Array.isArray(costs)) fail(400,'Cần unit_costs theo ID sản phẩm');
        const t = totals(order.items, costs);
        const items = order.items.map(i => ({...i, unit_cost:Number(costs[i.product_id])}));
        return {order_id, total_sold:t.total_sold, total_revenue:t.revenue, total_cost:t.cost,
            total_profit:t.profit, items:JSON.stringify(items)};
    }

    const product_id = validId(body.product_id);
    const product = await read((env.PRODUCT_SERVICE_URL || 'http://localhost:3001/products') + '/' + product_id);
    let items, unit_cost, order_report_id = null;
    if (body.order_report_id != null) {
        order_report_id = validId(body.order_report_id);
        const [[report]] = await db.execute('SELECT items FROM orders_reports WHERE id=?',[order_report_id]);
        if (!report) fail(404,'Không tìm thấy báo cáo đơn hàng');
        items = report.items.filter(i => i.product_id === product_id);
        if (!items.length) fail(422,'Đơn không chứa sản phẩm này');
        unit_cost = items[0].unit_cost;
    } else {
        const [all, lines] = await Promise.all([read(orders),
            read((env.ORDER_ITEMS_URL || 'http://localhost:3002/order_items') + '?product_id=' + product_id)]);
        const completed = new Set(all.filter(o => o.status === 'completed').map(o => o.id));
        items = lines.filter(i => i.product_id === product_id && completed.has(i.order_id));
        unit_cost = cents(body.unit_cost ?? (items.length ? undefined : 0),'giá vốn') / 100;
    }
    return {product_id, order_report_id, product_name:product.name, stock:product.quantity,
        unit_cost, ...totals(items, {[product_id]:unit_cost})};
}
module.exports = {createReport, fail, validId};
