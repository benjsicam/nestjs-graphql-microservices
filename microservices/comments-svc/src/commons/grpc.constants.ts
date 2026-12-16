/** The gRPC methods of the services, as the proto files name them. */
export const RPC_METHODS = {
  FIND_MANY: 'findMany',
  FIND_MANY_BATCH: 'findManyBatch',
  FIND_UNIQUE: 'findUnique',
  FIND_FIRST: 'findFirst',
  COUNT: 'count',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE_MANY: 'deleteMany',
  SET_POST_VISIBILITY: 'setPostVisibility'
} as const

/** The metadata key that carries the id of the user making a change (see the gateway's grpc/client-options.ts). */
export const USER_METADATA_KEY = 'user'
