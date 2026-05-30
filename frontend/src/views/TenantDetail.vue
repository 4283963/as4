<template>
  <div class="page-container">
    <div class="page-header">
      <div class="header-left">
        <el-button @click="goBack" :icon="ArrowLeft" circle />
        <h1 class="page-title">租户详情</h1>
      </div>
      <div class="header-actions">
        <el-button @click="refreshStatus">
          <el-icon><Refresh /></el-icon>
          刷新状态
        </el-button>
      </div>
    </div>

    <div v-if="loading" class="loading-container">
      <el-loading fullscreen text="加载中..." />
    </div>

    <div v-else-if="tenant" class="detail-content">
      <el-row :gutter="20">
        <el-col :span="8">
          <div class="card-wrapper tenant-info-card">
            <div class="info-header">
              <div class="tenant-avatar-large">{{ tenant.name.charAt(0) }}</div>
              <div class="info-basic">
                <h2>{{ tenant.name }}</h2>
                <p>{{ tenant.email }}</p>
                <div class="status-badges">
                  <span :class="['status-tag', `status-${tenant.status}`]">
                    {{ getStatusText(tenant.status) }}
                  </span>
                  <span :class="['status-tag', `migration-${tenant.migration_status}`]">
                    {{ getMigrationStatusText(tenant.migration_status) }}
                  </span>
                </div>
              </div>
            </div>

            <el-descriptions :column="1" border style="margin-top: 20px;">
              <el-descriptions-item label="租户 ID">
                <el-tag type="info" size="small">{{ tenant.id }}</el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="数据库">
                <span v-if="tenant.db_name" class="db-name">{{ tenant.db_name }}</span>
                <span v-else class="text-muted">未分配</span>
              </el-descriptions-item>
              <el-descriptions-item label="创建时间">
                {{ formatDate(tenant.created_at) }}
              </el-descriptions-item>
              <el-descriptions-item label="迁移完成时间">
                {{ tenant.migrated_at ? formatDate(tenant.migrated_at) : '-' }}
              </el-descriptions-item>
            </el-descriptions>

            <div style="margin-top: 20px;">
              <el-button
                v-if="tenant.migration_status !== 'in_progress'"
                type="primary"
                style="width: 100%;"
                @click="openMigrateDialog"
              >
                <el-icon><Upload /></el-icon>
                {{ tenant.migration_status === 'completed' ? '重新迁移' : '开始迁移' }}
              </el-button>
              <el-button
                v-else
                type="primary"
                style="width: 100%;"
                disabled
                loading
              >
                迁移进行中...
              </el-button>
            </div>
          </div>
        </el-col>

        <el-col :span="16">
          <div class="card-wrapper">
            <h3 class="section-title">迁移进度</h3>

            <div v-if="!migrationProgress" class="empty-state">
              <el-empty description="暂无迁移记录" />
            </div>

            <div v-else>
              <div class="progress-steps">
                <div
                  v-for="step in stepList"
                  :key="step.key"
                  class="step-item"
                >
                  <div :class="['step-icon', getStepClass(step.key)]">
                    <el-icon v-if="isStepCompleted(step.key)"><Check /></el-icon>
                    <el-icon v-else-if="isStepCurrent(step.key)"><Loading /></el-icon>
                    <span v-else>{{ step.index }}</span>
                  </div>
                  <div class="step-text">
                    <div :class="['step-name', getStepTextClass(step.key)]">
                      {{ step.name }}
                    </div>
                    <div class="step-desc">
                      {{ getStepDescription(step.key) }}
                    </div>
                  </div>
                </div>
              </div>

              <div v-if="migrationProgress.migrationResults" class="migration-stats">
                <div v-for="(result, table) in migrationProgress.migrationResults" :key="table" class="stat-card">
                  <div class="stat-value">{{ result.migratedCount }}</div>
                  <div class="stat-label">{{ getTableName(table) }}</div>
                </div>
              </div>

              <div v-if="migrationProgress.verificationResults" class="verification-section">
                <h4>数据验证</h4>
                <el-alert
                  :title="migrationProgress.verificationResults.allVerified ? '验证通过' : '验证失败'"
                  :type="migrationProgress.verificationResults.allVerified ? 'success' : 'error'"
                  show-icon
                  :closable="false"
                />
                <el-table
                  :data="verificationTableData"
                  style="margin-top: 16px;"
                  size="small"
                >
                  <el-table-column prop="table" label="数据表" />
                  <el-table-column prop="sourceCount" label="源数据量" />
                  <el-table-column prop="targetCount" label="目标数据量" />
                  <el-table-column label="验证结果">
                    <template #default="{ row }">
                      <el-tag :type="row.verified ? 'success' : 'danger'" size="small">
                        {{ row.verified ? '一致' : '不一致' }}
                      </el-tag>
                    </template>
                  </el-table-column>
                </el-table>
              </div>

              <div v-if="migrationProgress.error" class="error-section">
                <el-alert
                  title="迁移失败"
                  :description="migrationProgress.error"
                  type="error"
                  show-icon
                  :closable="false"
                />
              </div>
            </div>
          </div>
        </el-col>
      </el-row>
    </div>

    <el-dialog
      v-model="migrateDialogVisible"
      title="数据迁移确认"
      width="560px"
      @open="handleMigrateDialogOpen"
    >
      <el-alert
        title="重要提示"
        type="warning"
        show-icon
        :closable="false"
        style="margin-bottom: 20px;"
      >
        <p>即将迁移租户 <strong>{{ tenant?.name }}</strong> 的数据</p>
        <p>数据将从共享数据库迁移到独立专属数据库</p>
      </el-alert>

      <div v-if="precheckLoading" class="precheck-loading">
        <el-icon class="is-loading"><Loading /></el-icon>
        <span>正在检查目标数据库空间...</span>
      </div>

      <div v-else-if="precheckResult" class="precheck-result">
        <div class="precheck-stats">
          <div class="stat-item">
            <div class="stat-label">待迁移数据量</div>
            <div class="stat-value">{{ precheckResult.dataSize?.totalSizeHuman || '-' }}</div>
          </div>
          <div class="stat-item">
            <div class="stat-label">需占用记录总数</div>
            <div class="stat-value">{{ precheckResult.dataSize?.totalRecords || 0 }} 条</div>
          </div>
          <div class="stat-item">
            <div class="stat-label">建议预留空间</div>
            <div class="stat-value">{{ precheckResult.requiredSpaceHuman || '-' }}</div>
          </div>
        </div>

        <el-alert
          v-if="precheckResult && !precheckResult.hasEnoughSpace"
          title="空间不足警告"
          type="warning"
          show-icon
          :closable="false"
          style="margin-top: 16px;"
        >
          <div v-for="(warning, idx) in precheckResult.warnings" :key="idx">
            {{ warning }}
          </div>
        </el-alert>

        <el-alert
          v-else-if="precheckResult && precheckResult.hasEnoughSpace"
          title="空间检查通过"
          type="success"
          show-icon
          :closable="false"
          style="margin-top: 16px;"
        >
          目标数据库空间充足，可以开始迁移
        </el-alert>
      </div>

      <el-form label-width="120px" style="margin-top: 20px;">
        <el-form-item label="租户 ID">
          <el-tag type="info">{{ tenant?.id }}</el-tag>
        </el-form-item>
        <el-form-item label="目标数据库">
          <span>{{ tenant?.db_name || `tenant_${tenant?.id?.replace(/-/g, '_')}` }}</span>
        </el-form-item>
        <el-form-item label="迁移选项">
          <el-checkbox v-model="migrateOptions.deleteSourceData">
            迁移完成后删除源数据
          </el-checkbox>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="migrateDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="startMigration" :loading="migrating" :disabled="precheckLoading || (precheckResult && !precheckResult.hasEnoughSpace)">
          开始迁移
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, Refresh, Upload, Check, Loading } from '@element-plus/icons-vue'
import { tenantApi } from '../api'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const migrating = ref(false)
const precheckLoading = ref(false)
const tenant = ref(null)
const migrationProgress = ref(null)
const precheckResult = ref(null)
const migrateDialogVisible = ref(false)

