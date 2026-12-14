const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const products = [
  { id: 1, name: 'Wireless Headphones', price: 79.99, category: 'audio', stock: 12 },
  { id: 2, name: 'Mechanical Keyboard', price: 129.99, category: 'computing', stock: 8 },
  { id: 3, name: 'USB-C Hub', price: 39.5, category: 'computing', stock: 25 },
  { id: 4, name: 'Smart Speaker', price: 59, category: 'audio', stock: 0 },
  { id: 5, name: 'Webcam HD', price: 49.99, category: 'computing', stock: 15 },
  { id: 6, name: 'Power Bank', price: 29.99, category: 'mobile', stock: 30 },
];
const orders = [];

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/products', (req, res) => res.json(products));

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  if (email === 'demo@volt.test' && password === 'volt1234') {
    return res.json({ name: 'Demo' });
  }
  res.status(401).json({ error: 'Invalid email or password' });
});

app.post('/api/orders', (req, res) => {
  const { name, items } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }
  let total = 0;
  for (const it of items) {
    const p = products.find((x) => x.id === it.id);
    if (!p) return res.status(400).json({ error: 'Unknown product' });
    if (!Number.isInteger(it.qty) || it.qty < 1) {
      return res.status(400).json({ error: 'Quantity must be a whole number of at least 1' });
    }
    if (it.qty > p.stock) return res.status(400).json({ error: 'Not enough stock' });
    total += p.price * it.qty;
  }
  const order = { id: 'VLT-' + (1001 + orders.length), name, total: Math.round(total * 100) / 100 };
  orders.push(order);
  // pretend the payment provider takes a moment
  setTimeout(() => res.json({ orderId: order.id, total: order.total }), 150);
});

app.get('/api/orders/count', (req, res) => res.json({ count: orders.length }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Volt Shop running on http://localhost:${port}`));}
}
