import { redirect } from 'next/navigation'
import Auth from '../../Auth.jsx'
import { getUser } from '../../session.js'

export default async function Page({ searchParams }) {
  if (await getUser()) redirect('/')
  return <Auth justRegistered={'registered' in (await searchParams)} />
}
