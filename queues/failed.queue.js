worker.on(
 "failed",
 async(job,error)=>{

   await failedQueue.add(
      "failedJob",
      {
         job,
         error:error.message
      }
   );

 }
);
