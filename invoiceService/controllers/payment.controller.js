// import mongoose from "mongoose";
// import { Invoice } from "../models/invoice.model.js";
// import Account from "../models/accountModel.js";
// import Journal from "../models/journalModel.js";
// import JournalLine from "../models/journalLineModel.js";
// import ApiResponse from "../utils/ApiResponse.js";
// import AppError from "../errors/AppError.js";
// import { createAuditLog } from "../utils/createAuditLog.js";
// import { generateJournalNumber } from "../utils/counter.js";


// // Record payment for an invoice
// export const recordPayment = async (req, res, next) => {
//   try {
//     const { invoiceId } = req.params;
//     const { paymentDate, receivedAmount, paymentMode, referenceNumber, tdsAdjusted = 0, remarks, createJournal = true, companyId } = req.body;

//     // Validate required fields
//     if (!receivedAmount || receivedAmount <= 0) {
//       throw new AppError("Valid payment amount is required", 400);
//     }

//     // Check user authentication
//     const userId = req.user?._id || req.user?.id || req.body.userId;
//     if (!userId) {
//       throw new AppError("User authentication required", 401);
//     }

//     // Fetch invoice
//     const invoice = await Invoice.findById(invoiceId);
//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Check if invoice belongs to company
//     if (invoice.companyId.toString() !== companyId) {
//       throw new AppError("Unauthorized access to invoice", 403);
//     }

//     // Check if sales journal is posted
//     if (!invoice.salesJournalId) {
//       throw new AppError("Please post the sales journal first before recording payments", 400);
//     }

//     // Calculate current payment status
//     const existingPayments = invoice.payments || [];
//     const totalReceived = existingPayments.reduce((sum, p) => sum + p.receivedAmount, 0);
//     const invoiceAmount = invoice.netPayable || invoice.amountDue;
//     const pendingAmount = invoiceAmount - totalReceived;

//     // Validate payment amount
//     if (receivedAmount > pendingAmount) {
//       throw new AppError(`Payment amount exceeds pending amount of ₹${pendingAmount}`, 400);
//     }

//     // Create payment record
//     const paymentRecord = {
//       _id: new mongoose.Types.ObjectId(),
//       paymentDate: new Date(paymentDate),
//       receivedAmount,
//       paymentMode,
//       referenceNumber,
//       tdsAdjusted,
//       remarks,
//       status: "recorded",
//       recordedBy: userId,
//       recordedAt: new Date(),
//     };

//     // Create journal entries if requested
//     let journal = null;
//     if (createJournal) {
//       journal = await createPaymentJournal(invoice, paymentRecord, userId, companyId);
//       if (journal) {
//         paymentRecord.journalId = journal._id;
//         paymentRecord.status = "posted";
//       }
//     }

//     // Add to invoice payments
//     invoice.payments = [...existingPayments, paymentRecord];

//     // Calculate new totals
//     const newTotalReceived = totalReceived + receivedAmount;
//     const newPendingAmount = invoiceAmount - newTotalReceived;

//     // Update invoice status
//     if (newPendingAmount <= 0) {
//       invoice.status = "completed";
//       invoice.paymentStatus = "fully_paid";
//       invoice.accountingStatus = "completed";
//     } else if (newTotalReceived > 0) {
//       invoice.paymentStatus = "partially_paid";
//     }

//     // Update invoice
//     invoice.updatedAt = new Date();
//     await invoice.save();

//     // Create audit log
//     await createAuditLog({
//       companyId,
//       module: "PAYMENT",
//       entityId: invoice._id,
//       actionType: createJournal ? "PAYMENT_RECORDED_AND_JOURNAL_POSTED" : "PAYMENT_RECORDED",
//       logs: [
//         {
//           field: "payment",
//           oldValue: null,
//           newValue: {
//             paymentDate,
//             receivedAmount,
//             paymentMode,
//             referenceNumber,
//             tdsAdjusted,
//             status: paymentRecord.status,
//           },
//         },
//         {
//           field: "invoicePaymentStatus",
//           oldValue: pendingAmount + receivedAmount === invoiceAmount ? "unpaid" : "partially_paid",
//           newValue: invoice.paymentStatus,
//         },
//       ],
//       userId,
//     });

