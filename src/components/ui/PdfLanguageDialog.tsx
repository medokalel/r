import { useSyncExternalStore } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { answerPdfLanguage, isAskingPdfLanguage, subscribePdfLanguage } from '@/lib/pdfLanguage'

/** "Arabic or English?" shown before any PDF is made. Rendered once at the app root. */
export function PdfLanguageDialog() {
  const { t } = useTranslation()
  const open = useSyncExternalStore(subscribePdfLanguage, isAskingPdfLanguage)

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && answerPdfLanguage(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content
          data-note // stays a small card on phones (index.css)
          data-testid="pdf-language"
          className="fixed start-1/2 top-1/2 z-[70] w-[min(400px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-white p-6 shadow-xl focus:outline-none rtl:translate-x-1/2"
        >
          <Dialog.Title className="text-[18px] font-semibold text-neutral-900">{t('common.pdfLanguage.title')}</Dialog.Title>
          <Dialog.Description className="mt-2 text-[14px] text-neutral-600">{t('common.pdfLanguage.hint')}</Dialog.Description>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button type="button" variant="outline" lang="ar" onClick={() => answerPdfLanguage('ar')}>العربية</Button>
            <Button type="button" variant="outline" lang="en" onClick={() => answerPdfLanguage('en')}>English</Button>
          </div>
          <Dialog.Close className="mt-4 w-full text-center text-[14px] font-medium text-neutral-500 hover:text-neutral-900">
            {t('common.cancel')}
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
