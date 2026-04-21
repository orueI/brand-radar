export const app = 'hono-svelte-app'

export enum LogPipeline {
  Http = 'http',
  Users = 'users',
  Database = 'database',
}

export enum LogAction {
  UserCreated = 'user.created',
  UserDeleted = 'user.deleted',
  UserUpdated = 'user.updated',
  UserNotFound = 'user.not_found',
  UserListFetched = 'user.list.fetched',

  DbConnectionError = 'db.connection.error',
  DbQueryError = 'db.query.error',
}
