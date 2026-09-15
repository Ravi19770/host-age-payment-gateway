const swaggerUi = require("swagger-ui-express");
const YAML = require("yamljs");
const path = require("path");

// IMPORTANT: use absolute path to avoid Jest/Node path issues
const swaggerDocument = YAML.load(
  path.join(__dirname, "../docs/swagger.yaml")
);

const swaggerSetup = (app) => {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
};

module.exports = swaggerSetup;