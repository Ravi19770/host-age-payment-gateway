const { Worker } =
require("bullmq");

const connection =
require("../config/redis");

const refundService =
require(
 "../services/refund.service"
);

new Worker(

 "refundQueue",

 async(job)=>{

   await refundService
   .processRefund(
      job.data
   );

 },

 {
   connection
 }

);