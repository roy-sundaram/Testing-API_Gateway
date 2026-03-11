import express from "express";
import {
  createInvoice,
  getAllInvoices,
  getInvoice,
  updateInvoice,
  deleteInvoice,
  downloadWordInvoice,
  searchInvoiceByNumber,
  getPendingApprovalInvoices,
  updateInvoiceApprovalStatus,
  bulkCreateInvoices
} from "../controllers/invoice.controller.js";

const router = express.Router();

// Create invoice
router.post("/create", createInvoice);

// Bulk create invoices
router.post("/bulk-create", bulkCreateInvoices);

// Get all invoices
router.get("/getall/:companyId", getAllInvoices);

// Get single invoice
router.get("/get/:id", getInvoice);

// Update invoice
router.put("/put/:id", updateInvoice);

// Delete invoice
router.delete("/delete/:id", deleteInvoice);

// Search invoice by number
router.get("/search/:invoiceNo", searchInvoiceByNumber);

// Download Word invoice
router.get("/:id/download/word", downloadWordInvoice);

// Pending approval invoices
router.get("/pending-approval/:companyId", getPendingApprovalInvoices);

// Update approval status
router.put("/update-approval/:id", updateInvoiceApprovalStatus);

export default router;