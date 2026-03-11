// import mongoose from "mongoose";
// import { Invoice } from "../models/invoice.model.js";
// import Account from "../models/accountModel.js";
// import Journal from "../models/journalModel.js";
// import JournalLine from "../models/journalLineModel.js";
// import ApiResponse from "../utils/ApiResponse.js";
// import AppError from "../errors/AppError.js";
// import { createAuditLog } from "../utils/createAuditLog.js";
// import { calculateFinancialYear } from "../utils/calculateUtil.js";
// import { incrementCounterRepo } from "../repos/counterRepo.js";
// import { generateJournalNumber } from "../utils/counter.js";


// // Validate if required accounts exist
// export const validateInvoiceAccounts = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;

//     const requiredAccounts = [
//       {
//         type: "sales",
//         searchTerms: ["sales", "revenue", "income"],
//         groupMatch: "Income",
//         required: true,
//       },
//       {
//         type: "debtor",
//         searchTerms: ["sundry debtors", "debtors", "accounts receivable"],
//         groupMatch: "Sundry Debtors|Current Assets",
//         required: true,
//       },
//       {
//         type: "tds",
//         searchTerms: ["tds", "tax deducted at source"],
//         groupMatch: "Current Liabilities",
//         required: false,
//       },
//       {
//         type: "cgst",
//         searchTerms: ["cgst", "central gst"],
//         groupMatch: "Current Liabilities|Duties & Taxes",
//         required: false,
//       },
//       {
//         type: "sgst",
//         searchTerms: ["sgst", "state gst"],
//         groupMatch: "Current Liabilities|Duties & Taxes",
//         required: false,
//       },
//       {
//         type: "igst",
//         searchTerms: ["igst", "integrated gst"],
//         groupMatch: "Current Liabilities|Duties & Taxes",
//         required: false,
//       },
//     ];

//     const existingAccounts = [];
//     const missingAccounts = [];

//     const allAccounts = await Account.find({
//       companyId,
//       isActive: true,
//     }).select("name code type groupName groupId");

//     for (const reqAccount of requiredAccounts) {
//       let foundAccount = null;

//       for (const account of allAccounts) {
//         const accountNameLower = account.name.toLowerCase();
//         const nameMatches = reqAccount.searchTerms.some((term) => accountNameLower.includes(term.toLowerCase()));
//         const groupMatches = reqAccount.groupMatch && new RegExp(reqAccount.groupMatch, "i").test(account.groupName);
//         const typeMatches = reqAccount.type === "sales" ? account.type === "revenueAccount" : true;

//         if ((nameMatches || groupMatches) && typeMatches) {
//           foundAccount = {
//             ...account.toObject(),
//             matchedBy: nameMatches ? "name" : "group",
//             matchedTerm: reqAccount.searchTerms.find((term) => accountNameLower.includes(term.toLowerCase())),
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
//           accountId: foundAccount._id,
//           exists: true,
//           matchedBy: foundAccount.matchedBy,
//           matchedTerm: foundAccount.matchedTerm,
//         });
//       } else if (reqAccount.required) {
//         missingAccounts.push({
//           type: reqAccount.type,
//           searchTerms: reqAccount.searchTerms,
//           groupMatch: reqAccount.groupMatch,
//           exists: false,
//           message: `No account found matching: ${reqAccount.searchTerms.join(", ")}`,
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

//     const requiredMissing = missingAccounts.filter((acc) => acc.required !== false && !acc.optional);
//     const allRequiredAccountsExist = requiredMissing.length === 0;

//     return new ApiResponse({
//       message: "Account validation completed",
//       data: {
//         existingAccounts,
//         missingAccounts,
//         allRequiredAccountsExist,
//         requiredMissingCount: requiredMissing.length,
//         optionalMissingCount: missingAccounts.filter((acc) => acc.optional).length,
//         validationRules: {
//           sales: "Account with 'sales' in name OR revenueAccount type",
//           debtor: "Account in 'Sundry Debtors' or 'Current Assets' group",
//           tds: "Account with 'tds' in name (optional)",
//           gst: "Accounts with 'cgst', 'sgst', 'igst' in name (optional)",
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Helper function to generate ledger code
// const generateLedgerCode = async (companyId, invoice) => {
//   const invoiceNumberDigits = invoice.invoiceNo.replace(/\D/g, "").slice(-6);
//   const baseCode = `1101${invoiceNumberDigits.padStart(4, "0")}`;
//   let counter = 0;
//   let finalCode = baseCode;

//   while (counter < 100) {
//     const existingAccount = await Account.findOne({
//       companyId,
//       code: finalCode,
//     });
//     if (!existingAccount) return finalCode;
//     counter++;
//     finalCode = `1101${invoiceNumberDigits.padStart(4, "0")}${counter.toString().padStart(2, "0")}`;
//   }
//   return `1101${Date.now().toString().slice(-8)}`;
// };

