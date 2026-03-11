import mongoose from "mongoose";

const invoiceItemSchema = new mongoose.Schema({
  description: { type: String, required: true },
  hsnSac: { type: String },
  quantity: { type: Number, required: true, min: 1 },
  rate: { type: Number, required: true, min: 0 },
  taxableValue: { type: Number, required: true, min: 0 },
  gstRate: { type: Number, required: true, min: 0 },
  gstAmount: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 0 },
});

const addressSchema = new mongoose.Schema({
  name: { type: String, required: true },
  address: { type: String, required: true },
  stateCode: { type: String },
  GSTIN: { type: String },
});

const invoiceSchema = new mongoose.Schema(
  {
    companyId: {  // Simplified - just store as string/ObjectId
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    invoiceNo: { type: String, unique: true },
    poreferencevalue: { type: String },
    invoiceDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    referenceDate: { type: Date },
    currency: { type: String, default: "IND" },
    amountDue: { type: Number, required: true, min: 0 },
    netPayable: { type: Number },
    paymentMode: {
      type: String,
      enum: ["Bank-Transfer", "Credit-Card", "Debit-Card", "UPI", "Cash", "Cheque"],
      default: "Cash",
    },
    status: {
      type: String,
      enum: ["active", "inprogress", "completed", "pending", "cancelled"],
      default: "active",
    },

    // Simplified approval - just a string
    approvalStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },

    paymentStatus: {
      type: String,
      enum: ["unpaid", "partially_paid", "fully_paid", "overdue"],
      default: "unpaid",
    },

    billTo: { type: addressSchema, required: true },
    shipTo: { type: addressSchema, required: true },

    items: { type: [invoiceItemSchema], required: true },
    totalTaxableValue: { type: Number, required: true, min: 0 },
    totalCGSTAmount: { type: Number, required: true, min: 0 },
    totalSGSTAmount: { type: Number, required: true, min: 0 },
    totalIGSTAmount: { type: Number, required: true, min: 0 },
    tdsAmount: { type: Number, default: 0, min: 0 },
    totalTDSAmount: { type: Number, default: 0, min: 0 },

    valueInWords: { type: String, required: true },

    // SIMPLIFIED: Just store version info without references
    ref: [
      {
        versionNo: { type: Number, required: true },
        actionType: {
          type: String,
          enum: ["create", "update", "delete"],
          required: true,
        },
        status: {
          type: String,
          enum: ["Pending", "Approved", "Rejected"],
          default: "Pending",
        },
        statusDate: { type: Date, default: Date.now },
        snapshot: { type: mongoose.Schema.Types.Mixed },
        createdAt: { type: Date, default: Date.now },
      },
    ],

    // SIMPLIFIED: Just store userId as string/ObjectId
    createdBy: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

// SIMPLIFIED: Generate random invoice number instead of using counter
invoiceSchema.pre("save", async function (next) {
  if (this.invoiceNo) return next();
  
  // Simple random invoice number for demo
  const randomNum = Math.floor(10000 + Math.random() * 90000);
  this.invoiceNo = `INV-${new Date().getFullYear()}-${randomNum}`;
  next();
});

export const Invoice = mongoose.model("Invoice", invoiceSchema);