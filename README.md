# 多租户数据迁移与隔离工具

基于 Vue 3 + Node.js 开发的多租户管理系统，提供租户数据迁移和物理隔离功能。

## 功能特性

- 租户管理面板（/admin/tenants）
- 租户数据迁移 API（/api/v1/tenant/migrate）
- 从共享数据库（public_db）迁移到独立专属数据库
- 实时迁移进度监控
- 数据一致性验证
- 完整的日志记录

## 项目结构

```
as4/
├── backend/                 # 后端服务
│   ├── src/
│   │   ├── config/         # 配置文件（数据库、日志）
│   │   ├── controllers/    # 控制器
│   │   ├── middleware/     # 中间件
│   │   ├── models/         # 数据模型
│   │   ├── routes/         # 路由
│   │   ├── services/       # 业务服务
│   │   └── server.js       # 服务入口
│   └── package.json
├── frontend/               # 前端应用
│   ├── src/
│   │   ├── api/            # API 客户端
│   │   ├── layouts/        # 布局组件
│   │   ├── router/         # 路由配置
│   │   ├── views/          # 页面组件
│   │   ├── App.vue
│   │   └── main.js
│   └── package.json
└── README.md
```

## 快速开始

### 前置要求

- Node.js >= 16
- PostgreSQL >= 12
- npm 或 yarn

### 后端配置

1. 进入后端目录：
   ```bash
   cd backend
   ```

2. 安装依赖：
   ```bash
   npm install
   ```

3. 复制环境变量配置：
   ```bash
   cp .env.example .env
   ```

4. 编辑 `.env` 文件，配置数据库连接和 API Key：
   ```env
   PORT=3000
   NODE_ENV=development
   
   PUBLIC_DB_HOST=localhost
   PUBLIC_DB_PORT=5432
   PUBLIC_DB_NAME=public_db
   PUBLIC_DB_USER=postgres
   PUBLIC_DB_PASSWORD=postgres
   
   TENANT_DB_HOST=localhost
   TENANT_DB_PORT=5432
   TENANT_DB_USER=postgres
   TENANT_DB_PASSWORD=postgres
   
   ADMIN_API_KEY=your-secure-admin-api-key
   ```

5. 启动后端服务：
   ```bash
   npm run dev
   ```

### 前端配置

1. 进入前端目录：
   ```bash
   cd frontend
   ```

2. 安装依赖：
   ```bash
   npm install
   ```

3. 启动前端开发服务器：
   ```bash
   npm run dev
   ```

4. 访问 `http://localhost:5173`

## API 接口文档

### 认证

所有 API 请求需要在请求头中携带管理员 API Key：
```
x-admin-api-key: your-admin-api-key
```

### 租户管理

#### 获取租户列表
```
GET /api/v1/tenant?page=1&limit=10&status=active
```

#### 获取单个租户信息
```
GET /api/v1/tenant/:id
```

#### 创建租户
```
POST /api/v1/tenant
Content-Type: application/json

{
  "name": "企业名称",
  "email": "contact@company.com",
  "db_name": "tenant_custom_db"
}
```

### 数据迁移

#### 启动迁移
```
POST /api/v1/tenant/migrate
Content-Type: application/json

{
  "tenant_id": "tenant-uuid",
  "delete_source_data": false
}
```

#### 获取迁移状态（按租户）
```
GET /api/v1/tenant/migrate/status?tenant_id=tenant-uuid
```

#### 获取任务状态（按任务ID）
```
GET /api/v1/tenant/migrate/job/:job_id
```

## 迁移流程

1. **创建租户数据库** - 为目标租户创建独立的专属数据库
2. **创建数据表结构** - 在新数据库中创建所有业务表（users, products, orders, invoices）
3. **迁移业务数据** - 按顺序批量迁移租户的所有业务数据
4. **数据一致性验证** - 比对源数据和目标数据的数量，确保完整性
5. **完成迁移配置** - 更新租户状态，记录迁移完成时间

## 支持的数据表

- 用户表 (users)
- 产品表 (products)
- 订单表 (orders)
- 发票表 (invoices)

可根据业务需求在 `backend/src/models/BusinessModels.js` 中扩展。

## 安全说明

1. 妥善保管 `ADMIN_API_KEY`，定期更换
2. 生产环境启用 HTTPS
3. 限制数据库用户的权限
4. 迁移操作建议在低峰期执行
5. 重要数据迁移前建议先备份

## 技术栈

**后端：**
- Express.js
- Sequelize (ORM)
- PostgreSQL
- Winston (日志)
- Joi (验证)

**前端：**
- Vue 3 (Composition API)
- Vue Router
- Pinia
- Element Plus
- Axios

## 许可证

MIT