const migrateOptions = reactive({
  deleteSourceData: false
})

let statusPolling = null

const statusMap = {
  active: '活跃',
  inactive: '未激活',
  suspended: '已暂停',
  migrating: '迁移中',
  migrated: '已迁移'
}

const migrationStatusMap = {
  pending: '待迁移',
  in_progress: '迁移中',
  completed: '已完成',
  failed: '失败'
}

const stepList = [
  { key: 'creating_database', name: '创建租户数据库', index: 1 },
  { key: 'creating_schema', name: '创建数据表结构', index: 2 },
  { key: 'migrating_data', name: '迁移业务数据', index: 3 },
  { key: 'verifying_data', name: '数据一致性验证', index: 4 },
  { key: 'finalizing', name: '完成迁移配置', index: 5 }
]

const tableNameMap = {
  users: '用户表',
  products: '产品表',
  orders: '订单表',
  invoices: '发票表'
}

const getStatusText = (status) => statusMap[status] || status
const getMigrationStatusText = (status) => migrationStatusMap[status] || status
const getTableName = (name) => tableNameMap[name] || name

const formatDate = (date) => {
  if (!date) return '-'
  return new Date(date).toLocaleString('zh-CN')
}

const verificationTableData = computed(() => {
  if (!migrationProgress.value?.verificationResults?.tables) return []
  return Object.entries(migrationProgress.value.verificationResults.tables).map(([key, value]) => ({
    table: getTableName(key),
    sourceCount: value.sourceCount,
    targetCount: value.targetCount,
    verified: value.verified
  }))
})

const isStepCompleted = (stepKey) => {
  return migrationProgress.value?.completed?.includes(stepKey)
}

