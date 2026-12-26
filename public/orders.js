let productList = [];
let orderList = [];
let currentCart = [];
let currentViewingOrderId = null;
// DOM Orders View
const ordersViewSection = document.getElementById('ordersViewSection');
const statTotalOrders = document.getElementById('statTotalOrders');
const statPendingOrders = document.getElementById('statPendingOrders');
const statCompletedRevenue = document.getElementById('statCompletedRevenue');
const orderCountBadge = document.getElementById('orderCountBadge');
const orderStatusFilter = document.getElementById('orderStatusFilter');
const btnReloadOrders = document.getElementById('btnReloadOrders');
const btnOpenCreateOrderModal = document.getElementById('btnOpenCreateOrderModal');
const orderTableBody = document.getElementById('orderTableBody');

// Order Create Modal
const orderCreateModal = document.getElementById('orderCreateModal');
const btnCloseOrderCreateModal = document.getElementById('btnCloseOrderCreateModal');
const btnCancelOrderCreate = document.getElementById('btnCancelOrderCreate');
const orderCreateForm = document.getElementById('orderCreateForm');
const orderCustomerName = document.getElementById('orderCustomerName');
const orderCustomerEmail = document.getElementById('orderCustomerEmail');
const selectOrderProduct = document.getElementById('selectOrderProduct');
const inputOrderProductQty = document.getElementById('inputOrderProductQty');
const btnAddItemToCart = document.getElementById('btnAddItemToCart');
const cartTableBody = document.getElementById('cartTableBody');
const cartTotalAmountDisplay = document.getElementById('cartTotalAmountDisplay');

// Order Detail Modal
const orderDetailModal = document.getElementById('orderDetailModal');
const btnCloseOrderDetailModal = document.getElementById('btnCloseOrderDetailModal');
const btnCloseOrderDetailBtn = document.getElementById('btnCloseOrderDetailBtn');
const orderDetailSummary = document.getElementById('orderDetailSummary');
const orderDetailItemsBody = document.getElementById('orderDetailItemsBody');
async function loadOrders() {
    orderTableBody.innerHTML = `
        <tr>
            <td colspan="7" class="py-12 text-center text-slate-400">
                <i class="fa-solid fa-spinner fa-spin text-xl text-blue-500 mb-2"></i>
                <p>Đang tải đơn hàng...</p>
            </td>
        </tr>
    `;

    try {
        const res = await request(`${ORDER_SERVICE_URL}/orders`, {
            method: 'GET',
            headers: getHeaders()
        });

        const data = await res.json();

        if (res.status === 401) {
            location.replace(AUTH_SERVICE_URL);
            showToast('Phiên làm việc hết hạn, vui lòng đăng nhập lại', 'error');
            return;
        }

        if (data.success && Array.isArray(data.data)) {
            orderList = data.data;
            applyOrderFilter();
            updateOrderStats(orderList);
        } else {
            showToast(data.message || 'Không thể tải danh sách đơn hàng', 'error');
        }
    } catch (err) {
        showToast('Lỗi kết nối máy chủ đơn hàng: ' + err.message, 'error');
        orderTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="py-12 text-center text-rose-500">
                    <p class="font-medium">Không tải được danh sách đơn hàng</p>
                </td>
            </tr>
        `;
    }
}

function updateOrderStats(items) {
    statTotalOrders.textContent = items.length;
    const pendingCount = items.filter(o => o.status === 'pending').length;
    statPendingOrders.textContent = pendingCount;

    const completedRev = items
        .filter(o => o.status === 'completed')
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    statCompletedRevenue.textContent = formatCurrency(completedRev);
}

function applyOrderFilter() {
    const selected = orderStatusFilter.value;
    let filtered = orderList;
    if (selected !== 'all') {
        filtered = orderList.filter(o => o.status === selected);
    }
    renderOrderTable(filtered);
}

orderStatusFilter.addEventListener('change', applyOrderFilter);
btnReloadOrders.addEventListener('click', () => {
    loadOrders();
    showToast('Đã làm mới danh sách đơn hàng');
});

function getStatusBadge(status) {
    if (status === 'completed') {
        return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fa-solid fa-check mr-1 text-[10px]"></i>Đã thanh toán và giao hàng</span>`;
    } else if (status === 'cancelled') {
        return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200"><i class="fa-solid fa-xmark mr-1 text-[10px]"></i>Đã hủy</span>`;
    }
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"><i class="fa-solid fa-clock mr-1 text-[10px]"></i>Chờ xử lý</span>`;
}

