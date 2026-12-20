// The browser entry in package.json points to CommonJS. The ESM build exposes the same default.
declare module 'sweetalert2/dist/sweetalert2.esm.all.js' {
  export { default } from 'sweetalert2';
}
