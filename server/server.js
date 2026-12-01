const http = require('http');
const app = require('./app');
const env = require('./config/env');
const connectDB = require('./config/db');
const { initSocket } = require('./config/socket');

const startServer = async () => {
  // 1. Create HTTP Server
  const server = http.createServer(app);

  // 2. Initialize Socket.IO
  initSocket(server);

  // 3. Connect to Database (MongoDB Atlas)
  await connectDB();

  // 4. Start Listening
  const serverInstance = server.listen(env.PORT, () => {
    console.log(`======================================================`);
    console.log(` QueueLess Server is running on port ${env.PORT}`);
    console.log(` Environment:  ${env.NODE_ENV}`);
    console.log(` API Endpoint: http://localhost:${env.PORT}/api/test`);
    console.log(` Health Check: http://localhost:${env.PORT}/api/health`);
    console.log(` Frontend URL: http://localhost:${env.PORT}`);
    console.log(`=======================================================`);
  });

  // Graceful Shutdown
  const gracefulShutdown = (signal) => {
    console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
    serverInstance.close(() => {
      console.log('[Server] HTTP and Socket server closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
};

startServer().catch((err) => {
  console.error('[Server Fatal Error]', err);
  process.exit(1);
});
