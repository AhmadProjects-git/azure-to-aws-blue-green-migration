const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const APP_ENV = process.env.APP_ENV || 'BLUE';       // BLUE or GREEN
const APP_VERSION = process.env.APP_VERSION || '1.0';
const CLOUD_PROVIDER = process.env.CLOUD_PROVIDER || 'LOCAL-WSL';

const pool = new Pool({
  host: process.env.DB_HOST || 'db',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'cloudpulse',
});

// Auto-create orders table on startup
async function initDB() {
  const query = `
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer_name VARCHAR(100) NOT NULL,
      item VARCHAR(100) NOT NULL,
      quantity INT DEFAULT 1,
      status VARCHAR(30) DEFAULT 'Pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;
  for (let i = 0; i < 10; i++) {
    try {
      await pool.query(query);
      console.log('Database connected and orders table ready.');
      return;
    } catch (err) {
      console.log(`DB not ready yet, retrying (${i + 1}/10)...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.error('Could not connect to database after retries.');
}

// Health check for ALB / Nginx
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'UP', db: 'CONNECTED', env: APP_ENV, version: APP_VERSION });
  } catch (err) {
    res.status(500).json({ status: 'DOWN', db: 'ERROR', error: err.message });
  }
});

// Environment info endpoint
app.get('/api/info', (req, res) => {
  res.json({
    app: 'CloudPulse',
    environment: APP_ENV,
    version: APP_VERSION,
    cloud: CLOUD_PROVIDER,
    timestamp: new Date().toISOString(),
  });
});

// GET all orders
app.get('/api/orders', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST new order
app.post('/api/orders', async (req, res) => {
  const { customer_name, item, quantity } = req.body;
  if (!customer_name || !item) {
    return res.status(400).json({ error: 'customer_name and item are required' });
  }
  try {
    const result = await pool.query(
      'INSERT INTO orders (customer_name, item, quantity) VALUES ($1, $2, $3) RETURNING *',
      [customer_name, item, quantity || 1]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE order
app.delete('/api/orders/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM orders WHERE id = $1', [req.params.id]);
    res.json({ message: 'Order deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`CloudPulse Backend [${APP_ENV} v${APP_VERSION}] running on port ${PORT}`);
  await initDB();
});