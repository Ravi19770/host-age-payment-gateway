const router =
require("express").Router();

const client =
require("prom-client");

client.collectDefaultMetrics();

router.get(
"/",
async(req,res)=>{

 res.set(
 "Content-Type",
 client.register.contentType
 );

 res.end(
 await client.register.metrics()
 );

});

module.exports = router;