//     return new ApiResponse({
//       message: "Payment recorded successfully",
//       data: {
//         payment: paymentRecord,
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           totalReceived: newTotalReceived,
//           pendingAmount: newPendingAmount,
//           paymentStatus: invoice.paymentStatus,
//           status: invoice.status,
//         },
//         journal: journal
//           ? {
//               id: journal._id,
//               number: journal.number,
//               referenceNumber: journal.referenceNumber,
//               voucherType: journal.voucherType,
//               date: journal.date,
//             }
//           : null,
//       },
//       statusCode: 201,
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Create payment journal
// const createPaymentJournal = async (invoice, paymentRecord, userId, companyId) => {
//   try {
//     // Get required accounts
//     const bankAccount = await Account.findOne({
//       companyId: companyId,
//       name: { $regex: /bank|current account/i },
//       isActive: true,
//     });

//     if (!bankAccount) {
//       throw new AppError("Bank account not found. Please configure accounts first.", 400);
//     }

//     // Find client account
//     let clientAccount = await Account.findOne({
//       companyId: companyId,
//       linkedClientName: invoice.billTo.name,
//       isActive: true,
//     });

//     if (!clientAccount) {
//       clientAccount = await Account.findOne({
//         companyId: companyId,
//         name: { $regex: new RegExp(invoice.billTo.name, "i") },
//         isActive: true,
//       });
//     }

//     if (!clientAccount) {
//       clientAccount = await Account.findOne({
//         companyId: companyId,
//         groupName: { $regex: /sundry debtors/i },
//         isActive: true,
//       });
//     }

//     if (!clientAccount) {
//       throw new AppError(`Client ledger account not found for ${invoice.billTo.name}. Please create or link a client account first.`, 400);
//     }

//     // Get TDS account (optional)
//     const tdsAccount = await Account.findOne({
//       companyId: companyId,
//       name: { $regex: /tds/i },
//       isActive: true,
//     });

//     // Generate journal number
//     const journalNumber = await generateJournalNumber(companyId);

//     // Calculate amounts
//     const netReceived = paymentRecord.receivedAmount - (paymentRecord.tdsAdjusted || 0);
//     const tdsAmount = paymentRecord.tdsAdjusted || 0;

//     // Create RECEIPT journal
//     const journal = new Journal({
//       companyId: companyId,
//       number: journalNumber,
//       date: paymentRecord.paymentDate,
//       referenceNumber: `RCPT-${invoice.invoiceNo}-${paymentRecord.referenceNumber || Date.now().toString().slice(-6)}`,
//       narration: `Payment received for Invoice ${invoice.invoiceNo} from ${invoice.billTo.name} via ${paymentRecord.paymentMode}`,
//       voucherType: "RECEIPT",
//       posted: true,
//       sourceType: "PAYMENT",
//       sourceId: invoice._id,
//       partyType: "Client",
//       partyName: invoice.billTo.name,
//       externalDocNo: paymentRecord.referenceNumber || invoice.invoiceNo,
//       createdBy: userId, // ✅ REQUIRED (FIX)
//       updatedBy: userId,
//       createdAt: new Date(),
//     });

//     await journal.save();

//     // Create journal lines for RECEIPT
//     const journalLines = [];

//     // Debit: Bank Account (Net Received)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: bankAccount._id,
//       debit: netReceived,
//       credit: 0,
//       narration: `Payment from ${invoice.billTo.name} for Invoice ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//     });

//     // Debit: TDS Account (if TDS adjusted)
//     if (tdsAmount > 0 && tdsAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: tdsAccount._id,
//         debit: tdsAmount,
//         credit: 0,
//         narration: `TDS deducted from ${invoice.billTo.name} for Invoice ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//       });
//     }

//     // Credit: Client Account (Total Received)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: clientAccount._id,
//       debit: 0,
//       credit: paymentRecord.receivedAmount,
//       narration: `Payment received for Invoice ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//     });

//     await JournalLine.insertMany(journalLines);

//     // Link client name to account if not already linked
//     if (invoice.billTo.name && !clientAccount.linkedClientName) {
//       await Account.findByIdAndUpdate(clientAccount._id, {
//         linkedClientName: invoice.billTo.name,
//       });
//     }

