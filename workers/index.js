const path = require("path");

const loadWorker = (workerPath) => {
  try {
    require(workerPath);
    console.log(`Loaded: ${workerPath}`);
  } catch (err) {
  console.warn(`Skipped worker: ${workerPath}`);
  console.error(err.stack);
}
};

loadWorker(path.join(__dirname, "invoice.worker.js"));
loadWorker(path.join(__dirname, "refund.worker.js"));