'use client';
// Split door of b2c/support-chat (finish b2c/dashboard): only TicketAttachmentLink, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/components/common/TicketAttachmentLink.tsx.
export { default } from '../components/TicketAttachmentLink';
export type { TicketAttachmentLinkProps } from '../components/TicketAttachmentLink';
