import { useRef, useState } from 'react'
import { Download, FileText, Search, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Card, Confirm, Empty, Field, Input, Modal, PageHeader, Select, Tabs } from '../../components/ui'
import { useMe, useProjects, useStore, useUserName } from '../../store/useStore'
import { MAX_UPLOAD, openDoc, removeUploadedFile, storeUploadedFile } from '../../lib/docs'
import { LIVE } from '../../lib/supabase'
import { fmtDate, uid } from '../../lib/format'
import type { Doc } from '../../data/types'

const CATS = ['Master plan', 'Payment plan', 'Price list', 'Brochure', 'Terms', 'NOC & approvals', 'Generated plan', 'Other']

export default function Documents() {
  const me = useMe()!
  const projects = useProjects()
  const { docs, addDoc, deleteDoc, toast } = useStore()
  const name = useUserName()
  const [proj, setProj] = useState(''); const [q, setQ] = useState(''); const [cat, setCat] = useState('')
  const [up, setUp] = useState(false); const [file, setFile] = useState<File | null>(null); const [meta, setMeta] = useState({ name: '', projectId: projects[0]?.id || '', category: 'Price list' })
  const [del, setDel] = useState<Doc | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const canUpload = ['owner', 'manager', 'admin'].includes(me.role)
  const list = docs.filter(d => (!proj || d.projectId === proj) && (!cat || d.category === cat) && (!q || d.name.toLowerCase().includes(q.toLowerCase())))
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!file) return toast('Choose a file', 'warn')
    if (file.size > MAX_UPLOAD) return toast(`Files up to ${MAX_UPLOAD / 1e6} MB only. Choose a smaller file.`, 'warn')
    const id = uid('d')
    setBusy(true)
    const ok = await storeUploadedFile(id, file)
    setBusy(false)
    if (!ok) return LIVE ? undefined : toast('This browser is out of space for files', 'err')
    const ext = file.name.match(/\.[a-z0-9]+$/i)?.[0] || ''
    const docName = (meta.name || file.name).match(/\.[a-z0-9]+$/i) ? meta.name || file.name : `${meta.name}${ext}`
    addDoc({ id, name: docName, projectId: meta.projectId, category: meta.category, size: file.size > 1e6 ? `${(file.size / 1e6).toFixed(1)} MB` : `${Math.round(file.size / 1e3)} KB`, by: me.id, stored: true })
    useStore.getState().log({ userId: me.id, type: 'status', text: `Uploaded ${docName}`, target: 'Documents' })
    setUp(false); setFile(null); toast('Document uploaded')
  }
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="Documents" sub="Master plans, payment plans, price lists and every plan made in the dashboard" actions={canUpload && <Button icon={<Upload size={15} />} onClick={() => { setMeta({ name: '', projectId: projects[0]?.id || '', category: 'Price list' }); setFile(null); setUp(true) }}>Upload</Button>} />
      <Tabs value={proj} onChange={setProj} tabs={[{ id: '', label: 'All projects', count: docs.length }, ...projects.map(p => ({ id: p.id, label: p.name, count: docs.filter(d => d.projectId === p.id).length }))]} />
      <Card className="mt-5" pad={false}>
        <div className="flex flex-wrap gap-2 border-b border-line p-4"><div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search documents" className="w-full bg-transparent text-sm outline-none" /></div><Select value={cat} onChange={e => setCat(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All types</option>{CATS.map(c => <option key={c}>{c}</option>)}</Select></div>
        {list.length ? <div className="divide-y divide-line">{list.map(d => (
          <div key={d.id} className="flex items-center gap-3 px-4 py-3.5 hover:bg-[#FAF9F6] sm:gap-4 sm:px-5">
            <span className="flex h-11 w-9 flex-none items-center justify-center rounded bg-[#F7E9E6] text-[10px] font-bold text-[#B23B2E]">{/\.(png|jpe?g)$/i.test(d.name) ? 'IMG' : 'PDF'}</span>
            <div className="min-w-0 flex-1"><p className="break-words font-semibold sm:truncate">{d.name}</p><p className="text-xs text-[#888]"><span className="sm:hidden">{d.category} · </span>{projects.find(p => p.id === d.projectId)?.name} · {d.size} · {name(d.by)} · {fmtDate(d.at)}</p></div>
            <Badge tone={d.category === 'Generated plan' ? 'gold' : 'gray'} className="hidden sm:inline-flex">{d.category}</Badge>
            <Button size="sm" variant="outline" icon={<Download size={13} />} onClick={() => openDoc(d)}>Open</Button>
            {me.role === 'owner' && <button onClick={() => setDel(d)} className="rounded-lg p-2 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete"><Trash2 size={15} /></button>}
          </div>))}</div> : <Empty icon={<FileText size={22} />} title="No documents" sub="Upload price lists, brochures and plans so the whole team uses the latest version." />}
      </Card>
      <Modal open={up} onClose={() => setUp(false)} title="Upload a document" width={460} footer={<><Button variant="outline" onClick={() => setUp(false)}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? "Uploading…" : "Upload"}</Button></>}>
        <div className="space-y-3">
          <button onClick={() => input.current?.click()} className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d8d3c6] px-4 py-8 text-sm text-[#6d746e] hover:border-gold-400 hover:bg-gold-50"><Upload size={22} className="mb-2 text-gold-600" />{file ? <b className="text-brand-700">{file.name}</b> : 'Choose a PDF or image'}<span className="mt-1 text-xs text-[#999]">Up to {MAX_UPLOAD / 1e6} MB</span></button>
          <input ref={input} type="file" accept=".pdf,image/*" className="hidden" onChange={e => { const f = e.target.files?.[0] || null; setFile(f); if (f) setMeta(m => ({ ...m, name: f.name })) }} />
          <Field label="Name"><Input value={meta.name} onChange={e => setMeta({ ...meta, name: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Project"><Select value={meta.projectId} onChange={e => setMeta({ ...meta, projectId: e.target.value })}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field><Field label="Type"><Select value={meta.category} onChange={e => setMeta({ ...meta, category: e.target.value })}>{CATS.filter(c => c !== 'Generated plan').map(c => <option key={c}>{c}</option>)}</Select></Field></div>
        </div>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete document?" confirmLabel="Delete" body={<>Delete <b>{del?.name}</b> for everyone?</>} onConfirm={() => { deleteDoc(del!.id); if (del?.stored) removeUploadedFile(del.id); toast('Document deleted') }} />
    </div>
  )
}
