import { useState } from 'react'
import { sameOriginUploadUrl } from '@/lib/downloadRemoteFile'
import { useTranslation } from 'react-i18next'
import { WalletModalBody, WalletModalShell } from '@/components/dashboard/wallet/WalletModalShell'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import type { CertificateMark } from '@/lib/api/cabCertificatesApi'

interface ConfigureMarksModalProps {
  open: boolean
  onClose: () => void
  marks: CertificateMark[]
  selectedIds: string[]
  onApply: (markIds: string[]) => void
}

type MarksChecklistProps = Omit<ConfigureMarksModalProps, 'open'>

/** Mounted only while the dialog is open, so its draft selection restarts from `selectedIds` every time. */
function MarksChecklist({ onClose, marks, selectedIds, onApply }: MarksChecklistProps) {
  const { t } = useTranslation()
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds)

  const toggle = (markId: string) =>
    setDraftIds((previous) =>
      previous.includes(markId) ? previous.filter((id) => id !== markId) : [...previous, markId],
    )

  const allSelected = marks.length > 0 && draftIds.length === marks.length

  return (
    <WalletModalBody className="gap-4">
      {marks.length > 0 && (
        <label className="flex w-fit cursor-pointer items-center gap-3">
          <Checkbox checked={allSelected} onChange={() => setDraftIds(allSelected ? [] : marks.map((m) => m.id))} />
          <span className="text-[14px] font-bold text-[#1236a3]">
            {allSelected ? t('cab.certificatePrepare.marksModal.clearAll') : t('cab.certificatePrepare.marksModal.selectAll')}
          </span>
          <span className="text-[14px] font-medium text-neutral-500" dir="ltr">({draftIds.length}/{marks.length})</span>
        </label>
      )}
      {marks.length === 0 ? (
        <p className="rounded-[var(--radius-sm)] border border-[#ececec] bg-[#f9fafc] px-4 py-6 text-center text-[14px] text-neutral-500">
          {t('cab.certificatePrepare.marksModal.empty')}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {marks.map((mark) => (
            <li key={mark.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] border border-neutral-200 px-4 py-3 transition-colors hover:bg-neutral-50">
                <Checkbox checked={draftIds.includes(mark.id)} onChange={() => toggle(mark.id)} />
                {mark.imageUrl ? (
                  <img src={sameOriginUploadUrl(mark.imageUrl)} alt="" className="h-9 w-auto shrink-0 object-contain" />
                ) : (
                  <span aria-hidden className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border border-neutral-300 px-1 text-[11px] font-bold">
                    {mark.name}
                  </span>
                )}
                <span className="text-[14px] font-medium text-neutral-900">{mark.name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3">
        <Button variant="outline" className="flex-1" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button className="flex-1" onClick={() => onApply(draftIds)}>
          {t('cab.certificatePrepare.marksModal.apply')}
        </Button>
      </div>
    </WalletModalBody>
  )
}

export function ConfigureMarksModal({ open, onClose, marks, selectedIds, onApply }: ConfigureMarksModalProps) {
  const { t } = useTranslation()

  return (
    <WalletModalShell
      open={open}
      onClose={onClose}
      title={t('cab.certificatePrepare.marksModal.title')}
      subtitle={t('cab.certificatePrepare.marksModal.subtitle')}
    >
      <MarksChecklist onClose={onClose} marks={marks} selectedIds={selectedIds} onApply={onApply} />
    </WalletModalShell>
  )
}