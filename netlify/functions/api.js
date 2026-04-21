const serverless = require('serverless-http');
const app = require('../../server');

// Wrap the entire Express app as a Netlify Function
exports.handler = serverless(app, {
  basePath: '/api'
});
