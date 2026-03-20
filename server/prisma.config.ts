import { defineConfig } from '@prisma/config'

export default defineConfig({
  earlyAccess: true,
  // Add direct database URL and connection pooler URL 
  // via environment variables handled automatically by Prisma
})
