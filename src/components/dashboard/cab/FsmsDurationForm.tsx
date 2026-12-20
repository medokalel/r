import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WesternDigits } from '@/components/WesternDigits'
import { Checkbox, FormLabel, MultiSelect, TextField, Textarea } from '@/components/ui'
import type {
  ApplicationBranch,
  ApplicationCertificate,
} from '@/lib/api/certificationApplicationApi'
import {
  FSMS_CATEGORIES_LIST,
  type FsmsDurationPayload,
  type FsmsSiteInput,
} from '@/lib/api/fsmsDurationApi'
import { cn } from '@/lib/utils'

interface FsmsDurationFormProps {
  branches?: ApplicationBranch[]
  certificates?: ApplicationCertificate[]
  hasOtherStandards?: boolean
  onChange: (state: {
    payload: FsmsDurationPayload | null
    valid: boolean
  }) => void
}

export function FsmsDurationForm({
  branches = [],
  certificates = [],
  hasOtherStandards = false,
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

  const defaultMainShift = useMemo(() => {
    const sum = branches.reduce(
      (acc, b) => acc + (Number(b.employeesInScope ?? b.employees ?? 0) || 0),
      0,
    )
    return sum > 0 ? String(sum) : ''
  }, [branches])

  const [foodCategories, setFoodCategories] = useState<string[]>([])
  const [studies, setStudies] = useState(defaultStudies)
  const [mainShift, setMainShift] = useState(defaultMainShift)
  const [seasonal, setSeasonal] = useState('0')
  const [nonProduction, setNonProduction] = useState('0')
  const [reductionPct, setReductionPct] = useState('0')
  const [reductionJustification, setReductionJustification] = useState('')
  const [useMultiSite, setUseMultiSite] = useState(branches.length > 1)
  const [sites, setSites] = useState<FsmsSiteInput[]>(() =>
    branches.map((b, idx) => ({
      branchId: b.sourceBranchId ?? String(idx),
      name: b.branchName || `Site ${idx + 1}`,
      isCentral: idx === 0 || Boolean(b.centralManagement),
      fte: Math.max(1, Number(b.employeesInScope ?? b.employees ?? 1) || 1),
    })),
  )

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
    multi: boolean
    siteRows: FsmsSiteInput[]
  }) => {
    const mainNum = Number(next.main || 0)
    const seasonalNum = Number(next.seas || 0)
    const nonProdNum = Number(next.nonProd || 0)
    const totalFte = Math.round(mainNum + seasonalNum + nonProdNum)
    const studiesNum = Number(next.st)
    const rNum = Number(next.redPct || 0)

    const valid =
      next.cats.length >= 1 &&
      Number.isInteger(studiesNum) &&
      studiesNum >= 1 &&
      [mainNum, seasonalNum, nonProdNum].every((n) => Number.isFinite(n) && n >= 0) &&
      totalFte >= 1 &&
      Number.isFinite(rNum) &&
      rNum >= 0 &&
      rNum <= 20 &&
      (rNum === 0 || next.redReason.trim().length >= 3) &&
      (!next.multi || next.siteRows.length <= 1 || next.siteRows.every((s) => Number.isInteger(s.fte) && s.fte >= 1))

    if (!valid) {
      onChange({ payload: null, valid: false })
      return
    }

    onChange({
      valid: true,
      payload: {
        foodCategories: next.cats,
        studies: studiesNum,
        fte: {
          mainShift: Math.round(mainNum),
          seasonal: Math.round(seasonalNum),
          nonProduction: Math.round(nonProdNum),
        },
        fteEmployees: totalFte,
        integrationReductionPct: rNum,
        integrationReductionJustification: rNum > 0 ? next.redReason.trim() : null,
        ...(next.multi && next.siteRows.length > 1 ? { sites: next.siteRows } : {}),
      },
    })
  }

  const fteTotal = Math.round(
    Number(mainShift || 0) + Number(seasonal || 0) + Number(nonProduction || 0),
  )
  const rNum = Number(reductionPct || 0)

  return (
    <div className="space-y-5">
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
                multi: useMultiSite,
                siteRows: sites,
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
              multi: useMultiSite,
              siteRows: sites,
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
              multi: useMultiSite,
              siteRows: sites,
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
              multi: useMultiSite,
              siteRows: sites,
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
              multi: useMultiSite,
              siteRows: sites,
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
                multi: useMultiSite,
                siteRows: sites,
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
                  multi: useMultiSite,
                  siteRows: sites,
                })
              }}
            />
          </div>
        )}
      </div>

      {/* Multi-Site Table when application has > 1 branch */}
      {branches.length > 1 && (
        <div className="space-y-4 rounded-[12px] border border-[#dbe6ff] bg-[#f8faff] p-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-[14px] font-semibold text-neutral-900">
            <Checkbox
              checked={useMultiSite}
              onChange={() => {
                const multi = !useMultiSite
                setUseMultiSite(multi)
                emit({
                  cats: foodCategories,
                  st: studies,
                  main: mainShift,
                  seas: seasonal,
                  nonProd: nonProduction,
                  redPct: reductionPct,
                  redReason: reductionJustification,
                  multi,
                  siteRows: sites,
                })
              }}
            />
            <span>
              {t('cab.quotationFlow.fsms.enableMultiSite', 'Apply ISO 22003-1 multi-site sampling & per-site duration')}{' '}
              (<WesternDigits>{String(branches.length)}</WesternDigits>)
            </span>
          </label>

          {useMultiSite && (
            <div className="overflow-x-auto rounded-[10px] border border-[#ececec] bg-white">
              <table className="w-full min-w-[480px] border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#1236a3] text-white">
                    <th className="px-3.5 py-2.5 text-start font-medium">#</th>
                    <th className="px-3.5 py-2.5 text-start font-medium">{t('common.name', 'Site')}</th>
                    <th className="px-3.5 py-2.5 text-center font-medium">
                      {t('cab.quotationFlow.fsms.centralFunction', 'Central function')}
                    </th>
                    <th className="px-3.5 py-2.5 text-end font-medium">FTE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ececec]">
                  {sites.map((site, index) => (
                    <tr key={site.branchId ?? index} className={cn(site.isCentral && 'bg-[#f4f7ff]')}>
                      <td className="px-3.5 py-2.5 text-neutral-500">
                        <WesternDigits>{String(index + 1)}</WesternDigits>
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-neutral-900">{site.name}</td>
                      <td className="px-3.5 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            const nextSites = sites.map((s, i) => ({ ...s, isCentral: i === index }))
                            setSites(nextSites)
                            emit({
                              cats: foodCategories,
                              st: studies,
                              main: mainShift,
                              seas: seasonal,
                              nonProd: nonProduction,
                              redPct: reductionPct,
                              redReason: reductionJustification,
                              multi: useMultiSite,
                              siteRows: nextSites,
                            })
                          }}
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                            site.isCentral
                              ? 'bg-[#e8edfc] text-primary'
                              : 'bg-[#f3f4f6] text-neutral-600 hover:bg-[#e8edfc] hover:text-primary',
                          )}
                        >
                          {t('cab.quotationFlow.fsms.centralFunction', 'Central function')}
                        </button>
                      </td>
                      <td className="px-3.5 py-2 text-end">
                        <div className="ms-auto w-24">
                          <TextField
                            id={`fsms-site-fte-${index}`}
                            type="number"
                            min="1"
                            step="1"
                            value={String(site.fte)}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1)
                              const nextSites = sites.map((s, i) => (i === index ? { ...s, fte: val } : s))
                              setSites(nextSites)
                              emit({
                                cats: foodCategories,
                                st: studies,
                                main: mainShift,
                                seas: seasonal,
                                nonProd: nonProduction,
                                redPct: reductionPct,
                                redReason: reductionJustification,
                                multi: useMultiSite,
                                siteRows: nextSites,
                              })
                            }}
                            className="h-9 text-end"
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