//     return journal;
//   } catch (error) {
//     console.error("Error creating payment journal:", error);
//     throw error;
//   }
// };

// // Get invoice payment status
// export const getInvoicePaymentStatus = async (req, res, next) => {
//   try {
//     const { invoiceId } = req.params;

//     const invoice = await Invoice.findById(invoiceId);
//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Calculate payment summary
//     const payments = invoice.payments || [];
//     const totalReceived = payments.reduce((sum, p) => sum + p.receivedAmount, 0);
//     const invoiceAmount = invoice.netPayable || invoice.amountDue;
//     const pendingAmount = Math.max(0, invoiceAmount - totalReceived);

//     // Calculate TDS adjusted
//     const totalTDSAdjusted = payments.reduce((sum, p) => sum + (p.tdsAdjusted || 0), 0);

//     // Get next due date
//     let nextDueDate = invoice.dueDate;
//     if (payments.length > 0) {
//       const lastPayment = payments[payments.length - 1];
//       nextDueDate = new Date(lastPayment.paymentDate);
//       nextDueDate.setDate(nextDueDate.getDate() + 30);
//     }

//     // Sort payments by date (newest first)
//     const sortedPayments = [...payments].sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));

//     // Get journal details for each payment
//     const paymentsWithJournal = await Promise.all(
//       sortedPayments.map(async (payment) => {
//         let journalDetails = null;
//         if (payment.journalId) {
//           const journal = await Journal.findById(payment.journalId).select("number voucherType date narration referenceNumber posted");
//           if (journal) {
//             journalDetails = {
//               number: journal.number,
//               voucherType: journal.voucherType,
//               date: journal.date,
//               narration: journal.narration,
//               referenceNumber: journal.referenceNumber,
//               posted: journal.posted,
//             };
//           }
//         }

//         return {
//           ...payment.toObject(),
//           journal: journalDetails,
//         };
//       }),
//     );

//     return new ApiResponse({
//       message: "Invoice payment status",
//       data: {
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           clientName: invoice.billTo.name,
//           amountDue: invoice.amountDue,
//           netPayable: invoice.netPayable,
//           dueDate: invoice.dueDate,
//           status: invoice.status,
//           salesJournalPosted: !!invoice.salesJournalId,
//         },
//         paymentSummary: {
//           totalAmount: invoiceAmount,
//           totalReceived,
//           pendingAmount,
//           totalTDSAdjusted,
//           paymentCount: payments.length,
//           paymentStatus: invoice.paymentStatus || (pendingAmount <= 0 ? "fully_paid" : totalReceived > 0 ? "partially_paid" : "unpaid"),
//           completionPercentage: invoiceAmount > 0 ? (totalReceived / invoiceAmount) * 100 : 0,
//         },
//         payments: paymentsWithJournal,
//         nextDueDate: pendingAmount > 0 ? nextDueDate : null,
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Get all payments for a client
// export const getClientPayments = async (req, res, next) => {
//   try {
//     const { companyId, clientName } = req.params;
//     const { startDate, endDate, page = 1, limit = 20 } = req.query;

//     // Build query
//     const query = {
//       companyId,
//       "billTo.name": clientName,
//       payments: { $exists: true, $ne: [] },
//     };

//     // Add date filter if provided
//     if (startDate || endDate) {
//       query.invoiceDate = {};
//       if (startDate) query.invoiceDate.$gte = new Date(startDate);
//       if (endDate) query.invoiceDate.$lte = new Date(endDate);
//     }

//     const skip = (page - 1) * limit;

//     // Get invoices with payments
//     const invoices = await Invoice.find(query).select("invoiceNo invoiceDate billTo amountDue netPayable payments status paymentStatus").skip(skip).limit(parseInt(limit)).sort({ invoiceDate: -1 });

//     // Flatten all payments with journal details
//     let allPayments = [];

//     for (const invoice of invoices) {
//       for (const payment of invoice.payments) {
//         let journalDetails = null;

