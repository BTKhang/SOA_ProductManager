const express = require('express');
const router = express.Router();
const orderItemController = require('../controllers/orderItemController');
const { verifyToken } = require('../middlewares/authMiddleware');

router.use(verifyToken);

router.get('/', orderItemController.getAllOrderItems);
router.get('/:id', orderItemController.getOrderItemById);
const {createOrder} = require('../controllers/orderController');
router.post('/', (req,res) => {
    if (!Array.isArray(req.body.items)) return orderItemController.createOrderItem(req,res);
    const id = Number(req.body.order_id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({success:false,message:'Mã đơn không hợp lệ'});
    req.checkoutDraft = id;
    return createOrder(req,res);
});
router.put('/:id', orderItemController.updateOrderItem);
router.delete('/:id', orderItemController.deleteOrderItem);

module.exports = router;
