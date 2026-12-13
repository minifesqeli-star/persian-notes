/**
 * Client entry for the SHARED tree-diagram model.
 *
 * The implementation lives in `server/src/services/treeDiagram/model.ts` and
 * is dependency-free on purpose: the browser builder, the static/PDF renderer,
 * server-side AI validation, persistence tests and pagination all execute the
 * exact same code. Do not fork this into a second client model.
 */
export * from '../../../server/src/services/treeDiagram/model';
