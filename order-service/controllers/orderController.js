const axios = require('axios');
const pool = require('../config/db');

const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3001/products';

// Lấy danh sách tất cả đơn hàng
const getAllOrders = async (req, res) => {
    try {
        const [orders] = await pool.query(
            'SELECT id, customer_name, customer_email, total_amount, status, created_at, updated_at FROM orders WHERE status <> \'draft\' ORDER BY id DESC'
        );

        return res.status(200).json({
            success: true,
            total: orders.length,
            data: orders
        });
    } catch (error) {
        console.error('Lỗi getAllOrders:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi lấy danh sách đơn hàng',
            error: error.message
        });
    }
};

// Lấy chi tiết đơn hàng theo ID kèm danh sách sản phẩm
const getOrderById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || isNaN(id) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'ID đơn hàng không hợp lệ'
            });
        }

        const [orders] = await pool.query(
            'SELECT id, customer_name, customer_email, total_amount, status, created_at, updated_at FROM orders WHERE id = ?',
            [Number(id)]
        );

        if (orders.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Không tìm thấy đơn hàng #${id}`
            });
        }

        const [items] = await pool.query(
            'SELECT id, order_id, product_id, product_name, quantity, unit_price, total_price FROM order_items WHERE order_id = ?',
            [Number(id)]
        );

        return res.status(200).json({
            success: true,
            data: {
                ...orders[0],
                items
            }
        });
    } catch (error) {
        console.error('Lỗi getOrderById:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi khi lấy chi tiết đơn hàng',
            error: error.message
        });
    }
};

