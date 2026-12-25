/**
 * Runs for /service-city/* on each website and fills in the live prices from the database.
 * Everything else is served as plain static files. A price that is missing shows "Call"; if the database cannot
 * be reached, every price shows "Call" rather than one that may be out of date.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // The page changes when a price does, so never let the browser reuse the static file's version tag.
    const headers = new Headers(request.headers);
    headers.delete('If-None-Match');
    headers.delete('If-Modified-Since');
    const page = await env.ASSETS.fetch(new Request(request, { headers }));
    if (page.status !== 200 || !page.headers.get('Content-Type')?.includes('text/html')) return page;

    const city = url.pathname.split('/')[2];
    const prices = new Map();
    try {
      const { results } = await env.DB.prepare('SELECT field, value FROM prices WHERE site = ? AND city = ?').bind(env.SITE, city).all();
      for (const { field, value } of results) prices.set(field, value);
    } catch (error) {
      console.error('Prices unavailable, showing "Call"', error);
    }

    const response = new HTMLRewriter()
      .on('[data-price]', {
        element(element) {
          element.setInnerContent(prices.get(element.getAttribute('data-price')) || 'Call');
        },
      })
      .transform(page);
    const out = new Response(response.body, response);
    out.headers.delete('ETag');
    out.headers.delete('Last-Modified');
    out.headers.set('Cache-Control', 'no-cache');
    return out;
  },
};
