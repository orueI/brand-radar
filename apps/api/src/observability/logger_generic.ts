import pino, { type LoggerOptions, type TransportPipelineOptions, type TransportTargetOptions } from 'pino'

export function buildLogger(opts: { logLevel: string; environment: string; isBrowser: boolean; isDev: boolean }) {
  const targets: (TransportTargetOptions | TransportPipelineOptions)[] = []

  if (opts.isDev) {
    targets.push({
      target: 'pino-pretty',
      level: opts.logLevel,
      options: {
        colorize: true,
        levelFirst: true,
        translateTime: 'HH:MM:ss.l',
        ignore: 'pid,hostname',
      },
    })
  }

  // Add production transports here (e.g. pino-loki, pino-datadog, etc.)
  // if (opts.environment === 'prod') {
  //   targets.push({ ... })
  // }

  const baseOptions: LoggerOptions = {
    level: opts.logLevel,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie'],
      remove: true,
    },
  }

  const pinoOptions: LoggerOptions = targets.length > 0
    ? { ...baseOptions, transport: { targets } }
    : baseOptions

  return pino(pinoOptions)
}
