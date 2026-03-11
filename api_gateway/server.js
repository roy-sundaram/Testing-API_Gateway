import express from 'express';
import cors from 'cors';
import { createProxyMiddleware } from 'http-proxy-middleware';
import config from './config/index.js';
import { requestLogger } from './middleware/logging.js';

const app = express();

// Global middleware
app.use(cors());
app.use(express.json());
app.use(requestLogger);

// ============================================
// PURE PROXY ROUTES - Just forward requests
// ============================================

// Invoice Service Proxy (Port 3001)
app.use('/api/invoices', createProxyMiddleware({
  target: config.services.invoice,
  changeOrigin: true,
  onError: (err, req, res) => {
    console.error('Invoice Service Error:', err.message);
    res.status(503).json({ 
      success: false, 
      message: 'Invoice Service unavailable',
      service: 'invoice'
    });
  }
}));

// Master Data Service Proxy (Port 3002)
app.use('/api/master', createProxyMiddleware({
  target: config.services.masterData,
  changeOrigin: true,
  onError: (err, req, res) => {
    console.error('Master Data Service Error:', err.message);
    res.status(503).json({ 
      success: false, 
      message: 'Master Data Service unavailable',
      service: 'master'
    });
  }
}));

// Health check
app.get('/health', async (req, res) => {
  const health = {
    gateway: 'running',
    timestamp: new Date().toISOString(),
    services: {}
  };
  
  try {
    const response = await fetch(`${config.services.invoice}/health`);
    health.services.invoice = response.ok ? 'up' : 'down';
  } catch {
    health.services.invoice = 'down';
  }
  
  try {
    const response = await fetch(`${config.services.masterData}/health`);
    health.services.master = response.ok ? 'up' : 'down';
  } catch {
    health.services.master = 'down';
  }
  
  res.json(health);
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ 
    success: false, 
    message: 'Route not found in gateway' 
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Gateway Error:', err.message);
  res.status(500).json({ 
    success: false, 
    message: 'Gateway internal error' 
  });
});

const PORT = config.port || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 API Gateway running on port ${PORT}`);
  console.log(`📡 Invoice Service: ${config.services.invoice}`);
  console.log(`📡 Master Service: ${config.services.masterData}`);
  console.log(`\n📋 Available endpoints:`);
  console.log(`   - Proxy: /api/invoices/* → Invoice Service (3001)`);
  console.log(`   - Proxy: /api/master/*   → Master Service  (3002)`);
  console.log(`   - GET   /health          → Gateway health\n`);
});