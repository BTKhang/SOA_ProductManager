const $ = id => document.getElementById(id);
const base = 'http://localhost:3003/reports/';
let type, version = 0;
async function api(url, method='GET', body) {
    const res = await request(url, {method, body:JSON.stringify(body),headers:getHeaders()});
    const json = await res.json();
    if (!res.ok) throw Error(json.message);
    return json.data;
}
function showError(error) { $('msg').textContent = error.message; }
async function historyTable() {
    const tab = type;
    const rows = await api(base + tab);
    if (tab !== type) return;
    const products = type === 'products';
    $('summary').textContent = rows.length + ' báo cáo đã lưu';
    const table = $('results');
    table.replaceChildren();
    const header = table.insertRow();
    for (const title of ['Mã BC','Thời điểm',products?'Sản phẩm':'Đơn hàng', products?'Tồn kho':'Mặt hàng',
        'Đã bán','Doanh thu','Chi phí','Lợi nhuận','']) {
        header.appendChild(document.createElement('th')).textContent = title;
    }
    for (const r of rows) {
        const row = table.insertRow();
        for (const value of [r.id,new Date(r.created_at).toLocaleString('vi-VN'),
            products?r.product_name:'Đơn #'+r.order_id, products?r.stock:r.items.length,
            r.total_sold,r.revenue??r.total_revenue,r.cost??r.total_cost,r.profit??r.total_profit]) {
            row.insertCell().textContent = value.toLocaleString('vi-VN');
        }
        const actions = row.insertCell();
        const view = actions.appendChild(document.createElement('button'));
        view.textContent = 'Chi tiết';
        view.onclick = () => showDetail(tab,r.id).catch(showError);
        const del = actions.appendChild(document.createElement('button'));
        del.textContent = 'Xóa';
        del.onclick = async () => {
            if (!confirm('Xóa báo cáo #'+r.id+'?')) return;
            try { await api(base+tab+'/'+r.id,'DELETE'); await historyTable(); }
            catch (error) { showError(error); }
        };
    }
}
async function renderCosts() {
    const current = ++version;
    $('costs').replaceChildren();
    const id = $('source').value;
    if (!id) return;
    const items = type === 'products' ? [{product_id:id,product_name:'sản phẩm'}] :
        (await api('http://localhost:3002/orders/'+id)).items;
    if (current !== version) return;
    for (const [key,name] of new Map(items.map(i=>[i.product_id,i.product_name]))) {
        const label = document.createElement('label');
        label.textContent = 'Giá vốn · '+name;
        const input = document.createElement('input');
        Object.assign(input,{type:'number',min:'0',step:'0.01',required:true,name:String(key)});
        label.append(input);
        $('costs').append(label);
    }
}
async function change(tab) {
    type = tab;
    version++;
    for (const key of ['products','orders']) $(key).setAttribute('aria-pressed',key===tab);
    $('msg').textContent = $('summary').textContent = '';
    for (const key of ['source','costs','results']) $(key).replaceChildren();
    historyTable().catch(showError);
    const products = tab === 'products';
    const list = await api(products?'http://localhost:3001/products':'http://localhost:3002/orders');
    if (type !== tab) return;
    for (const item of list) {
        if (products || item.status === 'completed')
            $('source').add(new Option('#'+item.id+' · '+(item.name??item.customer_name),item.id));
    }
    if (!$('source').length) $('source').add(new Option('Chưa có dữ liệu phù hợp',''));
    const selected = new URLSearchParams(location.search).get('order_id');
    if (!products && selected && [...$('source').options].some(o => o.value===selected)) {
        $('source').value = selected;
        history.replaceState(null,'','/');
    }
    $('editor').querySelector('button').textContent = products ? 'Lưu báo cáo' : 'Lập báo cáo đơn và sản phẩm';
    await renderCosts();
}
$('editor').onsubmit = async event => {
    event.preventDefault();
    const id = $('source').value;
    const costs = Object.fromEntries(new FormData(event.target));
    $('msg').textContent = '';
    const submit = event.target.querySelector('button');
    submit.disabled = true;
    try {
        if (type === 'products') {
            await api(base+'products','POST',{product_id:id,unit_cost:costs[id]});
        } else {
            const source = await api(ORDER_SERVICE_URL+'/orders/'+id);
            const items = source.items.map(i => ({
                product_id:i.product_id, total_sold:i.quantity, revenue:i.unit_price, cost:costs[i.product_id]
            }));
            const order = await api(base+'orders','POST',{order_id:id,items});
            for (const product_id of new Set(order.items.map(i=>i.product_id))) {
                await api(base+'products','POST',{product_id,order_report_id:order.id});
            }
        }
        $('msg').textContent = 'Đã lưu báo cáo.';
    } catch (error) { showError(error); }
    finally { submit.disabled = false; await historyTable().catch(showError); }
};
$('source').onchange = () => renderCosts().catch(showError);
for (const tab of ['products','orders']) $(tab).onclick = () => change(tab).catch(showError);
change(new URLSearchParams(location.search).has('order_id')?'orders':'products').catch(showError);

async function showDetail(tab,id) {
    const report = await api(base+tab+'/'+id);
    const modal = $('detail');
    modal.querySelector('h2').textContent = 'Báo cáo #'+id;
    const box = modal.querySelector('div');
    box.replaceChildren();
    const line = text => box.appendChild(document.createElement('p')).textContent = text;
    if (tab === 'orders') {
        line('Đơn hàng #'+report.order_id);
        for (const item of report.items) {
            line(item.product_name+' · '+item.quantity+' × '+formatCurrency(item.unit_price)+' · Giá vốn '+formatCurrency(item.unit_cost));
        }
    } else {
        line(report.product_name+' · Tồn '+report.stock+' · Giá vốn '+formatCurrency(report.unit_cost));
        if (report.order_report_id) line('Thuộc báo cáo đơn #'+report.order_report_id);
    }
    line('Đã bán '+report.total_sold+' · Doanh thu '+formatCurrency(report.revenue??report.total_revenue));
    line('Chi phí '+formatCurrency(report.cost??report.total_cost)+' · Lợi nhuận '+formatCurrency(report.profit??report.total_profit));
    modal.showModal();
}
