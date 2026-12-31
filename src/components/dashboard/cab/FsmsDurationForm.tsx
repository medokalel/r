import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormLabel, MultiSelect, SelectField, TextField, Textarea } from '@/components/ui'
import type {
  ApplicationBranch,
  ApplicationCertificate,
} from '@/lib/api/certificationApplicationApi'
import {
  FSMS_CATEGORIES_LIST,
  type FsmsDurationPayload,
} from '@/lib/api/fsmsDurationApi'

interface FsmsDurationFormProps {
  branches?: ApplicationBranch[]
  certificates?: ApplicationCertificate[]
  hasIso22000?: boolean
  isFssc?: boolean
  onChange: (state: {
    payload: FsmsDurationPayload | null
    valid: boolean
  }) => void
}

export function FsmsDurationForm({
  branches = [],
  certificates = [],
  hasIso22000 = false,
  isFssc = false,
  onChange,
}: FsmsDurationFormProps) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language.startsWith('ar')

  const defaultStudies = useMemo(() => {
    for (const cert of certificates) {
      const match = (cert.answers ?? []).find(
        (ans) => ans.questionKey === 'iso22000.haccpPlansCount',
      )
      if (match && match.answer !== undefined && match.answer !== null && match.answer !== '') {
        const parsed = Number(match.answer)
        if (Number.isInteger(parsed) && parsed >= 1) {
          return String(parsed)
        }
      }
    }
    return '1'
  }, [certificates])

  const defaultCategories = useMemo(() => {
    const validCodes = new Set(FSMS_CATEGORIES_LIST.map((c) => c.code))
    for (const cert of certificates) {
      const match = (cert.answers ?? []).find(
        (ans) => ans.questionKey === 'iso22000.foodCategoriesScope',
      )
      if (match?.answer) {
        const codes = String(match.answer)
          .split(/[,\s;/]+/)
          .map((s) => s.trim().toUpperCase())
          .filter((code) => validCodes.has(code))
        if (codes.length > 0) return codes
      }
    }
    return []
  }, [certificates])

  const defaultMainShift = useMemo(() => {
    for (const cert of certificates) {
      const match = (cert.answers ?? []).find(
        (ans) => ans.questionKey === 'iso22000.fteEmployees',
      )
      const parsed = Number(match?.answer)
      if (Number.isFinite(parsed) && parsed >= 1) return String(Math.round(parsed))
    }
    const sum = branches.reduce(
      (acc, b) => acc + (Number(b.employeesInScope ?? b.employees ?? 0) || 0),
      0,
    )
    return sum > 0 ? String(sum) : ''
  }, [branches, certificates])

  const [foodCategories, setFoodCategories] = useState<string[]>(defaultCategories)
  const [fsscVersion, setFsscVersion] = useState<'' | 'V6' | 'V7'>('')
  const [studies, setStudies] = useState(defaultStudies)
  const [mainShift, setMainShift] = useState(defaultMainShift)
  const [seasonal, setSeasonal] = useState('0')
  const [nonProduction, setNonProduction] = useState('0')
  const [shiftDays, setShiftDays] = useState('0')
  const [shiftReason, setShiftReason] = useState('')

  const categoryOptions = useMemo(
    () =>
      FSMS_CATEGORIES_LIST.map((cat) => ({
        value: cat.code,
        label: isAr ? cat.nameAr : cat.nameEn,
      })),
    [isAr],
  )

  const emit = (next: {
    cats: string[]
    st: string
    main: string
    seas: string
    nonProd: string
    shift: string
    reason: string
  }) => {
    const mainNum = Number(next.main || 0)
    const seasonalNum = Number(next.seas || 0)
    const nonProdNum = Number(next.nonProd || 0)
    const totalFte = Math.round(mainNum + seasonalNum + nonProdNum)
    const studiesNum = Number(next.st)
    const shiftNum = Number(next.shift || 0)

    const valid =
      (!isFssc || Boolean(fsscVersion)) &&
      next.cats.length >= 1 &&
      Number.isInteger(studiesNum) &&
      studiesNum >= 1 &&
      [mainNum, seasonalNum, nonProdNum].every((n) => Number.isFinite(n) && n >= 0) &&
      totalFte >= 1 &&
      Number.isFinite(shiftNum) &&
      shiftNum >= 0 &&
      shiftNum <= 10 &&
      (shiftNum === 0 || next.reason.trim().length >= 3)

    if (!valid) {
      onChange({ payload: null, valid: false })
      return
    }

    onChange({
      valid: true,
      payload: {
        foodCategories: next.cats,
        studies: studiesNum,
        ...(isFssc && fsscVersion ? { fsscVersion } : {}),
        fte: {
          mainShift: Math.round(mainNum),
          seasonal: Math.round(seasonalNum),
          nonProduction: Math.round(nonProdNum),
        },
        fteEmployees: totalFte,
        ...(shiftNum > 0
          ? { shiftReductionDays: shiftNum, shiftReductionJustification: next.reason.trim() }
          : {}),
      },
    })
  }

  const fteTotal = Math.round(
    Number(mainShift || 0) + Number(seasonal || 0) + Number(nonProduction || 0),
  )
  const lastFsscVersionRef = useRef<string | null>(null)

  useEffect(() => {
    if (foodCategories.length > 0 && lastFsscVersionRef.current !== fsscVersion) {
      lastFsscVersionRef.current = fsscVersion
      emit({
        cats: foodCategories,
        st: studies,
        main: mainShift,
        seas: seasonal,
        nonProd: nonProduction,
        shift: shiftDays,
        reason: shiftReason,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fsscVersion])

  return (
    <div className="space-y-5">
      {isFssc && (
        <SelectField
          id="fssc-scheme-version"
          label={t('cab.quotationFlow.workbook.fsscVersion')}
          required
          value={fsscVersion}
          placeholder={t('cab.quotationFlow.workbook.fsscVersionPlaceholder')}
          options={[
            { value: 'V6', label: 'FSSC 22000 Version 6 (allowed until 30 Apr 2027)' },
            { value: 'V7', label: 'FSSC 22000 Version 7' },
          ]}
          onChange={(v) => setFsscVersion(v as 'V6' | 'V7')}
        />
      )}
      {/* Scope Categories + HACCP Studies */}
      <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <FormLabel htmlFor="fsms-categories" required>
            {t('cab.quotationFlow.fsms.categories', 'Food chain categories')}
          </FormLabel>
          <MultiSelect
            tags={foodCategories}
            options={categoryOptions}
            onChange={(cats) => {
              setFoodCategories(cats)
              emit({
                cats,
                st: studies,
                main: mainShift,
                seas: seasonal,
                nonProd: nonProduction,
                shift: shiftDays,
                reason: shiftReason,
              })
            }}
            searchable
            placeholder={t('cab.quotationFlow.fsms.categoriesPlaceholder', 'Select one or more food categories')}
            searchPlaceholder={t('common.search')}
          />
        </div>
        <TextField
          id="fsms-studies"
          label={t('cab.quotationFlow.fsms.studies', 'Number of HACCP studies')}
          type="number"
          min="1"
          step="1"
          required
          value={studies}
          onChange={(e) => {
            const st = e.target.value
            setStudies(st)
            emit({
              cats: foodCategories,
              st,
              main: mainShift,
              seas: seasonal,
              nonProd: nonProduction,
              shift: shiftDays,
              reason: shiftReason,
            })
          }}
        />
      </div>

      {/* 3-field FTE Breakdown (B.3.1) */}
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField
          id="fsms-fte-main"
          label={t('cab.quotationFlow.fsms.fteMainShift', 'Main shift FTE')}
          type="number"
          min="0"
          step="1"
          required
          error={
            fteTotal < 1
              ? t('cab.quotationFlow.fsms.fteMinError', 'Total effective FTE must be at least 1.')
              : undefined
          }
          value={mainShift}
          onChange={(e) => {
            const main = e.target.value
            setMainShift(main)
            emit({
              cats: foodCategories,
              st: studies,
              main,
              seas: seasonal,
              nonProd: nonProduction,
              shift: shiftDays,
              reason: shiftReason,
            })
          }}
        />
        <TextField
          id="fsms-fte-seasonal"
          label={t('cab.quotationFlow.fsms.fteSeasonal', 'Seasonal workers FTE')}
          type="number"
          min="0"
          step="1"
          value={seasonal}
          onChange={(e) => {
            const seas = e.target.value
            setSeasonal(seas)
            emit({
              cats: foodCategories,
              st: studies,
              main: mainShift,
              seas,
              nonProd: nonProduction,
              shift: shiftDays,
              reason: shiftReason,
            })
          }}
        />
        <TextField
          id="fsms-fte-nonprod"
          label={t('cab.quotationFlow.fsms.fteNonProduction', 'Non-production food-safety FTE')}
          type="number"
          min="0"
          step="1"
          value={nonProduction}
          onChange={(e) => {
            const nonProd = e.target.value
            setNonProduction(nonProd)
            emit({
              cats: foodCategories,
              st: studies,
              main: mainShift,
              seas: seasonal,
              nonProd,
              shift: shiftDays,
              reason: shiftReason,
            })
          }}
        />
      </div>

      {/* Shift reduction (B.3.1); the integration reduction is with the other changes to the combined days */}
      {hasIso22000 && (
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <TextField
              id="fsms-shift-days"
              label={t('cab.quotationFlow.fsms.shiftDays')}
              type="number"
              min="0"
              max="10"
              step="0.25"
              value={shiftDays}
              onChange={(e) => {
                const shift = e.target.value
                setShiftDays(shift)
                emit({
                  cats: foodCategories,
                  st: studies,
                  main: mainShift,
                  seas: seasonal,
                  nonProd: nonProduction,
                  shift,
                  reason: shiftReason,
                })
              }}
            />
            <p className="text-[12px] text-neutral-500">{t('cab.quotationFlow.fsms.shiftHint')}</p>
          </div>

          {Number(shiftDays || 0) > 0 && (
            <div className="space-y-2">
              <FormLabel htmlFor="fsms-shift-reason" required>
                {t('cab.quotationFlow.fsms.shiftReason')}
              </FormLabel>
              <Textarea
                id="fsms-shift-reason"
                rows={2}
                maxLength={1000}
                placeholder={t('cab.quotationFlow.fsms.shiftReasonPlaceholder')}
                value={shiftReason}
                onChange={(e) => {
                  const reason = e.target.value
                  setShiftReason(reason)
                  emit({
                    cats: foodCategories,
                    st: studies,
                    main: mainShift,
                    seas: seasonal,
                    nonProd: nonProduction,
                    shift: shiftDays,
                    reason,
                  })
                }}
              />
            </div>
          )}
        </div>
      )}

    </div>
  )
}
