import { Invoice } from "../models/invoice.model.js";
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { format } from "date-fns";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = path.join(__dirname, "../Templates");

// Helper function to format date
const formatDate = (date) => {
  return date ? format(new Date(date), "dd/MM/yyyy") : "";
};

// Calculate derived fields
const calculateDerivedFields = (invoiceData) => {
  if (invoiceData.amountDue !== undefined) {
    const tdsAmount = invoiceData.tdsAmount || 0;
    invoiceData.netPayable = invoiceData.amountDue - tdsAmount;
  }

  if (invoiceData.tdsAmount !== undefined) {
    invoiceData.totalTDSAmount = invoiceData.tdsAmount;
  }

  return invoiceData;
};

// ============== CREATE INVOICE ==============
export const createInvoice = async (req, res) => {
  try {
    const invoiceData = req.body;
    
    // Calculate derived fields
    calculateDerivedFields(invoiceData);

    // Convert date strings to Date objects
    invoiceData.invoiceDate = new Date(invoiceData.invoiceDate);
    invoiceData.dueDate = new Date(invoiceData.dueDate);
    if (invoiceData.referenceDate) {
      invoiceData.referenceDate = new Date(invoiceData.referenceDate);
    }

    // Create invoice
    const invoice = new Invoice({
      ...invoiceData,
      status: "pending",
      approvalStatus: "Pending",
      createdBy: req.body.createdBy || "demo-user",
    });

    await invoice.save();

    // Create version 1 in ref array
    invoice.ref = [{
      versionNo: 1,
      actionType: "create",
      status: "Pending",
      snapshot: invoice.toObject(),
      createdAt: new Date(),
    }];

    await invoice.save();

    res.status(201).json({
      success: true,
      message: "Invoice created successfully",
      data: invoice,
    });
  } catch (error) {
    console.error("Error creating invoice:", error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: "Validation error",
        error: Object.values(error.errors).map(err => err.message)
      });
    }
    
    res.status(500).json({
      success: false,
      message: "Failed to create invoice",
      error: error.message,
    });
  }
};

// ============== GET ALL INVOICES ==============
export const getAllInvoices = async (req, res) => {
  try {
    const { companyId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = { companyId };

    // Optional filters
    if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.invoiceNo) filter.invoiceNo = { $regex: req.query.invoiceNo, $options: "i" };
    
    // Date range filters
    if (req.query.fromDate || req.query.toDate) {
      filter.invoiceDate = {};
      if (req.query.fromDate) filter.invoiceDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) filter.invoiceDate.$lte = new Date(req.query.toDate);
    }

    const invoices = await Invoice.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Invoice.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: invoices,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        limit,
      },
    });
  } catch (error) {
    console.error("Error fetching invoices:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch invoices",
      error: error.message,
    });
  }
};

// ============== GET SINGLE INVOICE ==============
export const getInvoice = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
      });
    }

    const invoice = await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch invoice",
      error: error.message,
    });
  }
};

// ============== UPDATE INVOICE ==============
export const updateInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
      });
    }

    const invoice = await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    // Calculate derived fields
    calculateDerivedFields(updateData);

    // Convert dates
    if (updateData.invoiceDate) updateData.invoiceDate = new Date(updateData.invoiceDate);
    if (updateData.dueDate) updateData.dueDate = new Date(updateData.dueDate);

    // Create new version for approval
    const newVersion = {
      versionNo: (invoice.ref?.length || 0) + 1,
      actionType: "update",
      status: "Pending",
      snapshot: updateData,
      createdAt: new Date(),
    };

    invoice.ref = invoice.ref || [];
    invoice.ref.push(newVersion);
    invoice.approvalStatus = "Pending";
    
    await invoice.save();

    res.status(200).json({
      success: true,
      message: "Invoice update submitted for approval",
      data: invoice,
    });
  } catch (error) {
    console.error("Error updating invoice:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update invoice",
      error: error.message,
    });
  }
};

// ============== DELETE SINGLE INVOICE ==============
export const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
      });
    }

    const invoice = await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    // Create delete version for approval
    const deleteVersion = {
      versionNo: (invoice.ref?.length || 0) + 1,
      actionType: "delete",
      status: "Pending",
      snapshot: invoice.toObject(),
      createdAt: new Date(),
    };

    invoice.ref = invoice.ref || [];
    invoice.ref.push(deleteVersion);
    invoice.approvalStatus = "Pending";
    
    await invoice.save();

    res.status(200).json({
      success: true,
      message: "Delete request submitted for approval",
      data: invoice,
    });
  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({
      success: false,
      message: "Failed to submit delete request",
      error: error.message,
    });
  }
};

