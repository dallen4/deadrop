// Preloaded with NODE_OPTIONS to answer the Netlify API in-process. The CLI
// has no base URL override on purpose: one would let a .env redirect secrets.
const fs = require('fs');

globalThis.fetch = async (url, { method, body, headers }) => {
  const { pathname, search } = new URL(url);

  fs.appendFileSync(
    process.env.FAKE_LOG,
    JSON.stringify({
      method,
      url: pathname + search,
      auth: headers.Authorization,
      ...(body && { body: JSON.parse(body) }),
    }) + '\n',
  );

  if (pathname.includes('/sites/'))
    return Response.json({ id: 'site-1', account_id: 'acc' });
  if (method === 'GET')
    return new Response('{}', {
      status: pathname.endsWith('/EXISTING') ? 200 : 404,
    });

  return new Response('{}', { status: 201 });
};
