// @refactor-door AB#3801: delete with the old bridge src/app/Footer/page.tsx in Stage 5
// Split door of foundation/shell (finish b2c/dashboard): only the Footer, so importing it pulls in one leaf, not the shell index.
// Same shape as the old bridge src/app/Footer/page.tsx.
export { default } from '../Footer';
