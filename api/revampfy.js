import app from '../server/index.js'

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  // A rewrite may forward either the original API path or the function path.
  if (url.pathname === '/api/revampfy') {
    const route = url.searchParams.get('__revampfy_path')
    if (!route || !/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(route)) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'application/json')
      return res.end(JSON.stringify({ error: 'Endpoint not found.' }))
    }
    url.pathname = '/api/' + route
  }
  url.searchParams.delete('__revampfy_path')
  req.url = url.pathname + url.search
  return app(req, res)
}
