const merchantService =
require(
"../services/merchant.service"
);

const asyncHandler =
require(
"../utils/asyncHandler"
);

exports.createMerchant =
asyncHandler(
async(req,res)=>{

 const merchant =
 await merchantService
 .createMerchant(req.body);

 res.status(201)
 .json({
   success:true,
   data:merchant
 });

});

exports.getMerchants =
asyncHandler(
async(req,res)=>{

 const merchants =
 await merchantService
 .getMerchants();

 res.json({
   success:true,
   data:merchants
 });

});