// Tạo đơn hàng mới kèm kiểm tra tồn kho từ Product Service
const createOrder = async (req, res) => {
    let conn;
    const debited = [];
    const adjust = (item, sign) => axios.put(PRODUCT_SERVICE_URL + '/' + item.product_id,
        {stock_delta:sign * item.quantity}, {headers:{Authorization:req.headers.authorization},timeout:5000});
    try {
        let { customer_name, customer_email, items } = req.body;
        const draftId = req.checkoutDraft;
        if (draftId) {
            const [[draft]] = await pool.execute("SELECT * FROM orders WHERE id=? AND status='draft'",[draftId]);
            if (!draft) return res.status(409).json({success:false,message:'Đơn đã xử lý hoặc không tồn tại'});
            ({customer_name,customer_email} = draft);
        }

        if (!customer_name || typeof customer_name !== 'string' || customer_name.trim() === '') {
            return res.status(400).json({
                success: false,
                message: 'Tên khách hàng là bắt buộc'
            });
        }

        if (!customer_email || typeof customer_email !== 'string' || customer_email.trim() === '') {
            return res.status(400).json({
                success: false,
                message: 'Email khách hàng là bắt buộc'
            });
        }

        if (!draftId && req.body.draft === true) {
            const [draft] = await pool.execute(
                "INSERT INTO orders (customer_name,customer_email,total_amount,status) VALUES (?,?,0,'draft')",
                [customer_name.trim(),customer_email.trim()]);
            return res.status(201).json({success:true,data:{id:draft.insertId,status:'draft'}});
        }
        // Chuẩn hóa danh sách mặt hàng (hỗ trợ cả items array hoặc single product shorthand)
        let orderItemsList = items;
        if (!orderItemsList && req.body.product_id) {
            orderItemsList = [{
                product_id: req.body.product_id,
                quantity: req.body.quantity || 1
            }];
        }

        if (!Array.isArray(orderItemsList) || orderItemsList.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Đơn hàng phải chứa ít nhất một sản phẩm'
            });
        }

        // Lấy token để gọi sang Product Service
        const token = req.token || (req.headers['authorization'] ? req.headers['authorization'].split(' ')[1] : '');
        const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

        // 1. Kiểm tra tồn kho và thông tin từng sản phẩm từ Product Service
        const validatedItems = [];
        let totalAmount = 0;

        for (const item of orderItemsList) {
            const productId = Number(item.product_id);
            const quantity = Number(item.quantity);

            if (!productId || isNaN(productId) || productId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: 'ID sản phẩm không hợp lệ'
                });
            }

            if (!Number.isSafeInteger(quantity) || quantity <= 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Số lượng sản phẩm phải lớn hơn 0'
                });
            }

            // Gọi liên dịch vụ sang Product Service
            let product;
            try {
                const productRes = await axios.get(`${PRODUCT_SERVICE_URL}/${productId}`, {
                    headers: authHeader,
                    timeout: 4000
                });
                product = productRes.data?.data;
            } catch (err) {
                if (err.response && err.response.status === 404) {
                    return res.status(400).json({
                        success: false,
                        message: `Sản phẩm #${productId} không tồn tại`
                    });
                }
                return res.status(500).json({
                    success: false,
                    message: `Không thể kết nối đến dịch vụ quản lý sản phẩm: ${err.message}`
                });
            }

            if (!product) {
                return res.status(400).json({
                    success: false,
                    message: `Không tìm thấy thông tin sản phẩm #${productId}`
                });
            }

            // Kiểm tra số lượng tồn kho
            if (product.quantity < quantity) {
                return res.status(400).json({
                    success: false,
                    message: `Sản phẩm "${product.name}" không đủ số lượng trong kho (còn: ${product.quantity}, yêu cầu: ${quantity})`
                });
            }

            const unitPrice = Number(product.price);
            if (item.unit_price != null && Number(item.unit_price) !== unitPrice) {
                return res.status(409).json({success:false,message:'Giá đã thay đổi. Vui lòng chọn lại sản phẩm.'});
            }
            const totalPrice = quantity * unitPrice;
            totalAmount += totalPrice;

            validatedItems.push({
                product_id: productId,
                product_name: product.name,
                quantity,
                unit_price: unitPrice,
                total_price: totalPrice
            });
        }

        // 2. Bắt đầu Transaction tạo đơn hàng và các mặt hàng
        conn = await pool.getConnection();
        await conn.beginTransaction();

        let newOrderId = draftId;
        if (draftId) {
            const [updated] = await conn.execute(
                "UPDATE orders SET total_amount=?,status='pending' WHERE id=? AND status='draft'",[totalAmount,draftId]);
            if (!updated.affectedRows) {
                await conn.rollback();
                return res.status(409).json({success:false,message:'Đơn đã được xử lý'});
            }
        } else {
            const [created] = await conn.execute(
                "INSERT INTO orders (customer_name,customer_email,total_amount,status) VALUES (?,?,?,'pending')",
                [customer_name.trim(),customer_email.trim(),totalAmount]);
            newOrderId = created.insertId;
        }
        const insertedItems = [];

        for (const item of validatedItems) {
            const [itemResult] = await conn.query(
                'INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)',
                [newOrderId, item.product_id, item.product_name, item.quantity, item.unit_price, item.total_price]
            );

            insertedItems.push({
                id: itemResult.insertId,
                order_id: newOrderId,
                product_id: item.product_id,
                product_name: item.product_name,
                quantity: item.quantity,
                unit_price: item.unit_price,
                total_price: item.total_price
            });

            await adjust(item,-1);
            debited.push(item);
        }

        await conn.commit();

        return res.status(201).json({
            success: true,
            message: 'Tạo đơn hàng thành công',
            data: {
                id: newOrderId,
                customer_name: customer_name.trim(),
                customer_email: customer_email.trim(),
                total_amount: totalAmount,
                status: 'pending',
                items: insertedItems
            }
        });

    } catch (error) {
        if (conn) await conn.rollback();
        for (const item of debited) {
            try { await adjust(item,1); }
            catch (err) { console.error('Cần đối soát kho',item.product_id,item.quantity,err.message); }
        }
        if (error.response?.status === 409) return res.status(409).json({success:false,message:'Không đủ tồn kho'});
        console.error('Lỗi createOrder:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi tạo đơn hàng',
            error: error.message
        });
    } finally {
        if (conn) conn.release();
    }
};

