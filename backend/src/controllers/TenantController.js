const Joi = require('joi');
const Tenant = require('../models/Tenant');
const MigrationService = require('../services/MigrationService');
const logger = require('../config/logger');

const migrateSchema = Joi.object({
  tenant_id: Joi.string().uuid().required(),
  delete_source_data: Joi.boolean().default(false)
});

const statusSchema = Joi.object({
  tenant_id: Joi.string().uuid().required()
});

class TenantController {
  async getAllTenants(req, res) {
    try {
      const { page = 1, limit = 10, status } = req.query;
      const offset = (page - 1) * limit;

      const where = {};
      if (status) {
        where.status = status;
      }

      const { count, rows } = await Tenant.findAndCountAll({
        where,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['created_at', 'DESC']]
      });

      res.json({
        success: true,
        data: {
          tenants: rows,
          pagination: {
            total: count,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(count / limit)
          }
        }
      });
    } catch (error) {
      logger.error('Error fetching tenants:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch tenants',
        error: error.message
      });
    }
  }

  async getTenant(req, res) {
    try {
      const { id } = req.params;
      const tenant = await Tenant.findByPk(id);

      if (!tenant) {
        return res.status(404).json({
          success: false,
          message: 'Tenant not found'
        });
      }

      res.json({
        success: true,
        data: tenant
      });
    } catch (error) {
      logger.error('Error fetching tenant:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch tenant',
        error: error.message
      });
    }
  }

  async createTenant(req, res) {
    try {
      const tenant = await Tenant.create(req.body);

      res.status(201).json({
        success: true,
        data: tenant,
        message: 'Tenant created successfully'
      });
    } catch (error) {
      logger.error('Error creating tenant:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create tenant',
        error: error.message
      });
    }
  }

  async startMigration(req, res) {
    try {
      const { error, value } = migrateSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      const result = await MigrationService.startMigration(
        value.tenant_id,
        { deleteSourceData: value.delete_source_data }
      );

      res.json({
        success: true,
        data: result,
        message: 'Migration started successfully'
      });
    } catch (error) {
      logger.error('Error starting migration:', error);
      
      if (error.message === 'Tenant not found') {
        return res.status(404).json({
          success: false,
          message: error.message
        });
      }
      
      if (error.message === 'Migration is already in progress') {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to start migration',
        error: error.message
      });
    }
  }

  async getMigrationStatus(req, res) {
    try {
      const { error, value } = statusSchema.validate(req.query);
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      const status = await MigrationService.getTenantMigrationStatus(value.tenant_id);

      res.json({
        success: true,
        data: status
      });
    } catch (error) {
      logger.error('Error fetching migration status:', error);
      
      if (error.message === 'Tenant not found') {
        return res.status(404).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to fetch migration status',
        error: error.message
      });
    }
  }

  async getJobStatus(req, res) {
    try {
      const { job_id } = req.params;
      const status = MigrationService.getMigrationStatus(job_id);

      if (!status) {
        return res.status(404).json({
          success: false,
          message: 'Job not found or expired'
        });
      }

      res.json({
        success: true,
        data: status
      });
    } catch (error) {
      logger.error('Error fetching job status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch job status',
        error: error.message
      });
    }
  }

  async precheckMigration(req, res) {
    try {
      const { error, value } = statusSchema.validate(req.query);
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      const precheckResult = await MigrationService.precheckMigration(value.tenant_id);

      res.json({
        success: true,
        data: precheckResult
      });
    } catch (error) {
      logger.error('Error performing migration precheck:', error);

      if (error.message === 'Tenant not found') {
        return res.status(404).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: 'Failed to perform precheck',
        error: error.message
      });
    }
  }
}

module.exports = new TenantController();