function renderOrderTable(items) {
    if (items.length === 0) {
        orderTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="py-12 text-center text-slate-400">
                    <i class="fa-regular fa-folder-open text-2xl mb-2"></i>
                    <p>Không có đơn hàng nào.</p>
                </td>
            </tr>
        `;
        orderCountBadge.textContent = '0 đơn hàng';
        return;
    }

    orderCountBadge.textContent = `${items.length} đơn hàng`;

    let html = '';
    items.forEach(ord => {
        html += `
            <tr class="hover:bg-slate-50 transition">
                <td class="py-3 px-3 text-center font-mono font-medium text-slate-600">#${ord.id}</td>
                <td class="py-3 px-4 font-semibold text-slate-900">${escapeHtml(ord.customer_name)}</td>
                <td class="py-3 px-4 text-slate-500">${escapeHtml(ord.customer_email || '—')}</td>
                <td class="py-3 px-4 text-right font-bold text-indigo-700">${formatCurrency(ord.total_amount)}</td>
                <td class="py-3 px-4 text-center">${getStatusBadge(ord.status)}</td>
                <td class="py-3 px-4 text-center text-slate-400 text-[11px]">${formatDate(ord.created_at)}</td>
                <td class="py-3 px-4 text-center">
                    <div class="flex items-center justify-center gap-1.5">
                        <button onclick="viewOrderDetail(${ord.id})" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded transition" title="Xem chi tiết">
                            <i class="fa-regular fa-eye"></i>
                        </button>
                        <button onclick="deleteOrder(${ord.id})" class="p-1.5 text-slate-400 hover:text-rose-600 rounded transition" title="Xóa đơn">
                            <i class="fa-regular fa-trash-can"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });

    orderTableBody.innerHTML = html;
}

// ================= CHI TIẾT ĐƠN HÀNG =================

window.viewOrderDetail = async function(id) {
    try {
        const res = await request(`${ORDER_SERVICE_URL}/orders/${id}`, {
            headers: getHeaders()
        });
        const data = await res.json();

        if (res.ok && data.success) {
            const ord = data.data;
            currentViewingOrderId = ord.id;

            orderDetailSummary.innerHTML = `
                <div><span class="text-slate-400">Mã đơn:</span> <span class="font-mono font-bold text-slate-800">#${ord.id}</span></div>
                <div><span class="text-slate-400">Trạng thái:</span> ${getStatusBadge(ord.status)}</div>
                <div><span class="text-slate-400">Khách hàng:</span> <span class="font-semibold text-slate-800">${escapeHtml(ord.customer_name)}</span></div>
                <div><span class="text-slate-400">Email:</span> <span class="text-slate-700">${escapeHtml(ord.customer_email || '—')}</span></div>
                <div><span class="text-slate-400">Thời gian tạo:</span> <span class="text-slate-600">${formatDate(ord.created_at)}</span></div>
                <div><span class="text-slate-400">Tổng thanh toán:</span> <span class="font-bold text-indigo-700">${formatCurrency(ord.total_amount)}</span></div>
            `;

            let itemsHtml = '';
            if (Array.isArray(ord.items) && ord.items.length > 0) {
                ord.items.forEach(it => {
                    const subtotal = Number(it.unit_price || 0) * Number(it.quantity || 1);
                    itemsHtml += `
                        <tr>
                            <td class="py-2.5 px-3 font-medium text-slate-800">${escapeHtml(it.product_name || `Sản phẩm #${it.product_id}`)}</td>
                            <td class="py-2.5 px-2 text-center font-semibold text-slate-700">${it.quantity}</td>
                            <td class="py-2.5 px-3 text-right text-slate-600">${formatCurrency(it.unit_price)}</td>
                            <td class="py-2.5 px-3 text-right font-bold text-indigo-700">${formatCurrency(subtotal)}</td>
                        </tr>
                    `;
                });
            } else {
                itemsHtml = `<tr><td colspan="4" class="py-4 text-center text-slate-400">Không có dữ liệu mặt hàng</td></tr>`;
            }

            orderDetailItemsBody.innerHTML = itemsHtml;

            // Xử lý các nút thao tác trạng thái:
            // Khi đơn hàng đã thành công (completed) thì không được chọn hủy hoặc đang xử lý
            const statusActionBox = document.getElementById('orderStatusActionButtons');
            if (statusActionBox) {
                if (ord.status === 'completed') {
                    statusActionBox.innerHTML = `
                        <span class="text-xs text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 inline-flex items-center gap-1">
                            <i class="fa-solid fa-lock text-[10px]"></i> Đã hoàn tất · <a class="underline" href="http://localhost:3003/?order_id=${ord.id}">Lập báo cáo</a>
                        </span>
                    `;
                } else if (ord.status === 'cancelled') {
                    statusActionBox.innerHTML = `
                        <span class="text-xs text-rose-700 font-semibold bg-rose-50 px-2.5 py-1 rounded border border-rose-200 inline-flex items-center gap-1">
                            <i class="fa-solid fa-ban text-[10px]"></i> Đơn đã bị hủy
                        </span>
                    `;
                } else {
                    statusActionBox.innerHTML = `
                        <button onclick="updateOrderStatusAction('completed')" class="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-medium border border-emerald-200 transition">
                            <i class="fa-solid fa-check mr-1 text-[10px]"></i>Hoàn thành
                        </button>
                        <button onclick="updateOrderStatusAction('cancelled')" class="px-2.5 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 font-medium border border-rose-200 transition">
                            <i class="fa-solid fa-xmark mr-1 text-[10px]"></i>Hủy đơn
                        </button>
                    `;
                }
            }

            orderDetailModal.classList.remove('hidden');
        } else {
            showToast(data.message || 'Không thể xem chi tiết đơn hàng', 'error');
        }
    } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
    }
};

window.updateOrderStatusAction = async function(status) {
    if (!currentViewingOrderId) return;
    if (status === 'completed' && !confirm('Xác nhận khách đã thanh toán và nhận hàng?')) return;

    try {
        const res = await request(`${ORDER_SERVICE_URL}/orders/${currentViewingOrderId}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ status })
        });
        const data = await res.json();

        if (res.ok && data.success) {
            showToast(status === 'completed' ? 'Đã hoàn thành đơn hàng' : 'Đã hủy đơn hàng');
            loadOrders();
            viewOrderDetail(currentViewingOrderId);
        } else {
            showToast(data.message || 'Không thể cập nhật trạng thái', 'error');
        }
    } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
    }
};

