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
  hasOtherStandards?: boolean
  isFssc?: boolean
  onChange: (state: {
    payload: FsmsDurationPayload | null
    valid: boolean
  }) => void
}

export function FsmsDurationForm({
  branches = [],
  certificates = [],
  hasOtherStandards = false,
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
  const [reductionPct, setReductionPct] = useState('0')
  const [reductionJustification, setReductionJustification] = useState('')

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
    redPct: string
    redReason: string
  }) => {
    const mainNum = Number(next.main || 0)
    const seasonalNum = Number(next.seas || 0)
    const nonProdNum = Number(next.nonProd || 0)
    const totalFte = Math.round(mainNum + seasonalNum + nonProdNum)
    const studiesNum = Number(next.st)
    const rNum = Number(next.redPct || 0)

    const valid =
      (!isFssc || Boolean(fsscVersion)) &&
      next.cats.length >= 1 &&
      Number.isInteger(studiesNum) &&
      studiesNum >= 1 &&
      [mainNum, seasonalNum, nonProdNum].every((n) => Number.isFinite(n) && n >= 0) &&
      totalFte >= 1 &&
      Number.isFinite(rNum) &&
      rNum >= 0 &&
      rNum <= 20 &&
      (rNum === 0 || next.redReason.trim().length >= 3)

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
        integrationReductionPct: rNum,
        integrationReductionJustification: rNum > 0 ? next.redReason.trim() : null,
      },
    })
  }

  const fteTotal = Math.round(
    Number(mainShift || 0) + Number(seasonal || 0) + Number(nonProduction || 0),
  )
  const rNum = Number(reductionPct || 0)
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
        redPct: reductionPct,
        redReason: reductionJustification,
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
                redPct: reductionPct,
                redReason: reductionJustification,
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
              redPct: reductionPct,
              redReason: reductionJustification,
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
              redPct: reductionPct,
              redReason: reductionJustification,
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
              redPct: reductionPct,
              redReason: reductionJustification,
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
              redPct: reductionPct,
              redReason: reductionJustification,
            })
          }}
        />
      </div>

      {/* Integration Reduction R (0 - 20%) */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <TextField
            id="fsms-reduction-pct"
            label={t('cab.quotationFlow.fsms.reductionPct', 'Integration reduction R (0–20%)')}
            type="number"
            min="0"
            max="20"
            step="0.5"
            value={reductionPct}
            onChange={(e) => {
              const redPct = e.target.value
              setReductionPct(redPct)
              emit({
                cats: foodCategories,
                st: studies,
                main: mainShift,
                seas: seasonal,
                nonProd: nonProduction,
                redPct,
                redReason: reductionJustification,
              })
            }}
          />
          {hasOtherStandards && (
            <p className="text-[12px] text-neutral-500">
              {t('cab.quotationFlow.fsms.imsDetectedHint', 'Integrated standards detected on this application (max 20%).')}
            </p>
          )}
        </div>

        {rNum > 0 && (
          <div className="space-y-2">
            <FormLabel htmlFor="fsms-reduction-reason" required>
              {t('cab.quotationFlow.fsms.reductionJustification', 'Integration reduction justification')}
            </FormLabel>
            <Textarea
              id="fsms-reduction-reason"
              rows={2}
              maxLength={1000}
              placeholder={t(
                'cab.quotationFlow.fsms.reductionJustificationPlaceholder',
                'Document level of integration (shared policy, internal audits, management review)...',
              )}
              value={reductionJustification}
              onChange={(e) => {
                const redReason = e.target.value
                setReductionJustification(redReason)
                emit({
                  cats: foodCategories,
                  st: studies,
                  main: mainShift,
                  seas: seasonal,
                  nonProd: nonProduction,
                  redPct: reductionPct,
                  redReason,
                })
              }}
            />
          </div>
        )}
      </div>

    </div>
  )
}
