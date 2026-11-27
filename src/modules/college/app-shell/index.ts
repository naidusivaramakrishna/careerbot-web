// Front door of college/app-shell (AB#3871). Publishes the shared college UI prop TYPES only (erased at build); the components are
// 'use client' UI reached through the one-leaf split doors in doors/.
export type { Column } from './_components/DataTable';
export type { TextFieldProps, SelectOption, SelectFieldProps } from './_components/FormField';