const isStepCurrent = (stepKey) => {
  return migrationProgress.value?.currentStep === stepKey
}

const getStepClass = (stepKey) => {
  if (isStepCompleted(stepKey)) return 'step-completed'
  if (isStepCurrent(stepKey)) return 'step-current'
  return 'step-pending'
}

const getStepTextClass = (stepKey) => {
  if (isStepCompleted(stepKey)) return 'step-name-completed'
  if (isStepCurrent(stepKey)) return 'step-name-current'
  return 'step-name-pending'
}

const getStepDescription = (stepKey) => {
  const descriptions = {
    creating_database: '为租户创建独立的专属数据库',
    creating_schema: '在新数据库中创建所有业务数据表',
    migrating_data: '按顺序迁移用户、产品、订单、发票等数据',
    verifying_data: '验证迁移后数据的完整性和一致性',
    finalizing: '更新租户状态并完成配置'
  }
  return descriptions[stepKey] || ''
}

const fetchTenantDetail = async () => {
  loading.value = true
  try {
    const response = await tenantApi.getTenant(route.params.id)
    tenant.value = response.data.data
    migrationProgress.value = response.data.data.migration_progress || null
  } catch (error) {
    ElMessage.error('获取租户详情失败')
  } finally {
    loading.value = false
  }
}

const fetchMigrationStatus = async () => {
  try {
    const response = await tenantApi.getMigrationStatus(route.params.id)
    migrationProgress.value = response.data.data.migration_progress || null
    
    if (response.data.data.migration_status) {
      tenant.value.migration_status = response.data.data.migration_status
    }
  } catch (error) {
    console.error('获取迁移状态失败:', error)
  }
}

const startStatusPolling = () => {
  if (statusPolling) clearInterval(statusPolling)
  statusPolling = setInterval(() => {
    if (tenant.value?.migration_status === 'in_progress') {
      fetchMigrationStatus()
    }
  }, 2000)
}

const stopStatusPolling = () => {
  if (statusPolling) {
    clearInterval(statusPolling)
    statusPolling = null
  }
}

const refreshStatus = () => {
  fetchTenantDetail()
  ElMessage.success('已刷新')
}

const goBack = () => {
  router.push('/admin/tenants')
}

const openMigrateDialog = () => {
  precheckResult.value = null
  migrateOptions.deleteSourceData = false
  migrateDialogVisible.value = true
}

const handleMigrateDialogOpen = async () => {
  if (!tenant.value) return

  precheckLoading.value = true
  precheckResult.value = null

  try {
    const response = await tenantApi.precheckMigration(tenant.value.id)
    precheckResult.value = response.data.data

    if (!response.data.data.hasEnoughSpace) {
      ElMessage.warning('目标数据库空间不足，建议扩容后再迁移')
    }
  } catch (error) {
    ElMessage.error('预检查失败，请稍后重试')
    precheckResult.value = {
      hasEnoughSpace: false,
      warnings: ['预检查失败，请稍后重试']
    }
  } finally {
    precheckLoading.value = false
  }
}

const startMigration = async () => {
  if (!tenant.value) return

  migrating.value = true
  try {
    const response = await tenantApi.startMigration(
      tenant.value.id,
      migrateOptions.deleteSourceData
    )
    ElMessage.success('迁移任务已启动')
    migrateDialogVisible.value = false
    
    tenant.value.migration_status = 'in_progress'
    startStatusPolling()
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '启动迁移失败')
  } finally {
    migrating.value = false
  }
}

onMounted(() => {
  fetchTenantDetail().then(() => {
    if (tenant.value?.migration_status === 'in_progress') {
      startStatusPolling()
    }
  })
})

onUnmounted(() => {
  stopStatusPolling()
})
</script>

<style scoped>
.loading-container {
  min-height: 400px;
}

.detail-content {
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.tenant-info-card {
  min-height: 400px;
}

.info-header {
  display: flex;
  align-items: center;
  gap: 16px;
}

.tenant-avatar-large {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 28px;
}

.info-basic h2 {
  margin: 0 0 8px;
  font-size: 20px;
  color: #303133;
}

.info-basic p {
  margin: 0 0 12px;
  color: #909399;
}

.status-badges {
  display: flex;
  gap: 8px;
}

.db-name {
  font-family: monospace;
  color: #606266;
}

.text-muted {
  color: #c0c4cc;
}

.section-title {
  margin: 0 0 20px;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.empty-state {
  padding: 40px 0;
}

.verification-section h4 {
  margin: 24px 0 16px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.error-section {
  margin-top: 20px;
}

.precheck-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 30px 0;
  color: #909399;
  gap: 8px;
}

.precheck-result {
  animation: fadeIn 0.3s ease;
}

.precheck-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  background: #f5f7fa;
  border-radius: 8px;
  padding: 16px;
}

.precheck-stats .stat-item {
  text-align: center;
}

.precheck-stats .stat-label {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}

.precheck-stats .stat-value {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
