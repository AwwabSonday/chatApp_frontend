// Resolves to { ok, status, data }. Never rejects: a dead network reads as status 0.
export async function api(path, body, method = body ? 'POST' : 'GET') {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    return { ok: res.ok, status: res.status, data: res.status === 204 ? null : await res.json() }
  } catch {
    return { ok: false, status: 0, data: { error: 'No owl could reach the castle. Check your connection and try again.' } }
  }
}
