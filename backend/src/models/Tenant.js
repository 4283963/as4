const { DataTypes } = require('sequelize');
const { publicDb } = require('../config/database');

const Tenant = publicDb.define('Tenant', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'suspended', 'migrating', 'migrated'),
    defaultValue: 'active'
  },
  db_name: {
    type: DataTypes.STRING,
    unique: true
  },
  migration_status: {
    type: DataTypes.ENUM('pending', 'in_progress', 'completed', 'failed'),
    defaultValue: 'pending'
  },
  migration_progress: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  migrated_at: {
    type: DataTypes.DATE
  },
  settings: {
    type: DataTypes.JSONB,
    defaultValue: {}
  }
}, {
  tableName: 'tenants',
  timestamps: true,
  underscored: true
});

module.exports = Tenant;
