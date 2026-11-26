// Front door of the assistant module: one server-managed conversation, rendered by ChatShell in the
// floating widget and on the /chatbot page. Behind NEXT_PUBLIC_ASSISTANT_CORE (default off).
export { default as ChatShell } from './ChatShell';
export { default as AssistantWidget } from './AssistantWidget';
export { default as AssistantPage } from './AssistantPage';
export { ASSISTANT_CORE_ENABLED } from './flags';
export * from './types';
