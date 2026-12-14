import React, { useEffect, useRef, useState } from 'react'
import api from '../api'
import { Band, Button, Heading, Helper, Label } from '../ui'

const ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const sizeText = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

// The résumé file the extension attaches to application forms, kept exactly as
// uploaded (the résumés below are parsed and redrawn in a template; this is not).
export default function ApplicationFile() {
  const [file, setFile] = useState(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const pick = useRef(null)

  useEffect(() => {
    let live = true
    api.get('/application-file')
      .then(({ data }) => { if (live) setFile(data.file) })
      .catch(() => { if (live) setErr('Couldn’t load the application file.') })
      .finally(() => { if (live) setReady(true) })
    return () => { live = false }
  }, [])

  const upload = async (f) => {
    if (!f || busy) return
    setBusy('upload'); setErr('')
    try {
      const fd = new FormData(); fd.append('file', f)
      const { data } = await api.post('/application-file', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      setFile(data.file)
    } catch (e) {
      setErr(e.response?.data?.detail || 'Upload failed. Check that the backend is running.')
    } finally { setBusy('') }
  }

  const remove = async () => {
    if (busy) return
    setBusy('remove'); setErr('')
    try { await api.delete('/application-file'); setFile(null) }
    catch (e) { setErr(e.response?.data?.detail || 'Couldn’t remove the file.') }
    finally { setBusy('') }
  }

  if (!ready) return null
  return (
    <>
      <Label style={{ padding: '4px 2px 0' }}>Sent with applications</Label>
      <Band interactive={false} style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {file ? (
            <>
              <Heading strong size={15} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={file.filename}>{file.filename}</Heading>
              <Helper>{sizeText(file.size)} · attached as is, with your own layout, when the extension fills a form’s Résumé or CV box</Helper>
            </>
          ) : (
            <>
              <Heading strong size={15}>No résumé file yet</Heading>
              <Helper>Upload the PDF or Word file employers should get. It’s kept exactly as it is, and the extension attaches it when it fills a form.</Helper>
            </>
          )}
          {err && <Helper style={{ color: 'var(--bad)' }}>{err}</Helper>}
        </div>
        <Button size="sm" variant={file ? 'secondary' : 'primary'} busy={busy === 'upload'} disabled={!!busy} onClick={() => pick.current?.click()}>
          {busy === 'upload' ? 'Uploading…' : file ? 'Replace…' : 'Upload file…'}
        </Button>
        {file && <Button size="sm" variant="secondary" disabled={!!busy} onClick={remove}>{busy === 'remove' ? 'Removing…' : 'Remove'}</Button>}
        {/* ui: keep — hidden <input type="file">, not a rendered field */}
        <input ref={pick} type="file" accept={ACCEPT} style={{ display: 'none' }}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f) }} />
      </Band>
    </>
  )
}