// Cập nhật trạng thái đơn hàng
const updateOrderStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, customer_name, customer_email } = req.body;

        if (!id || isNaN(id) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'ID đơn hàng không hợp lệ'
            });
        }

        const [existing] = await pool.query('SELECT * FROM orders WHERE id = ?', [Number(id)]);
        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Không tìm thấy đơn hàng #${id}`
            });
        }

        const currentOrder = existing[0];
        if (['draft','cancelled'].includes(currentOrder.status))
            return res.status(409).json({success:false,message:'Không thể đổi trạng thái đơn này'});
        const validStatuses = ['pending', 'completed', 'cancelled'];

        let newStatus = currentOrder.status;
        if (status !== undefined) {
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: `Trạng thái không hợp lệ. Chỉ chấp nhận: ${validStatuses.join(', ')}`
                });
            }

            // Đơn hàng đã hoàn thành thì không được chuyển về trạng thái đang xử lý hoặc hủy
            if (currentOrder.status === 'completed' && status !== 'completed') {
                return res.status(400).json({
                    success: false,
                    message: 'Đơn hàng đã hoàn thành, không thể chuyển sang trạng thái chờ xử lý hoặc đã hủy'
                });
            }

            newStatus = status;
        }

        const updatedCustomerName = customer_name ? customer_name.trim() : currentOrder.customer_name;
        const updatedCustomerEmail = customer_email ? customer_email.trim() : currentOrder.customer_email;

        const conn = await pool.getConnection();
        const restored = [];
        const adjust = (line,sign) => axios.put(PRODUCT_SERVICE_URL+'/'+line.product_id,
            {stock_delta:sign*line.quantity},{headers:{Authorization:req.headers.authorization},timeout:5000});
        try {
            await conn.beginTransaction();
            const [[locked]] = await conn.execute('SELECT status FROM orders WHERE id=? FOR UPDATE',[Number(id)]);
            if (!locked || locked.status !== currentOrder.status) {
                await conn.rollback();
                return res.status(409).json({success:false,message:'Đơn đã thay đổi, vui lòng tải lại'});
            }
            if (newStatus === 'cancelled') {
                const [lines] = await conn.execute('SELECT product_id,quantity FROM order_items WHERE order_id=?',[Number(id)]);
                for (const line of lines) {
                    await adjust(line,1);
                    restored.push(line);
                }
            }
            await conn.execute('UPDATE orders SET status=?,customer_name=?,customer_email=? WHERE id=?',
                [newStatus,updatedCustomerName,updatedCustomerEmail,Number(id)]);
            await conn.commit();
        } catch (error) {
            await conn.rollback();
            for (const line of restored) {
                try { await adjust(line,-1); }
                catch (err) { console.error('Cần đối soát kho',line.product_id,line.quantity,err.message); }
            }
            throw error;
        } finally {
            conn.release();
        }

        const [updatedRows] = await pool.query('SELECT * FROM orders WHERE id = ?', [Number(id)]);

        return res.status(200).json({
            success: true,
            message: 'Cập nhật đơn hàng thành công',
            data: updatedRows[0]
        });

    } catch (error) {
        console.error('Lỗi updateOrderStatus:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi cập nhật đơn hàng',
            error: error.message
        });
    }
};

// Xóa một đơn hàng
const deleteOrder = async (req, res) => {
    try {
        const { id } = req.params;

        if (!id || isNaN(id) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'ID đơn hàng không hợp lệ'
            });
        }

        const [existing] = await pool.query('SELECT * FROM orders WHERE id = ?', [Number(id)]);
        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Không tìm thấy đơn hàng #${id} để xóa`
            });
        }

        if (existing[0].status === 'pending') {
            return res.status(409).json({success:false,message:'Hãy hủy đơn để hoàn kho trước khi xóa'});
        }
        // Xóa đơn hàng (các order_items sẽ tự động xóa nhờ ON DELETE CASCADE)
        await pool.query('DELETE FROM orders WHERE id = ?', [Number(id)]);

        return res.status(200).json({
            success: true,
            message: `Đã xóa đơn hàng #${id}`,
            data: existing[0]
        });

    } catch (error) {
        console.error('Lỗi deleteOrder:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi xóa đơn hàng',
            error: error.message
        });
    }
};

module.exports = {
    getAllOrders,
    getOrderById,
    createOrder,
    updateOrderStatus,
    deleteOrder
};
