'use client';
// App-layer wiring (AB#4010): the b2c/app-shell Header with its college slots filled. A 'use client' file, so the registrations run in
// the browser before the Header renders, also when a server layout imports this file.
import '@/components/layout/headerCollegeRegistrations'; // AB#3893: the app layer fills the Header's college slots
export { default } from '@/modules/b2c/app-shell/components/Header';