// ============== DELETE MULTIPLE INVOICES (Optional) ==============
// If you really need this function, uncomment it
/*
export const deleteMultipleInvoices = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid invoice IDs",
      });
    }

    const results = [];
    
    for (const id of ids) {
      try {
        const invoice = await Invoice.findById(id);
        if (invoice) {
          const deleteVersion = {
            versionNo: (invoice.ref?.length || 0) + 1,
            actionType: "delete",
            status: "Pending",
            snapshot: invoice.toObject(),
            createdAt: new Date(),
          };
          
          invoice.ref = invoice.ref || [];
          invoice.ref.push(deleteVersion);
          invoice.approvalStatus = "Pending";
          await invoice.save();
          
          results.push({ id, success: true });
        }
      } catch (error) {
        results.push({ id, success: false, error: error.message });
      }
    }

    res.status(200).json({
      success: true,
      message: `Processed ${results.length} invoices`,
      data: results,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete invoices",
      error: error.message,
    });
  }
};
*/

// ============== UPDATE APPROVAL STATUS ==============
export const updateInvoiceApprovalStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { approvalStatus, versionNo } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
      });
    }

    const invoice = await Invoice.findById(id);
    
    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    // Find the specific version
    const versionIndex = invoice.ref.findIndex(v => v.versionNo === versionNo);
    
    if (versionIndex === -1) {
      return res.status(404).json({
        success: false,
        message: "Version not found",
      });
    }

    const version = invoice.ref[versionIndex];
    version.status = approvalStatus;
    version.statusDate = new Date();

    // Handle APPROVAL
    if (approvalStatus === "Approved") {
      if (version.actionType === "create" || version.actionType === "update") {
        // Apply the snapshot to main invoice
        const snapshot = version.snapshot;
        Object.keys(snapshot).forEach(key => {
          if (key !== "_id" && key !== "__v" && key !== "ref") {
            invoice[key] = snapshot[key];
          }
        });
        invoice.approvalStatus = "Approved";
        
      } else if (version.actionType === "delete") {
        // Actually delete the invoice
        await Invoice.findByIdAndDelete(id);
        return res.status(200).json({
          success: true,
          message: "Invoice deleted successfully",
        });
      }
    } 
    // Handle REJECTION
    else if (approvalStatus === "Rejected") {
      if (version.actionType === "create") {
        // If CREATE is rejected, delete the invoice
        await Invoice.findByIdAndDelete(id);
        return res.status(200).json({
          success: true,
          message: "Invoice creation rejected and removed",
        });
      } else {
        invoice.approvalStatus = "Approved";
      }
    }

    await invoice.save();

    res.status(200).json({
      success: true,
      message: `Invoice ${version.actionType} ${approvalStatus.toLowerCase()} successfully`,
      data: invoice,
    });
  } catch (error) {
    console.error("Error updating approval status:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update approval status",
      error: error.message,
    });
  }
};

// ============== GET PENDING APPROVAL INVOICES ==============
export const getPendingApprovalInvoices = async (req, res) => {
  try {
    const { companyId } = req.params;

    const invoices = await Invoice.find({
      companyId,
      approvalStatus: "Pending",
    }).lean();

    // Process each invoice to get latest pending version
    const pendingInvoices = invoices.map(invoice => {
      const pendingVersions = invoice.ref?.filter(v => v.status === "Pending") || [];
      if (pendingVersions.length === 0) return null;
      
      const latestPending = pendingVersions.reduce((latest, current) => 
        current.versionNo > latest.versionNo ? current : latest
      );
      
      return { ...invoice, pendingVersion: latestPending };
    }).filter(Boolean);

    res.status(200).json({
      success: true,
      data: pendingInvoices,
    });
  } catch (error) {
    console.error("Error fetching pending approvals:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch pending approvals",
      error: error.message,
    });
  }
};

