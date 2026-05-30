const { publicDb, getTenantDb } = require('../config/database');
const { defineBusinessModels } = require('../models/BusinessModels');
const Tenant = require('../models/Tenant');
const logger = require('../config/logger');

class MigrationService {
  constructor() {
    this.migrationJobs = new Map();
    this.tableConfigs = [
      { name: 'users', modelName: 'User', order: 1 },
      { name: 'products', modelName: 'Product', order: 2 },
      { name: 'orders', modelName: 'Order', order: 3 },
      { name: 'invoices', modelName: 'Invoice', order: 4 }
    ];
  }

  async startMigration(tenantId, options = {}) {
    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) {
      throw new Error('Tenant not found');
    }

    if (tenant.migration_status === 'in_progress') {
      throw new Error('Migration is already in progress');
    }

    const jobId = `migration_${tenantId}_${Date.now()}`;
    this.migrationJobs.set(jobId, {
      tenantId,
      status: 'starting',
      progress: {},
      startedAt: new Date(),
      error: null
    });

    this.executeMigration(jobId, tenant, options);

    return {
      jobId,
      tenantId,
      status: 'in_progress',
      message: 'Migration started successfully'
    };
  }

  async executeMigration(jobId, tenant, options) {
    const job = this.migrationJobs.get(jobId);
    const sourceModels = defineBusinessModels(publicDb);
    let tenantDb = null;
    let targetModels = null;

    try {
      job.status = 'in_progress';
      tenant.migration_status = 'in_progress';
      tenant.status = 'migrating';
      await tenant.save();

      const tenantDbName = tenant.db_name || `tenant_${tenant.id.replace(/-/g, '_')}`;
      job.progress = {
        currentStep: 'creating_database',
        steps: ['creating_database', 'creating_schema', 'migrating_data', 'verifying_data', 'finalizing'],
        completed: []
      };

      await this.createTenantDatabase(tenantDbName);
      job.progress.completed.push('creating_database');

      tenantDb = getTenantDb(tenantDbName);
      targetModels = defineBusinessModels(tenantDb);

      job.progress.currentStep = 'creating_schema';
      await this.createSchema(tenantDb);
      job.progress.completed.push('creating_schema');

      job.progress.currentStep = 'migrating_data';
      const migrationResults = await this.migrateWithFkDisabled(
        tenantDb,
        sourceModels,
        targetModels,
        tenant.id,
        job
      );
      job.progress.completed.push('migrating_data');

      job.progress.currentStep = 'verifying_data';
      const verificationResults = await this.verifyMigration(
        sourceModels,
        targetModels,
        tenant.id
      );
      job.progress.completed.push('verifying_data');

      job.progress.currentStep = 'finalizing';
      if (options.deleteSourceData === true) {
        await this.deleteWithFkDisabled(publicDb, sourceModels, tenant.id);
      }

      tenant.migration_status = 'completed';
      tenant.status = 'migrated';
      tenant.migrated_at = new Date();
      tenant.db_name = tenantDbName;
      tenant.migration_progress = {
        ...job.progress,
        migrationResults,
        verificationResults,
        completedAt: new Date()
      };
      await tenant.save();

      job.progress.completed.push('finalizing');
      job.status = 'completed';
      job.completedAt = new Date();

      logger.info(`Migration completed for tenant ${tenant.id}`, {
        jobId,
        tenantId: tenant.id,
        results: migrationResults
      });

    } catch (error) {
      job.status = 'failed';
      job.error = error.message;
      job.failedAt = new Date();

      tenant.migration_status = 'failed';
      tenant.migration_progress = {
        ...job.progress,
        error: error.message,
        failedAt: new Date()
      };
      await tenant.save();

      logger.error(`Migration failed for tenant ${tenant.id}`, {
        jobId,
        tenantId: tenant.id,
        error: error.message,
        stack: error.stack
      });
    } finally {
      if (tenantDb) {
        await tenantDb.close();
      }
    }
  }

  async disableForeignKeyChecks(db, transaction) {
    const dialect = db.getDialect();
    const options = transaction ? { raw: true, transaction } : { raw: true };

    if (dialect === 'postgres') {
      await db.query('SET session_replication_role = replica', options);
    } else if (dialect === 'mysql') {
      await db.query('SET FOREIGN_KEY_CHECKS = 0', options);
    }

    logger.info(`Foreign key checks disabled (${dialect})`);
  }

  async enableForeignKeyChecks(db, transaction) {
    const dialect = db.getDialect();
    const options = transaction ? { raw: true, transaction } : { raw: true };

    if (dialect === 'postgres') {
      await db.query('SET session_replication_role = origin', options);
    } else if (dialect === 'mysql') {
      await db.query('SET FOREIGN_KEY_CHECKS = 1', options);
    }

    logger.info(`Foreign key checks re-enabled (${dialect})`);
  }

  async migrateWithFkDisabled(db, sourceModels, targetModels, tenantId, job) {
    const transaction = await db.transaction();
    try {
      await this.disableForeignKeyChecks(db, transaction);
      const results = await this.migrateAllTables(
        sourceModels,
        targetModels,
        tenantId,
        job,
        transaction
      );
      await this.enableForeignKeyChecks(db, transaction);
      await transaction.commit();
      return results;
    } catch (error) {
      try {
        await this.enableForeignKeyChecks(db, transaction);
      } catch (_) {}
      await transaction.rollback();
      throw error;
    }
  }

  async deleteWithFkDisabled(db, models, tenantId) {
    const transaction = await db.transaction();
    try {
      await this.disableForeignKeyChecks(db, transaction);
      await this.deleteSourceData(models, tenantId, transaction);
      await this.enableForeignKeyChecks(db, transaction);
      await transaction.commit();
    } catch (error) {
      try {
        await this.enableForeignKeyChecks(db, transaction);
      } catch (_) {}
      await transaction.rollback();
      throw error;
    }
  }

  async createTenantDatabase(dbName) {
    const sanitizedDbName = dbName.replace(/[^a-zA-Z0-9_]/g, '');
    await publicDb.query(`CREATE DATABASE "${sanitizedDbName}"`, { raw: true });
    logger.info(`Database ${sanitizedDbName} created successfully`);
  }

  async createSchema(db) {
    await db.sync({ force: true });
    logger.info('Schema created successfully');
  }

  async migrateAllTables(sourceModels, targetModels, tenantId, job, transaction) {
    const results = {};

    for (const config of this.tableConfigs) {
      const sourceModel = sourceModels[config.modelName];
      const targetModel = targetModels[config.modelName];

      if (!sourceModel || !targetModel) {
        logger.warn(`Model ${config.modelName} not found, skipping`);
        continue;
      }

      const migratedCount = await this.migrateTable(
        sourceModel,
        targetModel,
        tenantId,
        config.name,
        transaction
      );

      results[config.name] = {
        table: config.name,
        migratedCount,
        completedAt: new Date()
      };

      job.progress[config.name] = migratedCount;
    }

    return results;
  }

  async migrateTable(sourceModel, targetModel, tenantId, tableName, transaction) {
    const batchSize = 100;
    let offset = 0;
    let totalMigrated = 0;

    while (true) {
      const records = await sourceModel.findAll({
        where: { tenant_id: tenantId },
        limit: batchSize,
        offset: offset,
        raw: true
      });

      if (records.length === 0) {
        break;
      }

      const bulkOptions = {
        updateOnDuplicate: ['id'],
        hooks: false
      };
      if (transaction) {
        bulkOptions.transaction = transaction;
      }

      await targetModel.bulkCreate(records, bulkOptions);

      totalMigrated += records.length;
      offset += batchSize;

      logger.debug(`Migrated ${totalMigrated} records from ${tableName}`);
    }

    logger.info(`Table ${tableName}: migrated ${totalMigrated} records`);
    return totalMigrated;
  }

  async verifyMigration(sourceModels, targetModels, tenantId) {
    const results = {};

    for (const config of this.tableConfigs) {
      const sourceModel = sourceModels[config.modelName];
      const targetModel = targetModels[config.modelName];

      if (!sourceModel || !targetModel) {
        continue;
      }

      const sourceCount = await sourceModel.count({ where: { tenant_id: tenantId } });
      const targetCount = await targetModel.count();

      const isMatch = sourceCount === targetCount;
      results[config.name] = {
        sourceCount,
        targetCount,
        verified: isMatch
      };

      if (!isMatch) {
        logger.warn(`Verification failed for ${config.name}: source=${sourceCount}, target=${targetCount}`);
      }
    }

    const allVerified = Object.values(results).every(r => r.verified);
    logger.info(`Migration verification ${allVerified ? 'passed' : 'failed'}`);

    return {
      allVerified,
      tables: results
    };
  }

  async deleteSourceData(models, tenantId, transaction) {
    const orderedConfigs = [...this.tableConfigs].reverse();

    for (const config of orderedConfigs) {
      const model = models[config.modelName];
      if (!model) continue;

      const destroyOptions = {
        where: { tenant_id: tenantId },
        force: true
      };
      if (transaction) {
        destroyOptions.transaction = transaction;
      }

      await model.destroy(destroyOptions);

      logger.info(`Deleted source data from ${config.name}`);
    }
  }

  getMigrationStatus(jobId) {
    const job = this.migrationJobs.get(jobId);
    if (!job) {
      return null;
    }

    return {
      jobId: job.jobId,
      tenantId: job.tenantId,
      status: job.status,
      progress: job.progress,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      failedAt: job.failedAt,
      error: job.error
    };
  }

  async getTenantMigrationStatus(tenantId) {
    const tenant = await Tenant.findByPk(tenantId, {
      attributes: ['id', 'name', 'migration_status', 'migration_progress', 'migrated_at']
    });

    if (!tenant) {
      throw new Error('Tenant not found');
    }

    return tenant.toJSON();
  }

  cleanupOldJobs(maxAgeMs = 3600000) {
    const now = Date.now();
    for (const [jobId, job] of this.migrationJobs.entries()) {
      if (job.completedAt || job.failedAt) {
        const endTime = (job.completedAt || job.failedAt).getTime();
        if (now - endTime > maxAgeMs) {
          this.migrationJobs.delete(jobId);
        }
      }
    }
  }

  async calculateTenantDataSize(tenantId) {
    const models = defineBusinessModels(publicDb);
    const results = {};
    let totalSizeBytes = 0;
    let totalRecords = 0;

    for (const config of this.tableConfigs) {
      const model = models[config.modelName];
      if (!model) continue;

      const tableName = model.getTableName();
      const count = await model.count({ where: { tenant_id: tenantId } });

      const avgRowSizeQuery = `
        SELECT AVG(pg_column_size(t)) AS avg_row_size
        FROM (SELECT * FROM ${tableName} WHERE tenant_id = $1 LIMIT 100) t
      `;

      let avgRowSize = 0;
      try {
        const [rowSizeResult] = await publicDb.query(avgRowSizeQuery, {
          bind: [tenantId],
          raw: true
        });
        avgRowSize = rowSizeResult?.avg_row_size || 0;
      } catch (e) {
        avgRowSize = 512;
      }

      const estimatedSize = count * avgRowSize;
      totalSizeBytes += estimatedSize;
      totalRecords += count;

      results[config.name] = {
        table: config.name,
        recordCount: count,
        avgRowSize: Math.round(avgRowSize),
        estimatedSizeBytes: Math.round(estimatedSize)
      };
    }

    return {
      tables: results,
      totalRecords,
      totalSizeBytes: Math.round(totalSizeBytes),
      totalSizeHuman: this.formatBytes(totalSizeBytes)
    };
  }

  async getTargetDbAvailableSpace(tenantDbName) {
    const sanitizedDbName = tenantDbName.replace(/[^a-zA-Z0-9_]/g, '');
    
    try {
      const sizeQuery = `
        SELECT
          pg_database.datname AS database_name,
          pg_size_pretty(pg_database_size(pg_database.datname)) AS db_size_pretty,
          pg_database_size(pg_database.datname) AS db_size_bytes,
          tablespace_name,
          pg_size_pretty(pg_tablespace_size(tablespace_name)) AS ts_size_pretty,
          pg_tablespace_size(tablespace_name) AS ts_size_bytes
        FROM pg_database
        JOIN pg_tablespace ON pg_database.dattablespace = pg_tablespace.oid
        WHERE pg_database.datname = $1
      `;

      const [result] = await publicDb.query(sizeQuery, {
        bind: [sanitizedDbName],
        raw: true
      });

      if (!result) {
        return {
          databaseExists: false,
          availableSpaceBytes: null,
          message: '目标数据库尚不存在，将在迁移时创建'
        };
      }

      const diskQuery = `
        SELECT
          pg_size_pretty(
            (SELECT sum(heap_blks_total * current_setting('block_size')::int) 
             FROM pg_statio_user_tables)::bigint
          ) AS total_used_space,
          (SELECT sum(heap_blks_total * current_setting('block_size')::int) 
           FROM pg_statio_user_tables)::bigint AS total_used_bytes
      `;

      let availableBytes = 10 * 1024 * 1024 * 1024;
      try {
        const tenantDb = getTenantDb(sanitizedDbName);
        const [diskResult] = await tenantDb.query(diskQuery, { raw: true });
        await tenantDb.close();
        
        const safeMarginBytes = 2 * 1024 * 1024 * 1024;
        availableBytes = Math.max(availableBytes - (diskResult?.total_used_bytes || 0), safeMarginBytes);
      } catch (e) {
        logger.warn('Could not query exact disk space, using default estimate', { error: e.message });
      }

      return {
        databaseExists: true,
        databaseSizeBytes: result.db_size_bytes,
        tablespaceSizeBytes: result.ts_size_bytes,
        availableSpaceBytes: availableBytes,
        availableSpaceHuman: this.formatBytes(availableBytes)
      };
    } catch (error) {
      logger.error('Error checking target database space:', error);
      return {
        databaseExists: false,
        availableSpaceBytes: null,
        error: error.message
      };
    }
  }

  async precheckMigration(tenantId) {
    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) {
      throw new Error('Tenant not found');
    }

    const tenantDbName = tenant.db_name || `tenant_${tenant.id.replace(/-/g, '_')}`;
    
    const [dataSize, targetSpace] = await Promise.all([
      this.calculateTenantDataSize(tenantId),
      this.getTargetDbAvailableSpace(tenantDbName)
    ]);

    const safetyBuffer = 2;
    const requiredSpaceBytes = dataSize.totalSizeBytes * safetyBuffer;
    const defaultAvailableSpace = 10 * 1024 * 1024 * 1024;
    const availableSpaceBytes = targetSpace.availableSpaceBytes || defaultAvailableSpace;

    const hasEnoughSpace = availableSpaceBytes >= requiredSpaceBytes;

    return {
      tenantId,
      tenantName: tenant.name,
      targetDatabase: tenantDbName,
      dataSize,
      targetSpace,
      requiredSpaceBytes,
      requiredSpaceHuman: this.formatBytes(requiredSpaceBytes),
      hasEnoughSpace,
      warnings: hasEnoughSpace ? [] : [
        `目标数据库可用空间（${this.formatBytes(availableSpaceBytes)}）不足，需要至少 ${this.formatBytes(requiredSpaceBytes)}`,
        `建议：清理目标库空间或扩容后再执行迁移`
      ]
    };
  }

  formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

module.exports = new MigrationService();
