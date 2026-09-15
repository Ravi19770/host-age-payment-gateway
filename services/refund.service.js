const {
 v4:uuidv4
} = require("uuid");

const refundRepository =
require(
"../repositories/refund.repository"
);

const auditRepository =
require(
"../repositories/audit.repository"
);

class RefundService {

 async createRefund(data){

   const refund =
   await refundRepository
   .create({

      refundId:
      uuidv4(),

      paymentId:
      data.paymentId,

      amount:
      data.amount,

      reason:
      data.reason,

      status:"SUCCESS"
   });

   await auditRepository
   .create({

      action:
      "REFUND_CREATED",

      entity:
      "Refund",

      entityId:
      refund.refundId,

      payload:
      refund
   });

   return refund;
 }

}

module.exports =
new RefundService();