// // Create ledger accounts for invoice client
// export const createClientLedgerFromInvoice = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;
//     const { invoiceId } = req.body;

//     if (!invoiceId) {
//       throw new AppError("Invoice ID is required", 400);
//     }

//     // Fetch invoice
//     const invoice = await Invoice.findOne({
//       _id: invoiceId,
//       companyId,
//     });

//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Calculate netPayable
//     const netPayable = invoice.netPayable || invoice.amountDue - (invoice.tdsAmount || 0);
//     let clientLedger = await Account.findOne({
//       companyId,
//       linkedClientName: invoice.billTo.name,
//       groupName: "Sundry Debtors",
//     });

//     let ledgerCreated = false;

//     if (!clientLedger) {
//       // Create the ledger (only once per client)
//       const ledgerCode = await generateLedgerCode(companyId, invoice);

//       // Find Sundry Debtors group
//       const sundryDebtorsGroup = await Account.findOne({
//         companyId,
//         groupName: "Sundry Debtors",
//         isActive: true,
//       });
//       if (!sundryDebtorsGroup) {
//         throw new AppError("Sundry Debtors group not found. Please create it first.", 400);
//       }

//       // Generate unique name using invoice number to avoid duplicates
//       const uniqueName = `${invoice.billTo.name} (${invoice.invoiceNo})`;

//       // Check if this name already exists
//       const existingWithName = await Account.findOne({
//         companyId,
//         name: uniqueName,
//         groupName: "Sundry Debtors",
//       });

//       if (existingWithName) {
//         // Use existing account if name already exists
//         clientLedger = existingWithName;
//         // Update linkedClientName if not set
//         if (!clientLedger.linkedClientName) {
//           clientLedger.linkedClientName = invoice.billTo.name;
//           await clientLedger.save();
//         }
//       } else {
//         // Create new ledger for client
//         clientLedger = new Account({
//           companyId,
//           name: uniqueName,
//           code: ledgerCode,
//           type: "balanceSheet",
//           subType: "current",
//           groupId: sundryDebtorsGroup.groupId,
//           groupName: "Sundry Debtors",
//           openingBalance: 0,
//           openingType: "debit",
//           isActive: true,
//           linkedClientName: invoice.billTo.name,
//           linkedClientGSTIN: invoice.billTo.GSTIN,
//           description: `Client account for ${invoice.billTo.name} (Created from Invoice ${invoice.invoiceNo})`,
//           createdAt: new Date(),
//           updatedAt: new Date(),
//         });

//         await clientLedger.save();
//         ledgerCreated = true;
//       }
//     } else {
//       // Account exists, just ensure it has the client info
//       if (!clientLedger.linkedClientName) {
//         clientLedger.linkedClientName = invoice.billTo.name;
//         clientLedger.updatedAt = new Date();
//         await clientLedger.save();
//       }
//     }

//     await Invoice.findByIdAndUpdate(invoice._id, {
//       status: "completed",
//       accountingStatus: "completed",
//       debtorLedgerId: clientLedger._id,
//       updatedAt: new Date(),
//     });
//     // Create audit log
//     await createAuditLog({
//       companyId,
//       module: "INVOICE_ACCOUNTING",
//       entityId: invoice._id,
//       actionType: ledgerCreated ? "CLIENT_LEDGER_CREATED" : "CLIENT_LEDGER_LINKED",
//       logs: [
//         {
//           field: "debtorLedger",
//           oldValue: null,
//           newValue: {
//             ledgerId: clientLedger._id,
//             ledgerName: clientLedger.name,
//           },
//         },
//         {
//           field: "accountingStatus",
//           oldValue: "pending",
//           newValue: "completed",
//         },
//       ],
//       userId: req.user._id,
//     });

//     return new ApiResponse({
//       message: ledgerCreated ? "Client ledger created successfully" : "Client ledger already exists",
//       data: {
//         ledger: clientLedger,
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           clientName: invoice.billTo.name,
//           status: "completed",
//           accountingStatus: "completed",
//           debtorLedgerId: clientLedger._id,
//         },
//         ledgerCreated,
//       },
//       statusCode: ledgerCreated ? 201 : 200,
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Create accounting journal from invoice
// export const createJournalFromInvoice = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;
//     const { invoiceId } = req.body;

//     if (!invoiceId) {
//       throw new AppError("Invoice ID is required", 400);
//     }

//     // Fetch invoice
//     const invoice = await Invoice.findOne({
//       _id: invoiceId,
//       companyId,
//     });

//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Check if journal already exists for this specific invoice
//     const existingJournal = await Journal.findOne({
//       companyId,
//       invoiceId: invoice._id,
//     });

