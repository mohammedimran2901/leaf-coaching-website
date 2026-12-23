import type { ResourceUploads } from './library'

/**
 * Extract pre-uploaded file references and removal flags from a JSON request
 * body (used by the admin editor and the content API).
 */
export function uploadsFromBody(body: Record<string, unknown>): ResourceUploads {
  return {
    cover: body.coverUpload,
    file: body.fileUpload,
    preview: body.previewUpload,
    coverImageUrl:
      typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim()
        ? body.coverImageUrl.trim()
        : null,
    fileUrl:
      typeof body.fileUrl === 'string' && body.fileUrl.trim() ? body.fileUrl.trim() : null,
    previewFileUrl:
      typeof body.previewFileUrl === 'string' && body.previewFileUrl.trim()
        ? body.previewFileUrl.trim()
        : null,
    removeCover: body.removeCover === true,
    removeFile: body.removeFile === true,
    removePreview: body.removePreview === true,
  }
}
