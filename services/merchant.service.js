const merchantRepository =
require(
"../repositories/merchant.repository"
);

class MerchantService {

 async createMerchant(data){

   return merchantRepository
   .create(data);

 }

 async getMerchants(){

   return merchantRepository
   .getAll();

 }

}

module.exports =
new MerchantService();