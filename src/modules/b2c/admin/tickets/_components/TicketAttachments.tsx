"use client"

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { FileText, Download, Loader2, ImageOff, X } from 'lucide-react'
import { TicketAttachmentInfo, downloadTicketAttachment } from '../../api/adminTicketApi'
import { logger } from '@/modules/foundation/logger/doors/logger'

interface TicketAttachmentsProps {
  ticketId: string
  attachments: TicketAttachmentInfo[]
  /** How many the ticket says it has; can exceed attachments.length if some files are gone */
  count: number
}

const formatSize = (bytes: number) => {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// The same types the server serves inline; anything else is offered as a download
const isImage = (a: TicketAttachmentInfo) => a.content_type === 'image/png' || a.content_type === 'image/jpeg'

const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const SCAN_MESSAGE = "Not available: this file hasn't passed the virus scan."

const AttachmentItem: React.FC<{ ticketId: string; attachment: TicketAttachmentInfo; onPreview: (url: string, a: TicketAttachmentInfo) => void }> = ({ ticketId, attachment, onPreview }) => {
  const [thumb, setThumb] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>(isImage(attachment) && attachment.scan_clean ? 'loading' : 'idle')
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const urlRef = useRef<string | null>(null)
  // Bumped on unmount (and when the file changes): a fetch that lands after that is dropped,
  // so it never creates an object URL that nothing would revoke
  const gen = useRef(0)

  const load = useCallback(async () => {
    const mine = gen.current
    setState('loading')
    try {
      const blob = await downloadTicketAttachment(ticketId, attachment.attachment_id)
      if (mine !== gen.current) return
      const url = URL.createObjectURL(blob)
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = url
      setThumb(url)
      setState('idle')
    } catch (err) {
      if (mine !== gen.current) return
      logger.error('Failed to load attachment preview:', err)
      setState('error')
    }
  }, [ticketId, attachment.attachment_id])

  // Keyed on what decides the thumbnail, not the object: a drawer reload hands in a
  // new but equal attachment, which must not fetch every thumbnail again
  const wantsThumb = isImage(attachment) && attachment.scan_clean
  useEffect(() => {
    if (wantsThumb) void load()
    return () => {
      gen.current = gen.current + 1
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
  }, [wantsThumb, load])

  const download = async () => {
    try {
      setDownloading(true)
      setDownloadError(false)
      saveBlob(await downloadTicketAttachment(ticketId, attachment.attachment_id), attachment.filename)
    } catch (err) {
      logger.error('Failed to download attachment:', err)
      setDownloadError(true)
    } finally {
      setDownloading(false)
    }
  }

  const meta = [attachment.content_type.replace('image/', '').replace('application/', '').toUpperCase(), formatSize(attachment.size)].filter(Boolean).join(' · ')

  return (
    <li className="border border-gray-200 rounded-lg p-2 flex gap-3 items-center">
      <div className="w-20 h-16 shrink-0 rounded bg-gray-50 flex items-center justify-center overflow-hidden">
        {!attachment.scan_clean ? (
          <ImageOff aria-hidden className="w-5 h-5 text-gray-400" />
        ) : isImage(attachment) ? (
          state === 'loading' ? (
            <Loader2 aria-label="Loading preview" className="w-4 h-4 animate-spin text-gray-400" />
          ) : state === 'error' || !thumb ? (
            <ImageOff aria-hidden className="w-5 h-5 text-gray-400" />
          ) : (
            <button type="button" onClick={() => onPreview(thumb, attachment)} aria-label={`View ${attachment.filename}`} className="w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumb} alt={attachment.filename} className="w-full h-full object-cover" />
            </button>
          )
        ) : (
          <FileText aria-hidden className="w-6 h-6 text-gray-400" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-gray-900 truncate" title={attachment.filename}>{attachment.filename}</p>
        <p className="text-xs text-gray-500">{meta}</p>
        {!attachment.scan_clean && <p className="text-xs text-amber-700">{SCAN_MESSAGE}</p>}
        {state === 'error' && (
          <p className="text-xs text-red-600">
            Preview failed.{' '}
            <button type="button" onClick={() => void load()} className="underline">Retry</button>
          </p>
        )}
        {downloadError && <p className="text-xs text-red-600">Download failed. Please try again.</p>}
      </div>

      {attachment.scan_clean && (
        <button
          type="button"
          onClick={() => void download()}
          disabled={downloading}
          aria-label={`Download ${attachment.filename}`}
          title="Download"
          className="p-2 rounded-md text-gray-600 hover:bg-gray-100 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        </button>
      )}
    </li>
  )
}

const TicketAttachments: React.FC<TicketAttachmentsProps> = ({ ticketId, attachments, count }) => {
  const [preview, setPreview] = useState<{ url: string; attachment: TicketAttachmentInfo } | null>(null)

  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation() // close the preview, not the whole drawer
        setPreview(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [preview])

  if (count === 0 && attachments.length === 0) return null

  const missing = Math.max(count - attachments.length, 0)

  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Attachments ({count})</h3>
      {attachments.length > 0 && (
        <ul className="space-y-2">
          {attachments.map((a) => (
            <AttachmentItem key={a.attachment_id} ticketId={ticketId} attachment={a} onPreview={(url, att) => setPreview({ url, attachment: att })} />
          ))}
        </ul>
      )}
      {missing > 0 && (
        <p className="mt-2 text-xs text-gray-500">
          {attachments.length === 0
            ? `${missing} attachment${missing === 1 ? '' : 's'} recorded, but the file details could not be loaded.`
            : `${missing} more attachment${missing === 1 ? ' is' : 's are'} no longer available.`}
        </p>
      )}

      {preview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Preview of ${preview.attachment.filename}`}>
          <div className="absolute inset-0 bg-black/70" onClick={() => setPreview(null)} />
          <div className="relative max-w-[92vw] max-h-[92vh] bg-white rounded-lg shadow-xl p-2">
            <button type="button" onClick={() => setPreview(null)} aria-label="Close preview" className="absolute -top-3 -right-3 p-1.5 rounded-full bg-white shadow text-gray-700 hover:bg-gray-100">
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview.url} alt={preview.attachment.filename} className="max-w-full max-h-[84vh] object-contain" />
            <p className="mt-1 text-xs text-gray-500 text-center truncate">{preview.attachment.filename}</p>
          </div>
        </div>
      )}
    </section>
  )
}

export default TicketAttachments
