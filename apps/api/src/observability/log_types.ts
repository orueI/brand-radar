export const app = 'hono-svelte-app'

export enum LogPipeline {
  Http = 'http',
  Companies = 'companies',
  Keywords = 'keywords',
  Locations = 'locations',
  Database = 'database',
  SerpScan = 'serp-scan',
  Classifier = 'classifier',
  Scheduler = 'scheduler',
}

export enum LogAction {
  CompanyCreated = 'company.created',
  CompanyDeleted = 'company.deleted',
  CompanyUpdated = 'company.updated',
  CompanyNotFound = 'company.not_found',
  CompanyListFetched = 'company.list.fetched',

  KeywordCreated = 'keyword.created',
  KeywordDeleted = 'keyword.deleted',
  KeywordUpdated = 'keyword.updated',
  KeywordNotFound = 'keyword.not_found',
  KeywordListFetched = 'keyword.list.fetched',

  LocationCreated = 'location.created',
  LocationDeleted = 'location.deleted',
  LocationUpdated = 'location.updated',
  LocationNotFound = 'location.not_found',
  LocationListFetched = 'location.list.fetched',

  DbConnectionError = 'db.connection.error',
  DbQueryError = 'db.query.error',
}
