export function mp3(req, res, bytes) {
  const headers = { 'Accept-Ranges': 'bytes', 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private' }
  const range = req.headers.range
  if (!range) {
    res.writeHead(200, { ...headers, 'Content-Length': bytes.length })
    return res.end(bytes)
  }
  const m = range.match(/^bytes=(\d+)-(\d*)$/)
  const start = m ? Number(m[1]) : -1
  const end = m?.[2] ? Math.min(bytes.length - 1, Number(m[2])) : bytes.length - 1
  if (start < 0 || start > end) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + bytes.length })
    return res.end()
  }
  res.writeHead(206, {
    ...headers,
    'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.length,
    'Content-Length': end - start + 1,
  })
  res.end(bytes.subarray(start, end + 1))
}
