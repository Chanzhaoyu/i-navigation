import { X } from '@lucide/solid'
import { Toast, ToastClose, ToastRegion, ToastTitle, createToaster } from '@ui-sdk/solid/toast'

const notify = createToaster()

export const toast = {
  success: (message: string) => notify(message, { type: 'success' }),
  warning: (message: string) => notify(message, { type: 'warning' }),
  error: (message: string, options?: { id?: string }) => notify(message, { ...options, type: 'error' }),
}

export function Toaster() {
  return (
    <ToastRegion toaster={notify} side="top" align="center" aria-label="通知">
      {() => (
        <Toast>
          <ToastTitle />
          <ToastClose aria-label="关闭通知">
            <X aria-hidden="true" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  )
}
