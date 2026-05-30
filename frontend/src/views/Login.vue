<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <el-icon size="48" color="#409eff"><Lock /></el-icon>
        <h1>多租户管理系统</h1>
        <p>请输入管理员 API Key 登录</p>
      </div>
      <el-form
        ref="formRef"
        :model="loginForm"
        class="login-form"
        @submit.prevent="handleLogin"
      >
        <el-form-item prop="apiKey">
          <el-input
            v-model="loginForm.apiKey"
            placeholder="请输入 Admin API Key"
            size="large"
            type="password"
            :prefix-icon="Key"
            show-password
          />
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            size="large"
            class="login-button"
            :loading="loading"
            @click="handleLogin"
          >
            登 录
          </el-button>
        </el-form-item>
      </el-form>
      <div class="login-tip">
        <el-alert
          title="提示"
          type="info"
          :closable="false"
          show-icon
        >
          <p>API Key 配置在后端 .env 文件的 ADMIN_API_KEY</p>
        </el-alert>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Key, Lock } from '@element-plus/icons-vue'

const router = useRouter()
const formRef = ref()
const loading = ref(false)
const loginForm = ref({
  apiKey: ''
})

const handleLogin = async () => {
  if (!loginForm.value.apiKey) {
    ElMessage.warning('请输入 API Key')
    return
  }

  loading.value = true
  
  try {
    localStorage.setItem('admin_api_key', loginForm.value.apiKey)
    ElMessage.success('登录成功')
    router.push('/admin/tenants')
  } catch (error) {
    ElMessage.error('登录失败')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.login-card {
  width: 400px;
  padding: 40px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.login-header {
  text-align: center;
  margin-bottom: 32px;
}

.login-header h1 {
  font-size: 24px;
  font-weight: 600;
  color: #303133;
  margin: 16px 0 8px;
}

.login-header p {
  color: #909399;
  font-size: 14px;
  margin: 0;
}

.login-form {
  margin-bottom: 24px;
}

.login-button {
  width: 100%;
}

.login-tip {
  margin-top: 20px;
}
</style>
