const router = require("express").Router();

const refundController = require(
  "../controller/refund.controller"
);

router.post(
  "/",
  refundController.createRefund
);

module.exports = router;