//     if (existingJournal) {
//       throw new AppError("Journal already created for this invoice", 400);
//     }

//     // Calculate TDS amount and net payable
//     const tdsAmount = invoice.totalTDSAmount || invoice.tdsAmount || 0;
//     const netPayable = invoice.netPayable || invoice.amountDue - tdsAmount;

//     // Check if client ledger exists, if not, create it
//     let clientLedger = await Account.findOne({
//       companyId,
//       linkedClientName: invoice.billTo.name,
//       groupName: "Sundry Debtors",
//     });

//     let ledgerCreated = false;
//     if (!clientLedger) {
//       // Auto-create the ledger
//       const ledgerCode = await generateLedgerCode(companyId, invoice);

//       // Find Sundry Debtors group
//       const sundryDebtorsGroup = await Account.findOne({
//         companyId,
//         groupName: "Sundry Debtors",
//         isActive: true,
//       });

//       if (!sundryDebtorsGroup) {
//         throw new AppError("Sundry Debtors group not found. Please create it first.", 400);
//       }

//       // Create new ledger for client
//       clientLedger = new Account({
//         companyId,
//         name: `${invoice.billTo.name} (${invoice.invoiceNo})`,
//         code: ledgerCode,
//         type: "balanceSheet",
//         subType: "current",
//         groupId: sundryDebtorsGroup.groupId,
//         groupName: "Sundry Debtors",
//         openingBalance: 0,
//         openingType: "debit",
//         isActive: true,
//         linkedClientName: invoice.billTo.name,
//         linkedClientGSTIN: invoice.billTo.GSTIN,
//         description: `Auto-created from Invoice ${invoice.invoiceNo}`,
//         createdAt: new Date(),
//         updatedAt: new Date(),
//       });

//       await clientLedger.save();
//       ledgerCreated = true;
//     }

//     await Invoice.findByIdAndUpdate(invoice._id, {
//       accountingStatus: "completed",
//       status: "completed",
//       updatedAt: new Date(),
//     });

//     // Get required accounts
//     const salesAccount = await Account.findOne({
//       companyId,
//       groupName: "Income",
//       isActive: true,
//     }).sort({ code: 1 });

//     const tdsAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /TDS Payable/i },
//       isActive: true,
//     });

//     const cgstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /CGST Payable/i },
//       isActive: true,
//     });

//     const sgstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /SGST Payable/i },
//       isActive: true,
//     });

//     const igstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /IGST Payable/i },
//       isActive: true,
//     });

//     if (!salesAccount) {
//       throw new AppError("Sales account not found. Please configure accounts first.", 400);
//     }

//     // Generate journal number
//     const journalNumber = await generateJournalNumber(companyId);

//     // Create journal
//     const journal = new Journal({
//       companyId,
//       number: journalNumber,
//       date: invoice.invoiceDate,
//       referenceNumber: invoice.invoiceNo,
//       narration: `Invoice ${invoice.invoiceNo} - ${invoice.billTo.name}`,
//       voucherType: "SALES",
//       posted: true,
//       sourceType: "INVOICE",
//       sourceId: invoice._id,
//       partyType: "Client",
//       partyName: invoice.billTo.name,
//       externalDocNo: invoice.invoiceNo,
//       createdBy: req.user?._id || req.user?.id,
//       createdAt: new Date(),
//       updatedAt: new Date(),
//     });

//     await journal.save();

//     // Prepare journal lines
//     const journalLines = [];

//     // 1. Debit: Sundry Debtors (Net Payable)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: clientLedger._id,
//       debit: netPayable,
//       credit: 0,
//       narration: `Invoice ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//       createdAt: new Date(),
//     });

//     // 2. Credit: Sales Account (Taxable Value)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: salesAccount._id,
//       debit: 0,
//       credit: invoice.totalTaxableValue,
//       narration: `Sales for ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//       createdAt: new Date(),
//     });

//     // 3. Credit: TDS Payable (if TDS applicable)
//     if (tdsAmount > 0 && tdsAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: tdsAccount._id,
//         debit: 0,
//         credit: tdsAmount,
//         narration: `TDS deducted from ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     // 4. Credit: GST Accounts
//     if (invoice.totalCGSTAmount > 0 && cgstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: cgstAccount._id,
//         debit: 0,
//         credit: invoice.totalCGSTAmount,
//         narration: `CGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     if (invoice.totalSGSTAmount > 0 && sgstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: sgstAccount._id,
//         debit: 0,
//         credit: invoice.totalSGSTAmount,
//         narration: `SGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     if (invoice.totalIGSTAmount > 0 && igstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: igstAccount._id,
//         debit: 0,
//         credit: invoice.totalIGSTAmount,
//         narration: `IGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     // Save all journal lines
//     await JournalLine.insertMany(journalLines);
//     // Create audit log
//     await createAuditLog({
//       companyId,
//       module: "INVOICE_ACCOUNTING",
//       entityId: invoice._id,
//       actionType: "SALES_JOURNAL_CREATED",
//       logs: [
//         {
//           field: "salesJournal",
//           oldValue: null,
//           newValue: {
//             journalId: journal._id,
//             journalNumber: journal.number,
//             journalDate: journal.date,
//           },
//         },
//         {
//           field: "invoiceStatus",
//           oldValue: "pending",
//           newValue: "completed",
//         },
//       ],
//       userId: req.user._id,
//     });

