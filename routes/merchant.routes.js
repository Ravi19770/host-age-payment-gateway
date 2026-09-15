const router = require("express").Router();

const auth = require(
  "../middlewares/auth.middleware"
);

const merchantController = require(
  "../controller/merchant.controller"
);

router.post(
  "/",
  auth,
  merchantController.createMerchant
);

router.get(
  "/",
  auth,
  merchantController.getMerchants
);

module.exports = router;