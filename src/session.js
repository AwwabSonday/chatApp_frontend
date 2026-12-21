import { cookies } from 'next/headers'

export async function getUser() {
  const res = await fetch(`${process.env.API_URL ?? 'http://localhost:4000'}/api/me`, {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
  })
  if (res.status === 401) return null
  if (!res.ok) throw new Error(`Session check failed with ${res.status}`)
  return res.json()
}