//     return new ApiResponse({
//       message: "Journal created successfully",
//       data: {
//         journal: {
//           _id: journal._id,
//           number: journal.number,
//           date: journal.date,
//           referenceNumber: journal.referenceNumber,
//           narration: journal.narration,
//           voucherType: journal.voucherType,
//           createdAt: journal.createdAt,
//         },
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           netPayable: netPayable,
//           tdsAmount: tdsAmount,
//           status: "completed",
//           accountingStatus: "completed",
//         },
//         ledgerCreated: ledgerCreated,
//         accountsUsed: {
//           debtor: clientLedger.name,
//           sales: salesAccount.name,
//           tds: tdsAccount?.name,
//           cgst: cgstAccount?.name,
//           sgst: sgstAccount?.name,
//           igst: igstAccount?.name,
//         },
//       },
//       statusCode: 201,
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Create or update consolidated journal for client (multiple invoices in one journal)
// export const createOrUpdateConsolidatedJournal = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;
//     const { invoiceId } = req.body;

//     if (!invoiceId) {
//       throw new AppError("Invoice ID is required", 400);
//     }

//     // Fetch invoice
//     const invoice = await Invoice.findOne({
//       _id: invoiceId,
//       companyId,
//     });

//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Calculate TDS amount and net payable
//     const tdsAmount = invoice.totalTDSAmount || invoice.tdsAmount || 0;
//     const netPayable = invoice.netPayable || invoice.amountDue - tdsAmount;

//     // Check if client ledger exists, if not, create it
//     let clientLedger = await Account.findOne({
//       companyId,
//       linkedClientName: invoice.billTo.name,
//       groupName: "Sundry Debtors",
//     });

//     let ledgerCreated = false;
//     if (!clientLedger) {
//       // Auto-create the ledger
//       const ledgerCode = await generateLedgerCode(companyId, invoice);

//       // Find Sundry Debtors group
//       const sundryDebtorsGroup = await Account.findOne({
//         companyId,
//         groupName: "Sundry Debtors",
//         isActive: true,
//       });

//       if (!sundryDebtorsGroup) {
//         throw new AppError("Sundry Debtors group not found. Please create it first.", 400);
//       }

//       // Create new ledger for client
//       clientLedger = new Account({
//         companyId,
//         name: `${invoice.billTo.name} (${invoice.invoiceNo})`,
//         code: ledgerCode,
//         type: "balanceSheet",
//         subType: "current",
//         groupId: sundryDebtorsGroup.groupId,
//         groupName: "Sundry Debtors",
//         openingBalance: 0,
//         openingType: "debit",
//         isActive: true,
//         linkedClientName: invoice.billTo.name,
//         linkedClientGSTIN: invoice.billTo.GSTIN,
//         description: `Auto-created from Invoice ${invoice.invoiceNo}`,
//         createdAt: new Date(),
//         updatedAt: new Date(),
//       });

//       await clientLedger.save();
//       ledgerCreated = true;
//     }

//     // Get required accounts
//     const salesAccount = await Account.findOne({
//       companyId,
//       groupName: "Income",
//       isActive: true,
//     }).sort({ code: 1 });

//     const tdsAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /TDS Payable/i },
//       isActive: true,
//     });

//     const cgstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /CGST Payable/i },
//       isActive: true,
//     });

//     const sgstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /SGST Payable/i },
//       isActive: true,
//     });

//     const igstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /IGST Payable/i },
//       isActive: true,
//     });

//     if (!salesAccount) {
//       throw new AppError("Sales account not found. Please configure accounts first.", 400);
//     }

//     // Check if a consolidated journal exists for this client
//     let journal = await Journal.findOne({
//       companyId,
//       type: "sales",
//       narration: { $regex: new RegExp(invoice.billTo.name, "i") },
//       date: invoice.invoiceDate, // Same date as invoice
//     });

//     let journalCreated = false;
//     if (!journal) {
//       // Generate journal number
//       const journalNumber = await generateJournalNumber(companyId);

