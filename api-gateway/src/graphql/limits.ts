import { maxAliasesPlugin, maxAliasesRule } from '@escape.tech/graphql-armor-max-aliases'
import { maxDepthPlugin, maxDepthRule } from '@escape.tech/graphql-armor-max-depth'
import { maxDirectivesPlugin, maxDirectivesRule } from '@escape.tech/graphql-armor-max-directives'
import { maxTokensPlugin } from '@escape.tech/graphql-armor-max-tokens'
import { ValidationRule } from 'graphql'
import { Plugin } from 'graphql-yoga'

/**
 * Bounds on the size of an operation, so that one request cannot make the gateway and the microservices do unbounded
 * work. With the page size limit of connection fields (MAX_PAGE_SIZE in utils/query.utils.ts), they bound how many
 * records one request can ask for. They leave room for every sample operation in examples.graphql, which the tests
 * check against them.
 */
export const LIMITS = {
  /** Lexical tokens in the document, checked while it is parsed */
  tokens: 1000,
  /** Nesting of selections, e.g. user { posts { edges { node { comments ... } } } } */
  depth: 10,
  aliases: 15,
  directives: 50
}

// The messages name the limit that was exceeded
const options = { exposeLimits: true }

export const limitPlugins = (): Plugin[] => [
  maxTokensPlugin({ ...options, n: LIMITS.tokens }),
  maxDepthPlugin({ ...options, n: LIMITS.depth }),
  maxAliasesPlugin({ ...options, n: LIMITS.aliases }),
  maxDirectivesPlugin({ ...options, n: LIMITS.directives })
]

/** The same limits as validation rules, for checking documents outside a request */
export const limitRules = (): ValidationRule[] =>
  [maxDepthRule({ ...options, n: LIMITS.depth }), maxAliasesRule({ ...options, n: LIMITS.aliases }), maxDirectivesRule({ ...options, n: LIMITS.directives })] as ValidationRule[]
