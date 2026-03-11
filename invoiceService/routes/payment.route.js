// import express from 'express';
// import {
//   recordPayment,
//   getInvoicePaymentStatus,
//   getClientPayments,
//   deletePayment,
//   validatePaymentAccounts
// } from '../controllers/payment.controller.js';

// const router = express.Router();

// // Validate payment accounts
// router.get('/validate-accounts/:companyId', validatePaymentAccounts);

// // Record payment for invoice
// router.post('/:invoiceId/record-payment',recordPayment);

// // Get payment status for invoice
// router.get('/:invoiceId/payment-status', getInvoicePaymentStatus);

// // Get all payments for a client
// router.get('/client/:companyId/:clientName', getClientPayments);

// // Delete a payment
// router.delete('/:invoiceId/payments/:paymentId', deletePayment);

// export default router;