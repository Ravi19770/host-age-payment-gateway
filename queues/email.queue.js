// queues/email.queue.js

module.exports = {
  add: async (jobName, data) => {
    console.log("Invoice Queue Job:", jobName);
    return true;
  }
};