// ============== GENERATE WORD DOCUMENT ==============
const generateWordDocument = async (invoice) => {
  try {
    const templateName = invoice.withSignature 
      ? "Invoice-Template With Signeture.docx" 
      : "Invoice-Template without signeture.docx";

    const templatePath = path.join(TEMPLATES_DIR, templateName);

    // Check if template exists
    if (!fs.existsSync(templatePath)) {
      throw new Error(`Template file not found: ${templateName}`);
    }

    const content = fs.readFileSync(templatePath, "binary");
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    // Prepare data for template
    const templateData = {
      InvoiceNo: invoice.invoiceNo,
      InvoiceDate: formatDate(invoice.invoiceDate),
      DueDate: formatDate(invoice.dueDate),
      purchaseorderreference: invoice.poreferencevalue || "",
      AmountDue: invoice.amountDue?.toFixed(2) || "0.00",
      NetPayable: (invoice.netPayable || invoice.amountDue)?.toFixed(2) || "0.00",
      TotalTaxableValue: invoice.totalTaxableValue?.toFixed(2) || "0.00",
      CGST: (invoice.totalCGSTAmount || 0).toFixed(2),
      SGST: (invoice.totalSGSTAmount || 0).toFixed(2),
      IGST: (invoice.totalIGSTAmount || 0).toFixed(2),

      BillToClientName: invoice.billTo.name,
      BillToAddress: invoice.billTo.address,
      BillToStateCode: invoice.billTo.stateCode || "",
      BillToGSTIN: invoice.billTo.GSTIN || "",

      ShipToClientName: invoice.shipTo.name,
      ShipToAddress: invoice.shipTo.address,
      ShipToStateCode: invoice.shipTo.stateCode || "",
      ShipToGSTIN: invoice.shipTo.GSTIN || "",

      items: invoice.items.map((item, index) => ({
        index: index + 1,
        description: item.description,
        hsnSac: item.hsnSac || "",
        quantity: item.quantity,
        rate: item.rate.toFixed(2),
        taxableValue: item.taxableValue.toFixed(2),
        gstRate: `${item.gstRate}%`,
        gstAmount: item.gstAmount.toFixed(2),
        total: item.total.toFixed(2),
      })),
    };

    doc.render(templateData);
    return doc.getZip().generate({ type: "nodebuffer" });
  } catch (error) {
    console.error("Error generating Word document:", error);
    throw error;
  }
};

// ============== DOWNLOAD WORD INVOICE ==============
export const downloadWordInvoice = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invoice ID",
      });
    }

    const invoice = await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    const buffer = await generateWordDocument(invoice);

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename=Invoice_${invoice.invoiceNo}.docx`);
    res.send(buffer);
  } catch (error) {
    console.error("Error downloading Word invoice:", error);
    res.status(500).json({
      success: false,
      message: "Failed to download Word invoice",
      error: error.message,
    });
  }
};

// ============== SEARCH INVOICE BY NUMBER ==============
export const searchInvoiceByNumber = async (req, res) => {
  try {
    const { invoiceNo } = req.params;
    
    const invoice = await Invoice.findOne({ invoiceNo });

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found"
      });
    }

    res.status(200).json({
      success: true,
      data: invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to search invoice",
      error: error.message
    });
  }
};

// ============== BULK CREATE INVOICES ==============
export const bulkCreateInvoices = async (req, res) => {
  try {
    const { invoices } = req.body;

    if (!invoices || !Array.isArray(invoices) || invoices.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide an array of invoices",
      });
    }

    const results = { created: 0, failed: 0, errors: [] };
    const createdInvoices = [];

    for (let i = 0; i < invoices.length; i++) {
      try {
        const invoiceData = invoices[i];

        // Basic validation
        if (!invoiceData.invoiceDate || !invoiceData.dueDate) {
          throw new Error(`Invoice ${i + 1}: Missing required date fields`);
        }

        calculateDerivedFields(invoiceData);

        invoiceData.invoiceDate = new Date(invoiceData.invoiceDate);
        invoiceData.dueDate = new Date(invoiceData.dueDate);

        const invoice = new Invoice({
          ...invoiceData,
          status: "pending",
          approvalStatus: "Pending",
          createdBy: req.body.createdBy || "demo-user",
        });

        await invoice.save();

        invoice.ref = [{
          versionNo: 1,
          actionType: "create",
          status: "Pending",
          snapshot: invoice.toObject(),
          createdAt: new Date(),
        }];

        await invoice.save();

        results.created++;
        createdInvoices.push(invoice);
      } catch (error) {
        results.failed++;
        results.errors.push({ index: i + 1, error: error.message });
      }
    }

    res.status(results.created > 0 ? 201 : 400).json({
      success: results.created > 0,
      message: `Bulk upload completed. Created: ${results.created}, Failed: ${results.failed}`,
      data: results,
    });
  } catch (error) {
    console.error("Bulk create error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error during bulk upload",
      error: error.message,
    });
  }
};