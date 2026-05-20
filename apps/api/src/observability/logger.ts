import type { Logger } from 'pino'
import { LogPipeline } from './log_types'
import { buildLogger } from './logger_generic'

export type LoggerMeta = {
  pipeline: LogPipeline
}

const logger = buildLogger({
  logLevel: process.env.LOG_LEVEL ?? 'info',
  environment: process.env.NODE_ENV ?? 'development',
  isDev: process.env.NODE_ENV !== 'production',
  isBrowser: false,
})

export function getSubLogger(data: Record<string, any>): Logger {
  return logger.child({
    ...data,
  })
}

export const httpLogger = getSubLogger({
  pipeline: LogPipeline.Http,
})

export const companiesLogger = getSubLogger({
  pipeline: LogPipeline.Companies,
})

export const keywordsLogger = getSubLogger({
  pipeline: LogPipeline.Keywords,
})

export const locationsLogger = getSubLogger({
  pipeline: LogPipeline.Locations,
})

export const dbLogger = getSubLogger({
  pipeline: LogPipeline.Database,
})

export { logger }
