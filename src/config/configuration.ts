import { registerAs } from '@nestjs/config';

export default registerAs('config', () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    name: process.env.DB_NAME || 'crm_erpnext',
  },

  erpnext: {
    baseUrl: process.env.ERPNEXT_BASE_URL || 'http://localhost:8080',
    apiKey: process.env.ERPNEXT_API_KEY || '',
    apiSecret: process.env.ERPNEXT_API_SECRET || '',
    company: process.env.ERPNEXT_COMPANY || 'CRM Demo Company',
    defaultItemCode: process.env.ERPNEXT_DEFAULT_ITEM_CODE || 'SERVICE-001',
    customerGroup: process.env.ERPNEXT_CUSTOMER_GROUP || 'Individual',
    territory: process.env.ERPNEXT_TERRITORY || 'All Territories',
  },

  outbox: {
    pollIntervalMs: parseInt(process.env.OUTBOX_POLL_INTERVAL_MS || '5000', 10),
    maxRetries: parseInt(process.env.OUTBOX_MAX_RETRIES || '3', 10),
  },

  reconciliation: {
    cron: process.env.RECONCILIATION_CRON || '0 */15 * * * *',
  },
}));
