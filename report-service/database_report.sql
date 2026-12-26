CREATE TABLE IF NOT EXISTS orders_reports (
    id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    total_sold INT NOT NULL,
    total_revenue DECIMAL(16,2) NOT NULL,
    total_cost DECIMAL(16,2) NOT NULL,
    total_profit DECIMAL(16,2) NOT NULL,
    items JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS product_reports (
    id INT PRIMARY KEY AUTO_INCREMENT,
    product_id INT NOT NULL,
    order_report_id INT,
    product_name VARCHAR(255) NOT NULL,
    stock INT NOT NULL,
    total_sold INT NOT NULL,
    unit_cost DECIMAL(16,2) NOT NULL,
    revenue DECIMAL(16,2) NOT NULL,
    cost DECIMAL(16,2) NOT NULL,
    profit DECIMAL(16,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_report_id) REFERENCES orders_reports(id) ON DELETE SET NULL
);
