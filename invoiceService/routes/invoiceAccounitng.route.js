// import express from 'express';
// import {
//   validateInvoiceAccounts,
//   createClientLedgerFromInvoice,
//   createJournalFromInvoice,
//   completeInvoiceAccounting,
//   getInvoiceAccountingStatus,
//   getInvoicesForAccounting
// } from '../controllers/invoiceAccounting.controller.js';

// const router = express.Router();

// // Validate required accounts for invoice processing
// router.get('/validate-accounts/:companyId',  validateInvoiceAccounts);

// // Create ledger for invoice client
// router.post('/:companyId/create-ledger', createClientLedgerFromInvoice);

// // Create journal from invoice
// router.post('/:companyId/create-journal', createJournalFromInvoice);

// // Complete full accounting process
// router.post('/:companyId/complete-accounting', completeInvoiceAccounting);

// // Get accounting status for specific invoice
// router.get('/:companyId/status/:invoiceId', getInvoiceAccountingStatus);

// // Get invoices needing accounting processing
// router.get('/:companyId/pending-accounting', getInvoicesForAccounting);

// export default router;