//         if (payment.journalId) {
//           const journal = await Journal.findById(payment.journalId).select("number voucherType date narration referenceNumber posted");
//           if (journal) {
//             journalDetails = {
//               number: journal.number,
//               voucherType: journal.voucherType,
//               date: journal.date,
//               narration: journal.narration,
//               referenceNumber: journal.referenceNumber,
//               posted: journal.posted,
//               createdAt: journal.createdAt,
//               updatedAt: journal.updatedAt,
//             };
//           }
//         }

//         allPayments.push({
//           invoiceNo: invoice.invoiceNo,
//           invoiceDate: invoice.invoiceDate,
//           clientName: invoice.billTo.name,
//           invoiceAmountDue: invoice.amountDue,
//           invoiceNetPayable: invoice.netPayable,
//           invoiceStatus: invoice.status,
//           invoicePaymentStatus: invoice.paymentStatus,
//           ...payment.toObject(),
//           journal: journalDetails,
//         });
//       }
//     }

//     // Sort by payment date
//     allPayments.sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));

//     const total = await Invoice.countDocuments(query);

//     return new ApiResponse({
//       message: "Client payments retrieved",
//       data: {
//         payments: allPayments,
//         summary: {
//           totalInvoices: invoices.length,
//           totalPayments: allPayments.length,
//           totalAmount: allPayments.reduce((sum, p) => sum + p.receivedAmount, 0),
//           totalTDSAdjusted: allPayments.reduce((sum, p) => sum + (p.tdsAdjusted || 0), 0),
//         },
//         pagination: {
//           page: parseInt(page),
//           limit: parseInt(limit),
//           total: allPayments.length,
//           totalPages: Math.ceil(total / limit),
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Delete a payment
// export const deletePayment = async (req, res, next) => {
//   try {
//     const { invoiceId, paymentId } = req.params;

//     const invoice = await Invoice.findById(invoiceId);
//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Find and remove payment
//     const paymentIndex = invoice.payments.findIndex((p) => p._id.toString() === paymentId);
//     if (paymentIndex === -1) {
//       throw new AppError("Payment not found", 404);
//     }

//     await createAuditLog({
//       companyId: invoice.companyId,
//       module: "PAYMENT",
//       entityId: invoice._id,
//       actionType: "PAYMENT_DELETED",
//       logs: [
//         {
//           field: "payment",
//           oldValue: payment,
//           newValue: null,
//         },
//       ],
//       userId: req.user._id,
//     });

//     const payment = invoice.payments[paymentIndex];

//     // Check if journal exists and delete it
//     if (payment.journalId) {
//       await Journal.findByIdAndDelete(payment.journalId);
//       await JournalLine.deleteMany({ journalId: payment.journalId });
//     }

//     // Remove payment from array
//     invoice.payments.splice(paymentIndex, 1);

//     // Recalculate invoice status
//     const totalReceived = invoice.payments.reduce((sum, p) => sum + p.receivedAmount, 0);
//     const invoiceAmount = invoice.netPayable || invoice.amountDue;
//     const pendingAmount = invoiceAmount - totalReceived;

//     if (pendingAmount <= 0) {
//       invoice.status = "completed";
//       invoice.paymentStatus = "fully_paid";
//     } else if (totalReceived > 0) {
//       invoice.paymentStatus = "partially_paid";
//     } else {
//       invoice.paymentStatus = "unpaid";
//     }

//     invoice.updatedAt = new Date();
//     await invoice.save();

//     return new ApiResponse({
//       message: "Payment deleted successfully",
//       data: {
//         deletedPayment: payment,
//         invoice: {
//           id: invoice._id,
//           totalReceived,
//           pendingAmount,
//           paymentStatus: invoice.paymentStatus,
//           status: invoice.status,
//           updatedAt: invoice.updatedAt,
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Validate accounts for payment processing
// export const validatePaymentAccounts = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;

//     const requiredAccounts = [
//       {
//         type: "bank",
//         searchTerms: ["bank", "current account", "savings account"],
//         groupMatch: "Bank Accounts|Current Assets",
//         required: true,
//       },
//       {
//         type: "tds",
//         searchTerms: ["tds", "tax deducted at source"],
//         groupMatch: "Current Liabilities",
//         required: false,
//       },
//     ];

//     const existingAccounts = [];
//     const missingAccounts = [];

//     const allAccounts = await Account.find({
//       companyId,
//       isActive: true,
//     }).select("name code type groupName");