window.deleteOrder = async function(id) {
    const confirmDelete = confirm(`Bạn có chắc chắn muốn xóa đơn hàng #${id}?`);
    if (!confirmDelete) return;

    try {
        const res = await request(`${ORDER_SERVICE_URL}/orders/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        const data = await res.json();

        if (res.ok && data.success) {
            showToast('Đã xóa đơn hàng thành công');
            loadOrders();
        } else {
            showToast(data.message || 'Không thể xóa đơn hàng', 'error');
        }
    } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
    }
};

btnCloseOrderDetailModal.addEventListener('click', () => orderDetailModal.classList.add('hidden'));
btnCloseOrderDetailBtn.addEventListener('click', () => orderDetailModal.classList.add('hidden'));

// ================= TẠO ĐƠN HÀNG MỚI =================

function populateOrderProductSelect() {
    selectOrderProduct.innerHTML = '<option value="">-- Chọn sản phẩm --</option>';
    productList.forEach(p => {
        const disabled = p.quantity <= 0 ? 'disabled' : '';
        const stockLabel = p.quantity > 0 ? `(Tồn kho: ${p.quantity})` : '(Hết hàng)';
        selectOrderProduct.innerHTML += `
            <option value="${p.id}" ${disabled}>
                ${escapeHtml(p.name)} - ${formatCurrency(p.price)} ${stockLabel}
            </option>
        `;
    });
}

btnOpenCreateOrderModal.addEventListener('click', async () => {
    // Tải danh sách sản phẩm mới nhất để kiểm tra tồn kho
    try {
        const res = await request(`${PRODUCT_SERVICE_URL}/products`, { headers: getHeaders() });
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
            productList = data.data;
        }
    } catch (e) {}

    populateOrderProductSelect();
    currentCart = [];
    renderCartTable();
    orderCustomerName.value = '';
    orderCustomerEmail.value = '';
    orderCreateModal.classList.remove('hidden');
    const selected = new URLSearchParams(location.search).get('product_id');
    if (selected) {
        selectOrderProduct.value = selected;
        btnAddItemToCart.click();
        history.replaceState(null,'','/');
    }
    orderCustomerName.focus();
});

function closeOrderCreateModal() {
    orderCreateModal.classList.add('hidden');
    currentCart = [];
    renderCartTable();
}

btnCloseOrderCreateModal.addEventListener('click', closeOrderCreateModal);
btnCancelOrderCreate.addEventListener('click', closeOrderCreateModal);

btnAddItemToCart.addEventListener('click', () => {
    const productId = Number(selectOrderProduct.value);
    const qty = parseInt(inputOrderProductQty.value, 10);

    if (!productId) {
        showToast('Vui lòng chọn sản phẩm', 'error');
        return;
    }

    if (!qty || qty <= 0) {
        showToast('Số lượng phải lớn hơn 0', 'error');
        return;
    }

    const product = productList.find(p => p.id === productId);
    if (!product) {
        showToast('Sản phẩm không hợp lệ', 'error');
        return;
    }

    const existingItem = currentCart.find(i => i.product_id === productId);
    const existingQty = existingItem ? existingItem.quantity : 0;
    const requestedTotalQty = existingQty + qty;

    if (requestedTotalQty > product.quantity) {
        showToast(`Không đủ số lượng trong kho (Còn lại: ${product.quantity})`, 'error');
        return;
    }

    if (existingItem) {
        existingItem.quantity = requestedTotalQty;
    } else {
        currentCart.push({
            product_id: product.id,
            name: product.name,
            price: Number(product.price),
            quantity: qty
        });
    }

    renderCartTable();
    inputOrderProductQty.value = '1';
    showToast(`Đã thêm "${product.name}" vào đơn`);
});

window.removeCartItem = function(index) {
    currentCart.splice(index, 1);
    renderCartTable();
};

function renderCartTable() {
    if (currentCart.length === 0) {
        cartTableBody.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-slate-400 text-xs">Chưa có sản phẩm nào được chọn</td></tr>`;
        cartTotalAmountDisplay.textContent = '0 ₫';
        return;
    }

    let total = 0;
    let html = '';

    currentCart.forEach((item, idx) => {
        const subtotal = item.price * item.quantity;
        total += subtotal;
        html += `
            <tr>
                <td class="py-2 px-3 font-medium text-slate-800">${escapeHtml(item.name)}</td>
                <td class="py-2 px-2 text-center font-semibold text-slate-700">${item.quantity}</td>
                <td class="py-2 px-3 text-right text-slate-600">${formatCurrency(item.price)}</td>
                <td class="py-2 px-3 text-right font-bold text-indigo-700">${formatCurrency(subtotal)}</td>
                <td class="py-2 px-2 text-center">
                    <button type="button" onclick="removeCartItem(${idx})" class="text-rose-500 hover:text-rose-700">
                        <i class="fa-regular fa-trash-can"></i>
                    </button>
                </td>
            </tr>
        `;
    });

    cartTableBody.innerHTML = html;
    cartTotalAmountDisplay.textContent = formatCurrency(total);
}

orderCreateForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (currentCart.length === 0) {
        showToast('Vui lòng chọn ít nhất 1 sản phẩm vào đơn hàng', 'error');
        return;
    }

    const payload = {
        customer_name: orderCustomerName.value.trim(),
        customer_email: orderCustomerEmail.value.trim(),
        items: currentCart.map(i => ({
            product_id: i.product_id,
            unit_price: i.price,
            quantity: i.quantity
        }))
    };

    const submit = orderCreateForm.querySelector('[type=submit]');
    submit.disabled = true;
    try {
        const draft = await request(ORDER_SERVICE_URL+'/orders',{
            method:'POST', headers:getHeaders(),
            body:JSON.stringify({customer_name:payload.customer_name,customer_email:payload.customer_email,draft:true})
        });
        const result = await draft.json();
        if (!draft.ok) throw Error(result.message);
        payload.order_id = result.data.id;
        const res = await request(ORDER_SERVICE_URL+'/order_items', {
            method:'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (res.ok && data.success) {
            showToast('Tạo đơn hàng thành công!');
            closeOrderCreateModal();
            viewOrderDetail(data.data.id);
            loadOrders();

        } else {
            showToast(data.message || 'Không thể tạo đơn hàng', 'error');
        }
    } catch (err) {
        showToast('Lỗi gửi yêu cầu: ' + err.message, 'error');
    } finally { submit.disabled = false; }
});

loadOrders();

if (new URLSearchParams(location.search).has('product_id')) btnOpenCreateOrderModal.click();
