const refundService =
require(
"../services/refund.service"
);

const asyncHandler =
require(
"../utils/asyncHandler"
);

exports.createRefund =
asyncHandler(
async(req,res)=>{

 const refund =
 await refundService
 .createRefund(
   req.body
 );

 res.status(201)
 .json({

   success:true,
   data:refund

 });

});