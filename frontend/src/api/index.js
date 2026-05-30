import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

api.interceptors.request.use((config) => {
  const apiKey = localStorage.getItem('admin_api_key')
  if (apiKey) {
    config.headers['x-admin-api-key'] = apiKey
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('admin_api_key')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const tenantApi = {
  getTenants: (params = {}) => {
    return api.get('/tenant', { params })
  },

  getTenant: (id) => {
    return api.get(`/tenant/${id}`)
  },

  createTenant: (data) => {
    return api.post('/tenant', data)
  },

  precheckMigration: (tenantId) => {
    return api.get('/tenant/migrate/precheck', {
      params: { tenant_id: tenantId }
    })
  },

  startMigration: (tenantId, deleteSourceData = false) => {
    return api.post('/tenant/migrate', {
      tenant_id: tenantId,
      delete_source_data: deleteSourceData
    })
  },

  getMigrationStatus: (tenantId) => {
    return api.get('/tenant/migrate/status', {
      params: { tenant_id: tenantId }
    })
  },

  getJobStatus: (jobId) => {
    return api.get(`/tenant/migrate/job/${jobId}`)
  }
}

export default api