//       // Create new consolidated journal
//       journal = new Journal({
//         companyId,
//         number: journalNumber,
//         date: invoice.invoiceDate,
//         referenceNumber: `CONS-${invoice.invoiceNo}`,
//         narration: `Consolidated Sales - ${invoice.billTo.name}`,
//         type: "sales",
//         voucherType: "SALES",
//         status: "posted",
//         totalDebit: 0, // Will update after adding lines
//         totalCredit: 0, // Will update after adding lines
//         createdBy: req.user?._id,
//         isConsolidated: true,
//         createdAt: new Date(),
//         updatedAt: new Date(),
//       });
//       journalCreated = true;
//     } else {
//       // Update existing journal's timestamp
//       journal.updatedAt = new Date();
//       await journal.save();
//     }

//     // Prepare journal lines for this invoice
//     const journalLines = [];

//     // 1. Debit: Sundry Debtors (Net Payable)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: clientLedger._id,
//       debit: netPayable,
//       credit: 0,
//       narration: `Invoice ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//       createdAt: new Date(),
//     });

//     // 2. Credit: Sales Account (Taxable Value)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: salesAccount._id,
//       debit: 0,
//       credit: invoice.totalTaxableValue,
//       narration: `Sales for ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//       createdAt: new Date(),
//     });

//     // 3. Credit: TDS Payable (if TDS applicable)
//     if (tdsAmount > 0 && tdsAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: tdsAccount._id,
//         debit: 0,
//         credit: tdsAmount,
//         narration: `TDS deducted from ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     // 4. Credit: GST Accounts
//     if (invoice.totalCGSTAmount > 0 && cgstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: cgstAccount._id,
//         debit: 0,
//         credit: invoice.totalCGSTAmount,
//         narration: `CGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     if (invoice.totalSGSTAmount > 0 && sgstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: sgstAccount._id,
//         debit: 0,
//         credit: invoice.totalSGSTAmount,
//         narration: `SGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     if (invoice.totalIGSTAmount > 0 && igstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: igstAccount._id,
//         debit: 0,
//         credit: invoice.totalIGSTAmount,
//         narration: `IGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//         createdAt: new Date(),
//       });
//     }

//     // Save journal lines
//     await JournalLine.insertMany(journalLines);

//     // Update journal totals
//     const totalDebit = journalLines.reduce((sum, line) => sum + line.debit, 0);
//     const totalCredit = journalLines.reduce((sum, line) => sum + line.credit, 0);

//     // Add to existing totals if journal already existed
//     if (!journalCreated) {
//       journal.totalDebit += totalDebit;
//       journal.totalCredit += totalCredit;
//     } else {
//       journal.totalDebit = totalDebit;
//       journal.totalCredit = totalCredit;
//     }

//     // Update reference to include this invoice
//     if (!journalCreated) {
//       journal.referenceNumber = `${journal.referenceNumber}, ${invoice.invoiceNo}`;
//     }

//     await journal.save();

//     // Link invoice to journal
//     invoice.journalId = journal._id;
//     await invoice.save();
    
//     await createAuditLog({
//       companyId,
//       module: "INVOICE_ACCOUNTING",
//       entityId: invoice._id,
//       actionType: journalCreated ? "CONSOLIDATED_JOURNAL_CREATED" : "INVOICE_ADDED_TO_CONSOLIDATED_JOURNAL",
//       logs: [
//         {
//           field: "journal",
//           oldValue: null,
//           newValue: {
//             journalId: journal._id,
//             journalNumber: journal.number,
//             isConsolidated: true,
//           },
//         },
//       ],
//       userId: req.user._id,
//     });

//     return new ApiResponse({
//       message: journalCreated ? "Consolidated journal created successfully" : "Invoice added to existing consolidated journal",
//       data: {
//         journal: {
//           _id: journal._id,
//           number: journal.number,
//           date: journal.date,
//           referenceNumber: journal.referenceNumber,
//           narration: journal.narration,
//           voucherType: journal.voucherType,
//           totalDebit: journal.totalDebit,
//           totalCredit: journal.totalCredit,
//           isConsolidated: true,
//           createdAt: journal.createdAt,
//         },
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           netPayable: netPayable,
//           tdsAmount: tdsAmount,
//           journalId: journal._id,
//         },
//         ledgerCreated: ledgerCreated,
//         journalCreated: journalCreated,
//         accountsUsed: {
//           debtor: clientLedger.name,
//           sales: salesAccount.name,
//           tds: tdsAccount?.name,
//           cgst: cgstAccount?.name,
//           sgst: sgstAccount?.name,
//           igst: igstAccount?.name,
//         },
//       },
//       statusCode: 201,
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Complete accounting process for invoice (ledger + journal)
// export const completeInvoiceAccounting = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;
//     const { invoiceId } = req.body;
//     const userId = req.user?._id || req.user?.id;

