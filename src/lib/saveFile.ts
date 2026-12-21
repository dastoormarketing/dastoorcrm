/**
 * Saves a file for the user. In a normal browser this is an ordinary download.
 * Inside the Claude preview frame (where pages cannot start downloads) it uses
 * the frame's own download prompt instead.
 */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const host = (window as any).claude
  if (host?.use) {
    try {
      const downloads = await host.use('downloads')
      if (downloads) { await downloads.save({ filename, data }); return true }
    } catch (e: any) { if (e?.code === 'declined') return false }
  }
  const url = URL.createObjectURL(data)
  const a = document.createElement('a'); a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return true
}

export async function dataUrlToBlob(u: string) { return (await fetch(u)).blob() }
