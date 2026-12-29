import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

let client = globalForPrisma.prisma

// Defer construction until the runtime has loaded its database configuration.
export const db = new Proxy({} as PrismaClient, {
  get(_target, key) {
    if (!client) {
      client = new PrismaClient()
      if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = client
    }
    const value: unknown = Reflect.get(client, key)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
