import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import invoiceRoutes from './routes/invoice.route.js';
import testRoutes from "./routes/test.route.js";
dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/invoice-demo', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => console.error('❌ MongoDB connection error:', err));

// Routes
app.use('/api/invoices', invoiceRoutes);
app.use("/api/test", testRoutes);
// Health check
app.get('/health', (req, res) => {
  res.json({
    service: 'invoice-service',
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Invoice Service API',
    endpoints: {
      create: 'POST /api/invoices/create',
      getAll: 'GET /api/invoices/getall/:companyId',
      getOne: 'GET /api/invoices/get/:id',
      update: 'PUT /api/invoices/put/:id',
      delete: 'DELETE /api/invoices/delete/:id',
      search: 'GET /api/invoices/search/:invoiceNo',
      download: 'GET /api/invoices/:id/download/word',
      pending: 'GET /api/invoices/pending-approval/:companyId',
      approve: 'PUT /api/invoices/update-approval/:id',
      bulk: 'POST /api/invoices/bulk-create'
    }
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Something went wrong!',
    error: err.message
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`🚀 Invoice Service running on http://localhost:${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
});
