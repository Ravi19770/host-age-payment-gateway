require(
 "../setup/test-db"
);

const request =
require("supertest");

const app =
require("../../app");

describe(
"Payment",
()=>{

 it(
 "create order",
 async()=>{

  const response =
  await request(app)
  .post(
   "/api/payments/create-order"
  )
  .set(
   "Idempotency-Key",
   "abc123"
  )
  .send({

   customerName:
   "Abhi",

   email:
   "abhi@test.com",

   amount:100

  });

  expect(
   response.statusCode
  ).toBe(201);

 });

});