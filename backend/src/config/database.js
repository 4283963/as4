const { Sequelize } = require('sequelize');
require('dotenv').config();

const publicDbConfig = {
  host: process.env.PUBLIC_DB_HOST,
  port: process.env.PUBLIC_DB_PORT,
  dialect: 'postgres',
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
};

const publicDb = new Sequelize(
  process.env.PUBLIC_DB_NAME,
  process.env.PUBLIC_DB_USER,
  process.env.PUBLIC_DB_PASSWORD,
  publicDbConfig
);

function getTenantDb(tenantDbName) {
  return new Sequelize(
    tenantDbName,
    process.env.TENANT_DB_USER,
    process.env.TENANT_DB_PASSWORD,
    {
      host: process.env.TENANT_DB_HOST,
      port: process.env.TENANT_DB_PORT,
      dialect: 'postgres',
      logging: process.env.NODE_ENV === 'development' ? console.log : false,
      pool: {
        max: 5,
        min: 0,
        acquire: 30000,
        idle: 10000
      }
    }
  );
}

async function testConnection(db, dbName) {
  try {
    await db.authenticate();
    console.log(`Connection to ${dbName} has been established successfully.`);
    return true;
  } catch (error) {
    console.error(`Unable to connect to the ${dbName}:`, error);
    return false;
  }
}

module.exports = {
  publicDb,
  getTenantDb,
  testConnection
};