//     for (const reqAccount of requiredAccounts) {
//       let foundAccount = null;

//       for (const account of allAccounts) {
//         const accountNameLower = account.name.toLowerCase();
//         const nameMatches = reqAccount.searchTerms.some((term) => accountNameLower.includes(term.toLowerCase()));
//         const groupMatches = reqAccount.groupMatch && new RegExp(reqAccount.groupMatch, "i").test(account.groupName);

//         if (nameMatches || groupMatches) {
//           foundAccount = {
//             ...account.toObject(),
//             matchedBy: nameMatches ? "name" : "group",
//           };
//           break;
//         }
//       }

//       if (foundAccount) {
//         existingAccounts.push({
//           type: reqAccount.type,
//           name: foundAccount.name,
//           code: foundAccount.code,
//           groupName: foundAccount.groupName,
//           exists: true,
//           matchedBy: foundAccount.matchedBy,
//         });
//       } else if (reqAccount.required) {
//         missingAccounts.push({
//           type: reqAccount.type,
//           searchTerms: reqAccount.searchTerms,
//           groupMatch: reqAccount.groupMatch,
//           exists: false,
//           message: `Required account not found: ${reqAccount.searchTerms.join(", ")}`,
//         });
//       } else {
//         missingAccounts.push({
//           type: reqAccount.type,
//           searchTerms: reqAccount.searchTerms,
//           groupMatch: reqAccount.groupMatch,
//           exists: false,
//           optional: true,
//           message: `Optional account not found: ${reqAccount.searchTerms[0]}`,
//         });
//       }
//     }

//     const requiredMissing = missingAccounts.filter((acc) => !acc.optional);
//     const allRequiredAccountsExist = requiredMissing.length === 0;

//     return new ApiResponse({
//       message: "Payment account validation completed",
//       data: {
//         existingAccounts,
//         missingAccounts,
//         allRequiredAccountsExist,
//         requiredMissingCount: requiredMissing.length,
//         optionalMissingCount: missingAccounts.filter((acc) => acc.optional).length,
//         validationRules: {
//           bank: "Account with 'bank' in name OR in 'Bank Accounts' group",
//           tds: "Account with 'tds' in name (optional)",
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Update payment details
// export const updatePayment = async (req, res, next) => {
//   try {
//     const { invoiceId, paymentId } = req.params;
//     const { paymentDate, receivedAmount, paymentMode, referenceNumber, tdsAdjusted, remarks, companyId } = req.body;

//     const invoice = await Invoice.findById(invoiceId);
//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Check if invoice belongs to company
//     if (invoice.companyId.toString() !== companyId) {
//       throw new AppError("Unauthorized access to invoice", 403);
//     }

//     // Find payment
//     const paymentIndex = invoice.payments.findIndex((p) => p._id.toString() === paymentId);
//     if (paymentIndex === -1) {
//       throw new AppError("Payment not found", 404);
//     }
//     const auditLogs = [];

//     if (oldPayment.receivedAmount !== receivedAmount) {
//       auditLogs.push({
//         field: "receivedAmount",
//         oldValue: oldPayment.receivedAmount,
//         newValue: receivedAmount,
//       });
//     }

//     if (oldPayment.paymentMode !== paymentMode) {
//       auditLogs.push({
//         field: "paymentMode",
//         oldValue: oldPayment.paymentMode,
//         newValue: paymentMode,
//       });
//     }

//     if (oldPayment.referenceNumber !== referenceNumber) {
//       auditLogs.push({
//         field: "referenceNumber",
//         oldValue: oldPayment.referenceNumber,
//         newValue: referenceNumber,
//       });
//     }

//     if (oldPayment.tdsAdjusted !== tdsAdjusted) {
//       auditLogs.push({
//         field: "tdsAdjusted",
//         oldValue: oldPayment.tdsAdjusted,
//         newValue: tdsAdjusted,
//       });
//     }

//     const oldPayment = invoice.payments[paymentIndex];

