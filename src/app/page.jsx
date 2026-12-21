import { redirect } from 'next/navigation'
import Chat from '../Chat.jsx'
import { getUser } from '../session.js'

export default async function Page() {
  const user = await getUser()
  if (!user) redirect('/login')
  return <Chat user={user} />
}
