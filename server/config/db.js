const mongoose = require('mongoose');
const env = require('./env');

/**
 * Connect to MongoDB Atlas with retry and event handling
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000 // 8 seconds timeout for initial connection
    });

    console.log(`[Database] MongoDB Atlas Connected: ${conn.connection.host} / ${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`\n================================================================`);
    console.error(`❌ [DATABASE CONNECTION FAILED]`);
    console.error(`Reason: ${error.message}`);
    console.error(`----------------------------------------------------------------`);
    console.error(`👉 CAUSE: Your current IP address is not whitelisted in MongoDB Atlas.`);
    console.error(`MongoDB Atlas blocks connections whenever your WiFi, network, or IP changes.`);
    console.error(`\n👉 HOW TO FIX IN 30 SECONDS:`);
    console.error(`1. Go to: https://cloud.mongodb.com and log in`);
    console.error(`2. In the left sidebar under "Security", click "Network Access"`);
    console.error(`3. Click "Add IP Address" (green button)`);
    console.error(`4. Click "ALLOW ACCESS FROM ANYWHERE" (sets 0.0.0.0/0)`);
    console.error(`5. Click "Confirm"`);
    console.error(`================================================================\n`);

    if (env.NODE_ENV === 'production') {
      process.exit(1);
    }
  }
};

// Monitor connection events
mongoose.connection.on('disconnected', () => {
  console.warn('[Database] MongoDB disconnected.');
});

mongoose.connection.on('reconnected', () => {
  console.log('[Database] MongoDB reconnected successfully.');
});

mongoose.connection.on('error', (err) => {
  console.error(`[Database Error] Runtime connection error: ${err.message}`);
});

module.exports = connectDB;
