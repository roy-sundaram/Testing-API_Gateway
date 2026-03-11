import axios from 'axios';

const API_GATEWAY_URL = process.env.API_GATEWAY_URL || "http://localhost:3000";

const masterDataClient = {

  // Get client by ID from Master Data Service
  async getClientById(clientId) {
    try {
      const response = await axios.get(
        `${API_GATEWAY_URL}/api/master/clients/${clientId}`
      );
      return response.data;
    } catch (error) {
      console.error(`Failed to fetch client ${clientId}:`, error.message);
      return null; // Don't crash invoice service if master is down
    }
  },

  // Get HSN by ID from Master Data Service
  async getHsnById(hsnId) {
    try {
      const response = await axios.get(
        `${API_GATEWAY_URL}/api/master/hsn/${hsnId}`
      );
      return response.data;
    } catch (error) {
      console.error(`Failed to fetch HSN ${hsnId}:`, error.message);
      return null;
    }
  },

  // Get vendor by ID from Master Data Service
  async getVendorById(vendorId) {
    try {
      const response = await axios.get(
        `${API_GATEWAY_URL}/api/master/vendors/${vendorId}`
      );
      return response.data;
    } catch (error) {
      console.error(`Failed to fetch vendor ${vendorId}:`, error.message);
      return null;
    }
  }

};

export default masterDataClient;