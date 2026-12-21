import { redirect } from 'next/navigation'
import Auth from '../../Auth.jsx'
import { getUser } from '../../session.js'

export default async function Page() {
  if (await getUser()) redirect('/')
  return <Auth register />
}