//     if (!invoiceId) {
//       throw new AppError("Invoice ID is required", 400);
//     }

//     const invoice = await Invoice.findOne({
//       _id: invoiceId,
//       companyId,
//     });

//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     // Check if sales journal already posted
//     if (invoice.salesJournalId) {
//       throw new AppError("Sales journal already posted for this invoice. Cannot post again.", 400);
//     }

//     // Calculate amounts
//     let tdsAmount = invoice.totalTDSAmount || invoice.tdsAmount || 0;
//     tdsAmount = Math.max(0, Number(tdsAmount) || 0);
//     const netPayable = invoice.netPayable || invoice.amountDue - tdsAmount;

//     // Step 1: Get or create client ledger
//     let clientLedger = await Account.findOne({
//       companyId,
//       linkedClientName: invoice.billTo.name,
//       groupName: "Sundry Debtors",
//     });

//     let ledgerCreated = false;
//     if (!clientLedger) {
//       const ledgerCode = await generateLedgerCode(companyId, invoice);

//       const sundryDebtorsGroup = await Account.findOne({
//         companyId,
//         groupName: "Sundry Debtors",
//         isActive: true,
//       });

//       if (!sundryDebtorsGroup) {
//         throw new AppError("Sundry Debtors group not found.", 400);
//       }

//       clientLedger = new Account({
//         companyId,
//         name: invoice.billTo.name, // ✅ ONLY client name
//         code: ledgerCode,
//         type: "balanceSheet",
//         subType: "current",
//         groupId: sundryDebtorsGroup.groupId,
//         groupName: "Sundry Debtors",
//         openingBalance: 0,
//         openingType: "debit",
//         isActive: true,
//         linkedClientName: invoice.billTo.name, // ✅ stable identifier
//         linkedClientGSTIN: invoice.billTo.GSTIN,
//         description: `Client ledger for ${invoice.billTo.name}`,
//       });

//       await clientLedger.save();
//       ledgerCreated = true;
//     }


//     // Step 2: Create SALES journal
//     const salesAccount = await Account.findOne({
//       companyId,
//       groupName: "Income",
//       isActive: true,
//     }).sort({ code: 1 });

//     if (!salesAccount) {
//       throw new AppError("Sales account not found. Please configure accounts first.", 400);
//     }

//     const tdsAccount = await Account.findOne({
//       companyId,
//       $or: [{ name: { $regex: /TDS Payable/i } }, { name: { $regex: /Tax Deducted at Source/i } }, { name: { $regex: /^TDS$/i } }, { name: { $regex: /TDS/i } }],
//       isActive: true,
//     });

//     const cgstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /CGST Payable/i },
//       isActive: true,
//     });

//     const sgstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /SGST Payable/i },
//       isActive: true,
//     });

//     const igstAccount = await Account.findOne({
//       companyId,
//       name: { $regex: /IGST Payable/i },
//       isActive: true,
//     });

//     const journalNumber = await generateJournalNumber(companyId);

//     // Create SALES journal (this is the only journal for invoice creation)
//     const journal = new Journal({
//       companyId,
//       number: journalNumber,
//       date: invoice.invoiceDate,
//       referenceNumber: invoice.invoiceNo,
//       narration: `Sales Invoice ${invoice.invoiceNo} - ${invoice.billTo.name}`,
//       voucherType: "SALES",
//       posted: true,
//       sourceType: "INVOICE",
//       sourceId: invoice._id,
//       partyType: "Client",
//       partyName: invoice.billTo.name,
//       externalDocNo: invoice.invoiceNo,
//       createdBy: userId,
//     });

//     await journal.save();

//     // Create journal lines
//     const journalLines = [];

//     // Debit: Sundry Debtors (Net Payable)
//     journalLines.push({
//       journalId: journal._id,
//       accountId: clientLedger._id,
//       debit: netPayable,
//       credit: 0,
//       narration: `Invoice ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//     });

//     // Credit: Sales Account
//     const taxableValue = invoice.totalTaxableValue || invoice.amountDue - tdsAmount - (invoice.totalCGSTAmount || 0) - (invoice.totalSGSTAmount || 0) - (invoice.totalIGSTAmount || 0);

//     journalLines.push({
//       journalId: journal._id,
//       accountId: salesAccount._id,
//       debit: 0,
//       credit: taxableValue,
//       narration: `Sales for ${invoice.invoiceNo}`,
//       reference: invoice.invoiceNo,
//     });

//     // Credit: TDS Payable (if applicable)
//     if (tdsAmount > 0 && tdsAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: tdsAccount._id,
//         debit: 0,
//         credit: tdsAmount,
//         narration: `TDS deducted from ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//       });
//     }

