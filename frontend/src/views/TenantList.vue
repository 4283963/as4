<template>
  <div class="page-container">
    <div class="page-header">
      <h1 class="page-title">租户管理</h1>
      <div class="header-actions">
        <el-button type="primary" @click="openCreateDialog">
          <el-icon><Plus /></el-icon>
          新建租户
        </el-button>
        <el-button @click="refreshData">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
      </div>
    </div>

    <div class="card-wrapper">
      <div class="filter-bar">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索租户名称或邮箱"
          clearable
          style="width: 300px; margin-right: 16px;"
          :prefix-icon="Search"
          @input="handleSearch"
        />
        <el-select
          v-model="filterStatus"
          placeholder="状态筛选"
          clearable
          style="width: 150px; margin-right: 16px;"
          @change="handleFilter"
        >
          <el-option label="活跃" value="active" />
          <el-option label="未激活" value="inactive" />
          <el-option label="迁移中" value="migrating" />
          <el-option label="已迁移" value="migrated" />
        </el-select>
        <el-select
          v-model="filterMigrationStatus"
          placeholder="迁移状态"
          clearable
          style="width: 150px;"
          @change="handleFilter"
        >
          <el-option label="待迁移" value="pending" />
          <el-option label="迁移中" value="in_progress" />
          <el-option label="已完成" value="completed" />
          <el-option label="失败" value="failed" />
        </el-select>
      </div>

      <el-table
        v-loading="loading"
        :data="tenantList"
        style="width: 100%; margin-top: 20px;"
        :row-key="row => row.id"
      >
        <el-table-column prop="name" label="租户名称" min-width="150">
          <template #default="{ row }">
            <div class="tenant-info">
              <div class="tenant-avatar">{{ row.name.charAt(0) }}</div>
              <div class="tenant-details">
                <div class="tenant-name">{{ row.name }}</div>
                <div class="tenant-email">{{ row.email }}</div>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="id" label="租户 ID" width="280">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ row.id }}</el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <span :class="['status-tag', `status-${row.status}`]">
              {{ getStatusText(row.status) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column prop="migration_status" label="迁移状态" width="120">
          <template #default="{ row }">
            <span :class="['status-tag', `migration-${row.migration_status}`]">
              {{ getMigrationStatusText(row.migration_status) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column prop="db_name" label="数据库" width="180">
          <template #default="{ row }">
            <span v-if="row.db_name" class="db-name">{{ row.db_name }}</span>
            <span v-else class="text-muted">-</span>
          </template>
        </el-table-column>

        <el-table-column prop="created_at" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>

        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button
                size="small"
                @click="viewDetail(row)"
              >
                详情
              </el-button>
              <el-button
                v-if="row.migration_status !== 'in_progress'"
                size="small"
                type="primary"
                @click="openMigrateDialog(row)"
              >
                迁移数据
              </el-button>
              <el-button
                v-else
                size="small"
                type="primary"
                disabled
                loading
              >
                迁移中
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.limit"
        :page-sizes="[10, 20, 50, 100]"
        :total="pagination.total"
        layout="total, sizes, prev, pager, next, jumper"
        style="margin-top: 20px; justify-content: flex-end;"
        @size-change="fetchTenants"
        @current-change="fetchTenants"
      />
    </div>

    <el-dialog
      v-model="createDialogVisible"
      title="新建租户"
      width="500px"
    >
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="租户名称">
          <el-input v-model="createForm.name" placeholder="请输入租户名称" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="createForm.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item label="数据库名">
          <el-input v-model="createForm.db_name" placeholder="可选，自动生成" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleCreate" :loading="createLoading">
          创建
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="migrateDialogVisible"
      title="数据迁移确认"
      width="560px"
      @open="handleMigrateDialogOpen"
    >
      <div v-if="selectedTenant" class="migrate-confirm">
        <el-alert
          title="重要提示"
          type="warning"
          show-icon
          :closable="false"
          style="margin-bottom: 20px;"
        >
          <p>即将迁移租户 <strong>{{ selectedTenant.name }}</strong> 的数据</p>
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
            <el-tag type="info">{{ selectedTenant.id }}</el-tag>
          </el-form-item>
          <el-form-item label="当前数据库">
            <span>共享数据库 (public_db)</span>
          </el-form-item>
          <el-form-item label="目标数据库">
            <span>{{ selectedTenant.db_name || `tenant_${selectedTenant.id.replace(/-/g, '_')` }}</span>
          </el-form-item>
          <el-form-item label="迁移选项">
            <el-checkbox v-model="migrateOptions.deleteSourceData">
              迁移完成后删除源数据
            </el-checkbox>
          </el-form-item>
        </el-form>
      </div>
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
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Refresh, Search, Loading } from '@element-plus/icons-vue'
import { tenantApi } from '../api'

const router = useRouter()

const loading = ref(false)
const createLoading = ref(false)
const migrating = ref(false)
const precheckLoading = ref(false)
const searchKeyword = ref('')
const filterStatus = ref('')
const filterMigrationStatus = ref('')
const createDialogVisible = ref(false)
const migrateDialogVisible = ref(false)

const tenantList = ref([])
const selectedTenant = ref(null)
const precheckResult = ref(null)
const createForm = reactive({
  name: '',
  email: '',
  db_name: ''
})

const migrateOptions = reactive({
  deleteSourceData: false
})

const pagination = reactive({
  page: 1,
  limit: 10,
  total: 0
})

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

const getStatusText = (status) => statusMap[status] || status
const getMigrationStatusText = (status) => migrationStatusMap[status] || status

const formatDate = (date) => {
  if (!date) return '-'
  return new Date(date).toLocaleString('zh-CN')
}

const fetchTenants = async () => {
  loading.value = true
  try {
    const params = {
      page: pagination.page,
      limit: pagination.limit
    }
    if (filterStatus.value) {
      params.status = filterStatus.value
    }
    const response = await tenantApi.getTenants(params)
    tenantList.value = response.data.data.tenants
    pagination.total = response.data.data.pagination.total
  } catch (error) {
    ElMessage.error('获取租户列表失败')
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  fetchTenants()
}

const handleFilter = () => {
  pagination.page = 1
  fetchTenants()
}

const refreshData = () => {
  fetchTenants()
  ElMessage.success('刷新成功')
}

const openCreateDialog = () => {
  createForm.name = ''
  createForm.email = ''
  createForm.db_name = ''
  createDialogVisible.value = true
}

const handleCreate = async () => {
  if (!createForm.name || !createForm.email) {
    ElMessage.warning('请填写完整信息')
    return
  }

  createLoading.value = true
  try {
    await tenantApi.createTenant(createForm)
    ElMessage.success('创建成功')
    createDialogVisible.value = false
    fetchTenants()
  } catch (error) {
    ElMessage.error('创建失败')
  } finally {
    createLoading.value = false
  }
}

const viewDetail = (row) => {
  router.push(`/admin/tenants/${row.id}`)
}

const openMigrateDialog = (row) => {
  selectedTenant.value = row
  precheckResult.value = null
  migrateOptions.deleteSourceData = false
  migrateDialogVisible.value = true
}

const handleMigrateDialogOpen = async () => {
  if (!selectedTenant.value) return

  precheckLoading.value = true
  precheckResult.value = null

  try {
    const response = await tenantApi.precheckMigration(selectedTenant.value.id)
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
  if (!selectedTenant.value) return

  migrating.value = true
  try {
    const response = await tenantApi.startMigration(
      selectedTenant.value.id,
      migrateOptions.deleteSourceData
    )
    ElMessage.success('迁移任务已启动')
    migrateDialogVisible.value = false
    
    router.push({
      path: `/admin/tenants/${selectedTenant.value.id}`,
      query: { job_id: response.data.data.jobId }
    })
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '启动迁移失败')
  } finally {
    migrating.value = false
  }
}

onMounted(() => {
  fetchTenants()
})
</script>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
}

.tenant-info {
  display: flex;
  align-items: center;
}

.tenant-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 16px;
  margin-right: 12px;
}

.tenant-details {
  display: flex;
  flex-direction: column;
}

.tenant-name {
  font-weight: 500;
  color: #303133;
}

.tenant-email {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
}

.db-name {
  font-family: monospace;
  font-size: 12px;
  color: #606266;
}

.text-muted {
  color: #c0c4cc;
}

.migrate-confirm p {
  margin: 4px 0;
}

.migrate-confirm strong {
  color: #e6a23c;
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

.stat-item {
  text-align: center;
}

.stat-item .stat-label {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}

.stat-item .stat-value {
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
