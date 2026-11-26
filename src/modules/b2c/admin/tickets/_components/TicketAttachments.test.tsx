import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ downloadTicketAttachment: vi.fn() }))

vi.mock('@/modules/foundation/logger/logger', () => ({ logger: { error: vi.fn(), info: vi.fn() }, default: { error: vi.fn(), info: vi.fn() } }))
vi.mock('../../api/adminTicketApi', () => api)

import TicketAttachments from './TicketAttachments'

const shot = { attachment_id: 'a1', filename: 'error.png', content_type: 'image/png', size: 2048, scan_clean: true }
const pdf = { attachment_id: 'a2', filename: 'invoice.pdf', content_type: 'application/pdf', size: 3 * 1024 * 1024, scan_clean: true }
const unscanned = { attachment_id: 'a3', filename: 'new.png', content_type: 'image/png', size: 10, scan_clean: false }

let created: string[] = []
let revoked: string[] = []

beforeEach(() => {
  vi.clearAllMocks()
  created = []
  revoked = []
  let n = 0
  URL.createObjectURL = vi.fn(() => { const u = `blob:mock-${++n}`; created.push(u); return u })
  URL.revokeObjectURL = vi.fn((u: string) => { revoked.push(u) })
  api.downloadTicketAttachment.mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
})
afterEach(() => { vi.restoreAllMocks() })

describe('TicketAttachments', () => {
  it('renders nothing for a ticket without attachments', () => {
    const { container } = render(<TicketAttachments ticketId="CB-00001" attachments={[]} count={0} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the screenshot as a thumbnail fetched with the ticket and attachment ids', async () => {
    render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    expect(screen.getByText('Attachments (1)')).toBeInTheDocument()
    const img = await screen.findByAltText('error.png')
    expect(img).toHaveAttribute('src', 'blob:mock-1')
    expect(api.downloadTicketAttachment).toHaveBeenCalledWith('CB-00001', 'a1')
    expect(screen.getByText('PNG · 2.0 KB')).toBeInTheDocument()
  })

  it('opens the full-size image on click and closes it with Escape or the button', async () => {
    render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    // Wait for the thumbnail by its alt text, not by polling with a ByRole query: a ByRole query
    // with a name reads the style of each candidate, which jsdom resolves through all its
    // ancestors, and jsdom 23.2 matches its whole default stylesheet for each element not yet in
    // its style cache (about 50-150 ms apiece on the CI host); changes to the rendered DOM empty
    // that cache. This test took over 5 s on the loaded runner.
    await screen.findByAltText('error.png')
    fireEvent.click(screen.getByRole('button', { name: 'View error.png' }))
    const dialog = screen.getByRole('dialog', { name: 'Preview of error.png' })
    expect(dialog).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'View error.png' })) // still there, nothing to wait for
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  }, 150_000) // its role queries still need about 35 jsdom style computations: 2-5 s alone on the CI host

  it('does not preview a PDF; it offers a download and saves it under its own name', async () => {
    api.downloadTicketAttachment.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<TicketAttachments ticketId="CB-00001" attachments={[pdf]} count={1} />)
    expect(api.downloadTicketAttachment).not.toHaveBeenCalled() // nothing fetched until asked
    expect(screen.getByText('PDF · 3.0 MB')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Download invoice.pdf' }))
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    expect(api.downloadTicketAttachment).toHaveBeenCalledWith('CB-00001', 'a2')
  })

  it('never fetches a file that has not passed the virus scan, and says why', () => {
    render(<TicketAttachments ticketId="CB-00001" attachments={[unscanned]} count={1} />)
    expect(screen.getByText(/hasn't passed the virus scan/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download/ })).not.toBeInTheDocument()
    expect(api.downloadTicketAttachment).not.toHaveBeenCalled()
  })

  it('shows a retryable error when the preview cannot be loaded', async () => {
    api.downloadTicketAttachment.mockRejectedValueOnce(new Error('403'))
    render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    expect(await screen.findByText(/Preview failed/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByAltText('error.png')).toBeInTheDocument()
  })

  it('reports a failed download without breaking the list', async () => {
    api.downloadTicketAttachment.mockResolvedValueOnce(new Blob(['x'])).mockRejectedValueOnce(new Error('net'))
    render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    await screen.findByAltText('error.png')
    fireEvent.click(screen.getByRole('button', { name: 'Download error.png' }))
    expect(await screen.findByText('Download failed. Please try again.')).toBeInTheDocument()
    expect(screen.getByAltText('error.png')).toBeInTheDocument()
  })

  it('says so when the ticket has attachments but their details are missing', () => {
    render(<TicketAttachments ticketId="CB-00001" attachments={[]} count={2} />)
    expect(screen.getByText('Attachments (2)')).toBeInTheDocument()
    expect(screen.getByText('2 attachments recorded, but the file details could not be loaded.')).toBeInTheDocument()
  })

  it('mentions attachments that are no longer available alongside the ones that are', async () => {
    render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={2} />)
    await screen.findByAltText('error.png')
    expect(screen.getByText('1 more attachment is no longer available.')).toBeInTheDocument()
  })

  it('releases the image memory when it goes away', async () => {
    const { unmount } = render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    await screen.findByAltText('error.png')
    unmount()
    expect(revoked).toContain('blob:mock-1')
  })

  it('does not leak an image URL when the fetch lands after the drawer closed', async () => {
    let release!: (b: Blob) => void
    api.downloadTicketAttachment.mockReturnValueOnce(new Promise<Blob>((r) => { release = r }))
    const { unmount } = render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    unmount()
    release(new Blob(['x'], { type: 'image/png' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(created.filter((u) => !revoked.includes(u))).toEqual([])
  })

  it('does not fetch the thumbnail again when the drawer reloads the same ticket', async () => {
    const { rerender } = render(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    await screen.findByAltText('error.png')
    // a reload hands in new, equal objects
    rerender(<TicketAttachments ticketId="CB-00001" attachments={[{ ...shot }]} count={1} />)
    rerender(<TicketAttachments ticketId="CB-00001" attachments={[{ ...shot }]} count={1} />)
    await new Promise((r) => setTimeout(r, 0))
    expect(api.downloadTicketAttachment).toHaveBeenCalledTimes(1)
    expect(screen.getByAltText('error.png')).toHaveAttribute('src', 'blob:mock-1')
    expect(revoked).toEqual([])
  })

  it('control: a file whose scan has just cleared is fetched then', async () => {
    const { rerender } = render(<TicketAttachments ticketId="CB-00001" attachments={[{ ...shot, scan_clean: false }]} count={1} />)
    expect(api.downloadTicketAttachment).not.toHaveBeenCalled()
    rerender(<TicketAttachments ticketId="CB-00001" attachments={[shot]} count={1} />)
    expect(await screen.findByAltText('error.png')).toHaveAttribute('src', 'blob:mock-1')
    expect(api.downloadTicketAttachment).toHaveBeenCalledTimes(1)
  })
})
