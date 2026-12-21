'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api } from './api.js'

function Field({ label, hint, error, name, children, ...input }) {
  const note = error ?? hint
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="field-line">
        <input id={name} name={name} aria-invalid={!!error} aria-describedby={note && `${name}-note`} {...input} />
        {children}
      </div>
      {note && <p id={`${name}-note`} className={error ? 'field-error' : 'field-hint'}>{note}</p>}
    </div>
  )
}

export default function Auth({ register = false, justRegistered = false }) {
  const router = useRouter()
  const [problem, setProblem] = useState({})
  const [busy, setBusy] = useState(false)
  const [lit, setLit] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    const { ok, data } = await api(register ? '/register' : '/login', Object.fromEntries(new FormData(form)))
    if (ok) return router.replace(register ? '/login?registered' : '/')
    setBusy(false)
    setProblem(data)
    form.elements[Object.keys(data.fields ?? {})[0] ?? 'password'].focus()
  }

  return (
    <main className="scene">
      {/* method keeps the password out of the URL if the form is sent before React loads */}
      <form className="letter" method="post" onSubmit={submit} noValidate>
        {register ? (
          <>
            <h1>You have been accepted</h1>
            <p>Tell us where the owls should find you. Your place is kept as soon as you sign.</p>
          </>
        ) : (
          <>
            <h1>The portrait wants a password</h1>
            {justRegistered ? (
              <p role="status">Your name is in the register. Log in with the password you just chose.</p>
            ) : (
              <p>Say who you are and the Fat Lady will let you through.</p>
            )}
          </>
        )}

        {register && <Field label="Name" name="name" autoComplete="name" error={problem.fields?.name} />}
        <Field label="Owl address (your email)" name="email" type="email" autoComplete="email" error={problem.fields?.email} />
        <Field
          label="Password"
          name="password"
          type={lit ? 'text' : 'password'}
          autoComplete={register ? 'new-password' : 'current-password'}
          hint={register ? 'At least 8 characters. Don’t leave it on a list like Neville did.' : undefined}
          error={problem.fields?.password}
        >
          <button type="button" className="lumos" onClick={() => setLit(!lit)} aria-label={lit ? 'Nox, hide password' : 'Lumos, show password'}>
            {lit ? 'Nox' : 'Lumos'}
          </button>
        </Field>

        <p className="form-error" role="alert">{problem.error}</p>
        <button className="wax-button" disabled={busy}>
          {register ? (busy ? 'Signing' : 'Sign the register') : busy ? 'Opening' : 'Enter the castle'}
        </button>
        <p className="switch">
          {register ? <>Already have a place? <Link href="/login">Log in</Link></> : <>First year here? <Link href="/register">Create an account</Link></>}
        </p>
      </form>
    </main>
  )
}
