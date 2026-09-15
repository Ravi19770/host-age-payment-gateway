const AuditLog =
require("../models/AuditLog");

class AuditRepository {

  async create(data) {
    return await AuditLog.create(data);
  }

}

module.exports =
new AuditRepository();