import { createRouter, createWebHistory } from 'vue-router'
import AdminLayout from '../layouts/AdminLayout.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/admin/tenants'
    },
    {
      path: '/admin',
      component: AdminLayout,
      children: [
        {
          path: '',
          redirect: '/admin/tenants'
        },
        {
          path: 'tenants',
          name: 'TenantList',
          component: () => import('../views/TenantList.vue')
        },
        {
          path: 'tenants/:id',
          name: 'TenantDetail',
          component: () => import('../views/TenantDetail.vue')
        }
      ]
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('../views/Login.vue')
    }
  ]
})

export default router
