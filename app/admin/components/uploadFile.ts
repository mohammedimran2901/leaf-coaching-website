import { upload } from '@vercel/blob/client'

export type UploadKind = 'image' | 'document'

export interface UploadedFileRef {
  storage: 'blob' | 'local'
  pathname: string
  url?: string | null
  filename: string
  contentType: string
  size: number
  access: 'public' | 'private'
}

/**
 * Upload a file from the admin editor.
 * On Vercel, files go straight to Vercel Blob with a short-lived client token
 * (so large PDFs are not limited by the serverless request-body size).
 * Locally, they are sent through /api/admin/uploads.
 */
export async function uploadAdminFile(
  file: File,
  kind: UploadKind,
  options: { storageMode: 'blob' | 'local' | 'unavailable'; uploadToken?: string },
): Promise<UploadedFileRef> {
  if (options.storageMode === 'blob') {
    const folder = kind === 'image' ? 'library/images' : 'library/files'
    const safeName =
      file.name
        .toLowerCase()
        .replace(/[^a-z0-9.]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(-70) || (kind === 'image' ? 'image' : 'document')
    const pathname = `${folder}/${crypto.randomUUID()}-${safeName}`
    let access: 'public' | 'private' = kind === 'image' ? 'public' : 'private'

    const doUpload = (uploadAccess: 'public' | 'private') =>
      upload(pathname, file, {
        access: uploadAccess,
        handleUploadUrl: '/api/admin/uploads/blob',
        clientPayload: JSON.stringify({ token: options.uploadToken || '' }),
        multipart: file.size > 3 * 1024 * 1024,
        contentType: file.type,
      })

    let result
    try {
      result = await doUpload(access)
    } catch (error) {
      if (access === 'private') {
        // Some Blob stores only accept public objects. Fall back to an
        // unguessable pathname; the download route still gates access.
        console.warn('[uploads] private store rejected the upload; retrying as public', error)
        access = 'public'
        result = await doUpload('public')
      } else {
        throw error
      }
    }

    return {
      storage: 'blob',
      pathname: result.pathname,
      url: kind === 'image' ? result.url : null,
      filename: file.name,
      contentType: file.type,
      size: file.size,
      access,
    }
  }

  const form = new FormData()
  form.set('kind', kind)
  form.set('file', file, file.name)
  const response = await fetch('/api/admin/uploads', {
    method: 'POST',
    body: form,
  })
  const data = (await response.json().catch(() => ({}))) as {
    error?: string
    file?: UploadedFileRef
  }
  if (!response.ok || !data.file) {
    throw new Error(data.error || 'The file could not be uploaded.')
  }
  return data.file
}
