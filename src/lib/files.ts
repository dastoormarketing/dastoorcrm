/** Files in Supabase Storage (live mode): uploaded documents, receipt photos, and plans shared with clients. */
import { BUCKET, supabase } from './supabase'
import { saveFile } from './saveFile'

export async function uploadFile(path: string, data: Blob, contentType?: string) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, data, { contentType: contentType || data.type || undefined, upsert: true })
  if (error) throw new Error(error.message)
  return path
}

export async function signedUrl(path: string, seconds = 3600) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds)
  if (error || !data) throw new Error(error?.message || 'File not found')
  return data.signedUrl
}

export async function downloadStored(path: string, name: string) {
  const { data, error } = await supabase.storage.from(BUCKET).download(path)
  if (error || !data) throw new Error(error?.message || 'File not found')
  await saveFile(name, data)
}

export async function removeStored(path: string) { await supabase.storage.from(BUCKET).remove([path]) }

export const dataUrlBlob = async (u: string) => (await fetch(u)).blob()
export const safeName = (s: string) => s.replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(0, 80)