//     // Credit: GST Accounts
//     if (invoice.totalCGSTAmount > 0 && cgstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: cgstAccount._id,
//         debit: 0,
//         credit: invoice.totalCGSTAmount,
//         narration: `CGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//       });
//     }

//     if (invoice.totalSGSTAmount > 0 && sgstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: sgstAccount._id,
//         debit: 0,
//         credit: invoice.totalSGSTAmount,
//         narration: `SGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//       });
//     }

//     if (invoice.totalIGSTAmount > 0 && igstAccount) {
//       journalLines.push({
//         journalId: journal._id,
//         accountId: igstAccount._id,
//         debit: 0,
//         credit: invoice.totalIGSTAmount,
//         narration: `IGST on ${invoice.invoiceNo}`,
//         reference: invoice.invoiceNo,
//       });
//     }

//     await JournalLine.insertMany(journalLines);

//     // Update invoice with journal reference
//     invoice.salesJournalId = journal._id;
//     invoice.salesJournalPostedAt = new Date();
//     invoice.salesJournalPostedBy = userId;
//     invoice.accountingStatus = "journal_posted";
//     invoice.debtorLedgerId = clientLedger._id;
//     if (tdsAmount > 0) {
//       invoice.tdsAmount = tdsAmount;
//       invoice.totalTDSAmount = tdsAmount;
//     }
//     await invoice.save();

//     await createAuditLog({
//       companyId,
//       module: "INVOICE_ACCOUNTING",
//       entityId: invoice._id,
//       actionType: "SALES_JOURNAL_POSTED",
//       logs: [
//         {
//           field: "salesJournal",
//           oldValue: null,
//           newValue: {
//             journalId: journal._id,
//             journalNumber: journal.number,
//             journalDate: journal.date,
//           },
//         },
//         {
//           field: "accountingStatus",
//           oldValue: "pending",
//           newValue: "journal_posted",
//         },
//       ],
//       userId,
//     });

//     return new ApiResponse({
//       message: "Sales journal posted successfully",
//       data: {
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           clientName: invoice.billTo.name,
//           amountDue: invoice.amountDue,
//           tdsAmount: tdsAmount,
//           netPayable: netPayable,
//           salesJournalId: journal._id,
//           salesJournalPostedAt: invoice.salesJournalPostedAt,
//           debtorLedgerId: clientLedger._id,
//         },
//         ledger: {
//           id: clientLedger._id,
//           name: clientLedger.name,
//           code: clientLedger.code,
//           autoCreated: ledgerCreated,
//         },
//         journal: {
//           id: journal._id,
//           number: journal.number,
//           referenceNumber: journal.referenceNumber,
//           date: journal.date,
//           voucherType: journal.voucherType,
//           totalEntries: journalLines.length,
//         },
//         accountingSummary: {
//           taxableValue: taxableValue,
//           totalTax: (invoice.totalCGSTAmount || 0) + (invoice.totalSGSTAmount || 0) + (invoice.totalIGSTAmount || 0),
//           tdsAmount,
//           netPayable,
//           totalAmount: invoice.amountDue,
//         },
//       },
//       statusCode: 201,
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Get invoice accounting status
// export const getInvoiceAccountingStatus = async (req, res, next) => {
//   try {
//     const { companyId, invoiceId } = req.params;

//     const invoice = await Invoice.findOne({
//       _id: invoiceId,
//       companyId,
//     });

//     if (!invoice) {
//       throw new AppError("Invoice not found", 404);
//     }

//     const clientLedger = await Account.findOne({
//       companyId,
//       linkedClientName: invoice.billTo.name,
//       groupName: "Sundry Debtors",
//     });

//     const salesJournal = invoice.salesJournalId ? await Journal.findById(invoice.salesJournalId) : null;

//     let salesJournalLines = [];
//     if (salesJournal) {
//       salesJournalLines = await JournalLine.find({
//         journalId: salesJournal._id,
//       }).populate("accountId", "name code");
//     }

//     // Get payment journals
//     const paymentJournals = [];
//     if (invoice.payments) {
//       for (const payment of invoice.payments) {
//         if (payment.journalId) {
//           const paymentJournal = await Journal.findById(payment.journalId);
//           if (paymentJournal) {
//             const paymentLines = await JournalLine.find({
//               journalId: paymentJournal._id,
//             }).populate("accountId", "name code");

//             paymentJournals.push({
//               payment: payment,
//               journal: paymentJournal,
//               lines: paymentLines,
//             });
//           }
//         }
//       }
//     }

//     const tdsAmount = invoice.totalTDSAmount || invoice.tdsAmount || 0;
//     const netPayable = invoice.netPayable || invoice.amountDue - tdsAmount;

