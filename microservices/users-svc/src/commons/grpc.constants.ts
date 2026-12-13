/** The gRPC methods of the services, as the proto files name them. */
export const RPC_METHODS = {
  FIND_MANY: 'findMany',
  FIND_MANY_BATCH: 'findManyBatch',
  FIND_UNIQUE: 'findUnique',
  FIND_FIRST: 'findFirst',
  COUNT: 'count',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE_MANY: 'deleteMany'
} as const
