const {
 body
} = require(
 "express-validator"
);

exports.createPaymentRules = [

body("customerName")
.notEmpty()
.withMessage(
 "Customer Name Required"
),

body("email")
.isEmail()
.withMessage(
 "Valid Email Required"
),

body("amount")
.isNumeric()
.withMessage(
 "Amount Required"
),

body("paymentMethod")
.notEmpty()
.withMessage(
 "Payment Method Required"
)

];