//     // Update payment
//     invoice.payments[paymentIndex] = {
//       ...oldPayment,
//       paymentDate: paymentDate ? new Date(paymentDate) : oldPayment.paymentDate,
//       receivedAmount: receivedAmount || oldPayment.receivedAmount,
//       paymentMode: paymentMode || oldPayment.paymentMode,
//       referenceNumber: referenceNumber !== undefined ? referenceNumber : oldPayment.referenceNumber,
//       tdsAdjusted: tdsAdjusted !== undefined ? tdsAdjusted : oldPayment.tdsAdjusted,
//       remarks: remarks !== undefined ? remarks : oldPayment.remarks,
//       updatedAt: new Date(),
//     };

//     // Recalculate totals
//     const totalReceived = invoice.payments.reduce((sum, p) => sum + p.receivedAmount, 0);
//     const invoiceAmount = invoice.netPayable || invoice.amountDue;
//     const pendingAmount = invoiceAmount - totalReceived;

//     // Update invoice status
//     if (pendingAmount <= 0) {
//       invoice.status = "completed";
//       invoice.paymentStatus = "fully_paid";
//     } else if (totalReceived > 0) {
//       invoice.paymentStatus = "partially_paid";
//     } else {
//       invoice.paymentStatus = "unpaid";
//     }

//     invoice.updatedAt = new Date();
//     await invoice.save();

//     // Create audit log
//     await createAuditLog({
//       companyId,
//       module: "PAYMENT",
//       entityId: invoice._id,
//       actionType: "PAYMENT_UPDATED",
//       logs: auditLogs,
//       userId: req.user._id,
//     });

//     return new ApiResponse({
//       message: "Payment updated successfully",
//       data: {
//         payment: invoice.payments[paymentIndex],
//         invoice: {
//           id: invoice._id,
//           totalReceived,
//           pendingAmount,
//           paymentStatus: invoice.paymentStatus,
//           status: invoice.status,
//           updatedAt: invoice.updatedAt,
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Get payment journal details
// export const getPaymentJournalDetails = async (req, res, next) => {
//   try {
//     const { paymentId } = req.params;

//     // Find payment by paymentId in invoices
//     const invoice = await Invoice.findOne({
//       "payments._id": paymentId,
//     });

//     if (!invoice) {
//       throw new AppError("Payment not found", 404);
//     }

//     const payment = invoice.payments.find((p) => p._id.toString() === paymentId);

//     if (!payment || !payment.journalId) {
//       throw new AppError("Journal not found for this payment", 404);
//     }

//     // Get journal details
//     const journal = await Journal.findById(payment.journalId);

//     if (!journal) {
//       throw new AppError("Journal not found", 404);
//     }

//     // Get journal lines
//     const journalLines = await JournalLine.find({ journalId: journal._id }).populate("accountId", "name code groupName").sort("createdAt");

//     return new ApiResponse({
//       message: "Payment journal details",
//       data: {
//         journal: {
//           _id: journal._id,
//           number: journal.number,
//           date: journal.date,
//           voucherType: journal.voucherType,
//           narration: journal.narration,
//           referenceNumber: journal.referenceNumber,
//           posted: journal.posted,
//           sourceType: journal.sourceType,
//           partyType: journal.partyType,
//           partyName: journal.partyName,
//           externalDocNo: journal.externalDocNo,
//           createdAt: journal.createdAt,
//           updatedAt: journal.updatedAt,
//         },
//         payment: {
//           _id: payment._id,
//           paymentDate: payment.paymentDate,
//           receivedAmount: payment.receivedAmount,
//           paymentMode: payment.paymentMode,
//           referenceNumber: payment.referenceNumber,
//           tdsAdjusted: payment.tdsAdjusted,
//           remarks: payment.remarks,
//           status: payment.status,
//           recordedAt: payment.recordedAt,
//         },
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           clientName: invoice.billTo.name,
//         },
//         journalLines: journalLines.map((line) => ({
//           accountId: line.accountId._id,
//           accountName: line.accountId.name,
//           accountCode: line.accountId.code,
//           accountGroup: line.accountId.groupName,
//           debit: line.debit,
//           credit: line.credit,
//           narration: line.narration,
//           reference: line.reference,
//           createdAt: line.createdAt,
//         })),
//         totals: {
//           totalDebit: journalLines.reduce((sum, line) => sum + line.debit, 0),
//           totalCredit: journalLines.reduce((sum, line) => sum + line.credit, 0),
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };
