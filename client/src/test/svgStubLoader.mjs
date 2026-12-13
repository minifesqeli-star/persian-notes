import { register } from 'node:module';

const loaderCode = `
const ASSET_RE = /[.](svg|css|png|jpg|jpeg|webp|woff2?)($|[?])/i;

export async function resolve(specifier, context, nextResolve) {
  if (ASSET_RE.test(specifier)) {
    const resolved = new URL(specifier, context.parentURL).href;
    return { url: resolved, format: 'module', shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (ASSET_RE.test(url)) {
    return {
      format: 'module',
      shortCircuit: true,
      source: 'export default "";',
    };
  }
  return nextLoad(url, context);
}
`;

register('data:text/javascript;base64,' + Buffer.from(loaderCode).toString('base64'));
