module.exports = {

 orders:{

   create:
   jest.fn()
   .mockResolvedValue({

      id:
      "order_test"

   })

 }

};