export { PostgresFtsAdapter } from "./fts-adapter"
export {
  buildSearchSql,
  buildTsQuery,
  buildUpsertSql,
  type FtsHit,
  normaliseScores,
} from "./fts-helpers"
export { readSnippetsForHits, type SearchHit, searchVault } from "./search"
