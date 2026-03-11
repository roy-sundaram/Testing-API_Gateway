import express from "express";
import masterDataClient from "../services/masterData.client.js";

const router = express.Router();

router.get("/client/:id", async (req, res) => {
  try {
    const client = await masterDataClient.getClientById(req.params.id);

    res.json({
      success: true,
      message: "Client fetched via API Gateway",
      data: client
    });

  } catch (error) {
    console.error("Test route error:", error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

export default router;

router.get("/client/:id" , async (req,res) => {
    try{
        const client = await masterDataClient.getClientById(req.params.id);
        res.json({
            success:true,
            message: "client is fetched through the api gateway",
            data : client
        })
    }
    catch (error){
        console.error("Test route error");
        res.status(500).json({
            success:false,
            message: error.message
        });
    }
});