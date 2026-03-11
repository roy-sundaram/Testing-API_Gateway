import { Counter } from "../models/counter.model.js";

export const generateInvoiceNumber = async (companyId) => {
  try {
    // Find and update counter atomically
    const counter = await Counter.findOneAndUpdate(
      { 
        companyId: companyId,
        type: 'invoice' 
      },
      { 
        $inc: { sequenceValue: 1 },
        $setOnInsert: { prefix: 'INV' }
      },
      { 
        new: true, 
        upsert: true 
      }
    );

    // Format: INV-YYYY-00001
    const year = new Date().getFullYear();
    const sequence = String(counter.sequenceValue).padStart(5, '0');
    
    return `INV-${year}-${sequence}`;
  } catch (error) {
    console.error('Error generating invoice number:', error);
    throw error;
  }
};