//     return new ApiResponse({
//       message: "Invoice accounting status",
//       data: {
//         invoice: {
//           id: invoice._id,
//           invoiceNo: invoice.invoiceNo,
//           clientName: invoice.billTo.name,
//           accountingStatus: invoice.accountingStatus,
//           amountDue: invoice.amountDue,
//           netPayable,
//           tdsAmount,
//           salesJournalPosted: !!invoice.salesJournalId,
//           salesJournalPostedAt: invoice.salesJournalPostedAt,
//         },
//         ledger: clientLedger
//           ? {
//               id: clientLedger._id,
//               name: clientLedger.name,
//               code: clientLedger.code,
//             }
//           : null,
//         salesJournal: salesJournal
//           ? {
//               id: salesJournal._id,
//               number: salesJournal.number,
//               date: salesJournal.date,
//               referenceNumber: salesJournal.referenceNumber,
//               narration: salesJournal.narration,
//               lines: salesJournalLines.map((line) => ({
//                 account: line.accountId?.name,
//                 debit: line.debit,
//                 credit: line.credit,
//                 narration: line.narration,
//               })),
//             }
//           : null,
//         paymentJournals: paymentJournals.map((pj) => ({
//           payment: {
//             amount: pj.payment.receivedAmount,
//             date: pj.payment.paymentDate,
//             mode: pj.payment.paymentMode,
//             reference: pj.payment.referenceNumber,
//           },
//           journal: {
//             id: pj.journal._id,
//             number: pj.journal.number,
//             date: pj.journal.date,
//             referenceNumber: pj.journal.referenceNumber,
//           },
//           lines: pj.lines.map((line) => ({
//             account: line.accountId?.name,
//             debit: line.debit,
//             credit: line.credit,
//           })),
//         })),
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// // Get all invoices needing accounting processing
// export const getInvoicesForAccounting = async (req, res, next) => {
//   try {
//     const { companyId } = req.params;
//     const { status, page = 1, limit = 20 } = req.query;

//     // Get all invoices
//     const skip = (page - 1) * limit;

//     const invoices = await Invoice.find({ companyId })
//       .sort({ invoiceDate: -1 })
//       .skip(skip)
//       .limit(parseInt(limit))
//       .select("invoiceNo invoiceDate billTo amountDue tdsAmount totalTaxableValue totalCGSTAmount totalSGSTAmount totalIGSTAmount journalId");

//     // For each invoice, check accounting status
//     const invoicesWithStatus = await Promise.all(
//       invoices.map(async (invoice) => {
//         // Check if ledger exists
//         const ledgerExists = await Account.exists({
//           companyId,
//           linkedClientName: invoice.billTo.name,
//           groupName: "Sundry Debtors",
//         });

//         // Check if journal exists
//         const journalExists = invoice.journalId ? true : false;

//         // Determine status
//         let accountingStatus = "pending";
//         if (journalExists) {
//           accountingStatus = "completed";
//         } else if (ledgerExists) {
//           accountingStatus = "ledger_created";
//         }

//         // Calculate derived values
//         const tdsAmount = invoice.totalTDSAmount || invoice.tdsAmount || 0;
//         const netPayable = invoice.netPayable || invoice.amountDue - tdsAmount;

//         return {
//           invoiceNo: invoice.invoiceNo,
//           invoiceDate: invoice.invoiceDate,
//           clientName: invoice.billTo.name,
//           amountDue: invoice.amountDue,
//           netPayable,
//           totalTDSAmount: tdsAmount,
//           accountingStatus,
//           ledgerExists,
//           journalExists,
//           journalId: invoice.journalId,
//         };
//       }),
//     );

//     // Filter by status if provided
//     let filteredInvoices = invoicesWithStatus;
//     if (status) {
//       filteredInvoices = invoicesWithStatus.filter((inv) => inv.accountingStatus === status);
//     }

//     const total = await Invoice.countDocuments({ companyId });

//     return new ApiResponse({
//       message: "Invoices for accounting processing",
//       data: {
//         invoices: filteredInvoices,
//         pagination: {
//           page: parseInt(page),
//           limit: parseInt(limit),
//           total: filteredInvoices.length,
//           totalPages: Math.ceil(total / limit),
//         },
//       },
//     }).send(res);
//   } catch (error) {
//     next(error);
//   }
// };

// const calculateAccountBalance = async (accountId) => {
//   const journalLines = await JournalLine.aggregate([
//     { $match: { accountId: new mongoose.Types.ObjectId(accountId) } },
//     {
//       $group: {
//         _id: null,
//         totalDebit: { $sum: "$debit" },
//         totalCredit: { $sum: "$credit" },
//       },
//     },
//   ]);

//   if (journalLines.length === 0) return 0;

//   const { totalDebit, totalCredit } = journalLines[0];
//   return totalDebit - totalCredit;
// };
