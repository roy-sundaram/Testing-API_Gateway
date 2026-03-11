import dotenv from 'dotenv';
dotenv.config();

export default {
  port: process.env.PORT || 3000,
  services: {
    invoice: process.env.INVOICE_SERVICE_URL || 'http://localhost:3001',
    masterData: process.env.MASTER_DATA_SERVICE_URL || 'http://localhost:3002'
  }
};