/// <reference path="./sweetalert2-esm.d.ts" />
import type { SweetAlertOptions } from 'sweetalert2';

function hindi(): boolean {
  return document.documentElement.lang.startsWith('hi');
}

// A background response must never dismiss an open confirmation.
let confirming = false;
let latest = 0;

export async function confirmAction(message: string, action?: string): Promise<boolean> {
  if (confirming) return false;
  confirming = true;
  latest++;
  try {
    const { default: Swal } = await import('sweetalert2/dist/sweetalert2.esm.all.js');
    const hi = hindi();
    const result = await Swal.fire({
      titleText: hi ? 'कृपया पुष्टि करें' : 'Please confirm',
      text: message,
      icon: 'warning',
      showCancelButton: true,
      focusCancel: true,
      reverseButtons: true,
      confirmButtonText: action || (hi ? 'पुष्टि करें' : 'Confirm'),
      cancelButtonText: hi ? 'रद्द करें' : 'Cancel',
      confirmButtonColor: '#3453dd',
      cancelButtonColor: '#52617e',
      heightAuto: false,
      customClass: { container: 'admin-alert', popup: 'admin-confirm' },
    });
    return result.isConfirmed;
  } finally {
    confirming = false;
  }
}

export async function notifyAction(ok: boolean, english: string, translation: string): Promise<void> {
  if (confirming) return;
  const ticket = ++latest;
  const { default: Swal } = await import('sweetalert2/dist/sweetalert2.esm.all.js');
  if (confirming || ticket !== latest) return;
  const options: SweetAlertOptions = {
    toast: true,
    position: 'bottom-end',
    icon: ok ? 'success' : 'error',
    titleText: hindi() ? translation : english,
    showConfirmButton: false,
    showCloseButton: true,
    closeButtonAriaLabel: hindi() ? 'बंद करें' : 'Close',
    timer: ok ? 2800 : 5500,
    timerProgressBar: true,
    customClass: { container: 'admin-alert' },
    didOpen: (toast) => {
      toast.addEventListener('mouseenter', Swal.stopTimer);
      toast.addEventListener('mouseleave', Swal.resumeTimer);
    },
  };
  await Swal.fire(options);
}
