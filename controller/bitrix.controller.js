const bitrixService = require("../services/bitrix.service");

// Create Contact + Deal
exports.createLead = async (req, res) => {
  try {
    const result = await bitrixService.createLead(req.body);

    return res.status(201).json({
      success: true,
      message: "Bitrix Lead Created Successfully",
      data: result,
    });

  } catch (err) {
    console.error("Bitrix Error:", err.message);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// Update Deal After Payment
exports.updateDeal = async (req, res) => {
  try {

    const result = await bitrixService.updateDeal(req.body);

    return res.json({
      success: true,
      message: "Deal Updated Successfully",
      data: result,
    });

  } catch (err) {

    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });

  }
};