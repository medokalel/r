import { useEffect } from 'react'
import { HIGHLIGHT_EVENT, VALIDATION_EVENT } from '@/lib/errorMessages'
import { TOAST_ERROR_EVENT } from '@/lib/toast'

/** Error text or state. The first two are the app's own markers; the rest are error colours used by older screens. */
const STRONG = '[class*="text-error-"], [aria-invalid="true"]'
const WEAK =
  '[role="alert"], [class*="text-red-"], [class*="text-[#b91c1c]"], [class*="text-[#dc2626]"], [class*="text-[#e74c3c]"], [class*="text-[#991b1b]"]'
const ERROR = `${STRONG}, ${WEAK}`
/** Everything a person fills in: inputs, selects, and the app's own dropdown, date and multi-select triggers. */
const CONTROL =
  "input:not([type=hidden]):not([type=search]), textarea, select, [role=combobox], button[aria-haspopup='listbox'], button[aria-haspopup='dialog'], .multiselect-trigger"
const visible = (el: Element) => el.getClientRects().length > 0 && !el.closest('button, [data-no-validation-focus]')
const isMessage = (el: Element) => el.hasAttribute('aria-invalid') || (el.textContent ?? '').replace(/[\s*]/g, '').length > 1

/** The smallest wrapper around the field an error belongs to (the one with a single control inside). */
function fieldBox(el: Element): HTMLElement | null {
  let box: HTMLElement | null = el.matches(CONTROL) ? el.parentElement : (el as HTMLElement)
  while (box?.parentElement && box.parentElement.querySelectorAll(CONTROL).length <= 1 && box.parentElement.tagName !== 'FORM') box = box.parentElement
  // fields sitting directly in a form share no wrapper: mark the control itself, not the whole form
  if (el.matches(CONTROL) && box && box.querySelectorAll(CONTROL).length > 1) return el as HTMLElement
  return box
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '')
const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean)

// ---- matching a plain error message ("Assign an auditor to every checklist.") to the fields it is about ----

/** Words that say what to do, not what it is about. */
const STOP = new Set(
  `a an the to of for in on at by with and or but not no is are be been was were this that these those it its your you please must should can cannot could would will before after first all any every each one more than from into as if then there their has have had do does did enter select choose provide fill add complete confirm check make sure valid invalid required field fields value values missing assign pick specify upload attach accept need needs`.split(' '),
)
const stem = (w: string) => w.replace(/ies$/, 'y').replace(/(es|s)$/, '')
const tokens = (s: string) => words(s).filter((w) => !STOP.has(w)).map(stem).filter((w) => w.length > 2)
/** Only messages that read like "fix this input" are matched to fields; a network error is not. */
const CUE =
  /\b(invalid|valid|must|should|requir\w*|missing|enter|fill|choose|select|assign|provide|specify|add|upload|pick|confirm|accept|agree|sign|attach|need\w*|cannot|can't|not allowed|too (long|short|many|few)|at least|at most|between|already|duplicate|exceed\w*|match|format|digits?|characters?|empty|blank|incomplete|first)\b/i

const isEmpty = (c: HTMLElement): boolean => {
  if (c instanceof HTMLInputElement && (c.type === 'checkbox' || c.type === 'radio')) {
    if (c.type === 'radio' && c.name) return !document.querySelector(`input[type=radio][name="${CSS.escape(c.name)}"]:checked`)
    return !c.checked
  }
  if (c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement || c instanceof HTMLSelectElement) return !c.value.trim()
  return c.hasAttribute('data-empty') || c.hasAttribute('data-placeholder')
}

const labelOf = (c: HTMLElement): string => {
  const byFor = c.id ? document.querySelector(`label[for="${CSS.escape(c.id)}"]`) : null
  return (byFor ?? c.closest('label') ?? fieldBox(c)?.querySelector('label, .field-label'))?.textContent ?? ''
}

/** What a control is called: its label, placeholder, name and the short text around it. */
function describe(c: HTMLElement): string {
  const box = fieldBox(c)
  const around = (box?.textContent ?? '').length <= 220 ? (box?.textContent ?? '') : ''
  const own = c instanceof HTMLButtonElement || c.getAttribute('role') === 'combobox' ? c.textContent : ''
  return [c.getAttribute('aria-label'), c.getAttribute('placeholder'), c.getAttribute('name'), c.id, labelOf(c), around, own].filter(Boolean).join(' ')
}

const isRequired = (c: HTMLElement) =>
  (c as HTMLInputElement).required || c.getAttribute('aria-required') === 'true' || labelOf(c).includes('*')

const usable = (c: HTMLElement) =>
  c.getClientRects().length > 0 &&
  !(c as HTMLInputElement).disabled &&
  !(c as HTMLInputElement).readOnly &&
  !c.closest('[data-no-validation-focus]')

/** The controls an error message is about: empty or invalid ones that share words with it. */
function fieldsForMessage(message: string): HTMLElement[] {
  if (!CUE.test(message)) return []
  const dialogs = [...document.querySelectorAll('[role=dialog]')].filter((d) => d.getClientRects().length > 0)
  const scope: ParentNode = dialogs[dialogs.length - 1] ?? document
  const controls = [...scope.querySelectorAll<HTMLElement>(CONTROL)].filter(usable)
  const wanted = new Set(tokens(message))
  const scored = controls.map((c) => ({
    c,
    empty: isEmpty(c),
    invalid: c.getAttribute('aria-invalid') === 'true',
    score: tokens(describe(c)).filter((w) => wanted.has(w)).length,
  }))
  const matched = scored.filter((s) => s.score > 0)
  const emptyMatched = matched.filter((s) => s.empty)
  const best = Math.max(0, ...matched.map((s) => s.score))
  let pick = emptyMatched.length ? emptyMatched : matched.filter((s) => s.score === best)
  if (!pick.length) pick = scored.filter((s) => s.empty && isRequired(s.c))
  return [...new Set([...scored.filter((s) => s.invalid), ...pick].map((s) => s.c))]
}

// ---- matching a server-side validation issue (path "addressStreet", label "Address Street") to its control ----

function findControl(path: string, label: string): HTMLElement | null {
  const leaf = path.replace(/\[\d+\]/g, '').split('.').pop() ?? path
  const controls = [...document.querySelectorAll<HTMLElement>(CONTROL)].filter((c) => c.getClientRects().length > 0)
  const byName = controls.find((c) => [c.id, c.getAttribute('name')].some((v) => v && norm(v).endsWith(norm(leaf))))
  if (byName) return byName
  // the label exactly as written wins over one that only resembles it; in repeated blocks, the one still empty
  const exact = [...document.querySelectorAll<HTMLElement>('label, .field-label')]
    .filter((el) => el.getClientRects().length > 0 && norm(el.textContent ?? '') === norm(label))
    .map((el) => fieldBox(el)?.querySelector<HTMLElement>(CONTROL) ?? el.parentElement?.querySelector<HTMLElement>(CONTROL) ?? el)
  if (exact.length) return exact.find(isEmpty) ?? exact[0]
  const leafWords = words(leaf)
  for (const el of document.querySelectorAll('label, .field-label')) {
    const text = (el.textContent ?? '').replace(/[\s*]+$/, '').trim()
    const n = norm(text)
    if (n.length < 3) continue
    const w = words(text)
    if (n === norm(label) || norm(leaf).includes(n) || leafWords.every((x) => w.includes(x))) {
      const control = (el.getAttribute('for') && document.getElementById(el.getAttribute('for')!)) || fieldBox(el)?.querySelector<HTMLElement>(CONTROL)
      if (control && control.getClientRects().length > 0) return control
    }
  }
  // other languages: the id of the control often ends with the field name ("cab-bank-holder" for bankAccountHolder)
  return controls.find((c) => {
    const idWords = words(c.id).filter((w) => !['cab', 'tax', 'setup', 'form', 'input', 'field'].includes(w))
    return idWords.length > 0 && idWords.every((w) => leafWords.includes(w))
  }) ?? null
}

/**
 * Any page, any field: when something is entered wrong or left out, scroll to the field, mark it red and focus it.
 * Sources: inline error text and aria-invalid after a click or submit, the browser's own required/pattern checks,
 * the server's per-field validation errors, and plain error toasts ("Assign an auditor to every checklist.").
 * The red itself is the [data-flagged] rule in index.css. Typing in, choosing or clicking a marked field clears it.
 */
export function ValidationFocus() {
  useEffect(() => {
    const marked = new Map<HTMLElement, Element>()
    let armedUntil = 0
    let lastFlagAt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const seen = new WeakSet<Element>()

    /** Marks the fields' boxes red and, when asked, scrolls to the first one in the page and focuses it. */
    const flag = (controls: HTMLElement[], scroll: boolean) => {
      const boxes = controls.map((c) => ({ c, box: fieldBox(c) ?? c }))
      if (!boxes.length) return
      lastFlagAt = Date.now()
      for (const { c, box } of boxes) { box.dataset.flagged = '1'; marked.set(box, c) }
      if (!scroll) return
      boxes.sort((a, b) => (a.box.compareDocumentPosition(b.box) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      boxes[0].box.scrollIntoView({ behavior: 'smooth', block: 'center' })
      boxes[0].c.focus({ preventScroll: true })
    }

    const errorsOnScreen = () =>
      [...document.querySelectorAll(ERROR)].filter(
        (el) => visible(el) && isMessage(el) && (el.matches(STRONG) || fieldBox(el)?.querySelector(CONTROL)),
      )

    const run = (includeExisting: boolean) => {
      for (const [box, el] of marked) if (!el.isConnected) { delete box.dataset.flagged; marked.delete(box) }
      if (Date.now() > armedUntil) return
      const found = errorsOnScreen()
      const fresh = found.filter((el) => !seen.has(el))
      found.forEach((el) => seen.add(el))
      const target = (includeExisting ? found : fresh)[0]
      if (!target) return
      const controls = found.flatMap((el) => {
        const control = fieldBox(el)?.querySelector<HTMLElement>(CONTROL)
        return control ? [control] : []
      })
      flag(controls, false)
      const box = fieldBox(target) ?? (target as HTMLElement)
      box.scrollIntoView({ behavior: 'smooth', block: 'center' })
      ;(box.querySelector(CONTROL) as HTMLElement | null)?.focus({ preventScroll: true })
      lastFlagAt = Date.now()
      armedUntil = 0
    }
    const arm = (submit: boolean) => {
      armedUntil = Date.now() + 1500
      // errors that were already there before this click are not news
      if (!submit) errorsOnScreen().forEach((el) => seen.add(el))
      clearTimeout(timer)
      // a failed submit with the same error already on screen changes nothing in the DOM, so look again shortly after
      timer = setTimeout(() => run(submit), 350)
    }
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null
      const flagged = target?.closest<HTMLElement>('[data-flagged]')
      if (flagged && target?.closest(`${CONTROL}, button`)) delete flagged.dataset.flagged
      const button = target?.closest('button')
      if (button && (button as HTMLButtonElement).type === 'submit') arm(true)
      else if (button) arm(false)
    }
    const onSubmit = () => arm(true)
    // a disabled Next button was clicked: every required-and-empty or invalid field of the page turns red; the first is shown
    const onHighlight = (e?: Event) => {
      const strict = Boolean((e as CustomEvent<{ strict?: boolean }> | undefined)?.detail?.strict)
      const dialogs = [...document.querySelectorAll('[role=dialog]')].filter((d) => d.getClientRects().length > 0)
      const scope: ParentNode = dialogs[dialogs.length - 1] ?? document
      const controls = [...scope.querySelectorAll<HTMLElement>(CONTROL)].filter(usable)
      const bad = (c: HTMLElement) => c.getAttribute('aria-invalid') === 'true' || (isRequired(c) && isEmpty(c))
      let hits = controls.filter(bad)
      // forms that do not mark required fields: every empty one that is not called optional
      if (!hits.length && !strict) hits = controls.filter((c) => isEmpty(c) && !/optional|اختياري/i.test(labelOf(c)))
      flag(hits, true)
      // the final review page: the section cards that are still missing
      if (!hits.length) {
        const cards = [...document.querySelectorAll<HTMLElement>('[data-review-missing]')]
        cards.forEach((c) => { c.dataset.flagged = '1'; marked.set(c, c) })
        cards[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
    const onIssues = (e: Event) => {
      const issues = (e as CustomEvent<{ path: string; label: string }[]>).detail
      setTimeout(() => flag(issues.map((i) => findControl(i.path, i.label)).filter((c): c is HTMLElement => Boolean(c)), true), 150)
    }
    const onToast = (e: Event) => {
      const message = String((e as CustomEvent<string>).detail ?? '')
      setTimeout(() => {
        // a more precise source (inline error, server field list) already marked something for this failure
        if (Date.now() - lastFlagAt < 700) return
        flag(fieldsForMessage(message), true)
      }, 450)
    }
    // the browser's own required / pattern checks: it scrolls and focuses the first one itself
    const onInvalid = (e: Event) => flag([e.target as HTMLElement], false)
    const onEdit = (e: Event) => {
      const box = (e.target as Element | null)?.closest<HTMLElement>('[data-flagged]')
      if (box) delete box.dataset.flagged
    }

    window.addEventListener(VALIDATION_EVENT, onIssues)
    window.addEventListener(HIGHLIGHT_EVENT, onHighlight)
    window.addEventListener(TOAST_ERROR_EVENT, onToast)
    document.addEventListener('invalid', onInvalid, true)
    document.addEventListener('input', onEdit, true)
    document.addEventListener('change', onEdit, true)
    const observer = new MutationObserver(() => run(false))
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-invalid', 'class'] })
    document.addEventListener('click', onClick, true)
    document.addEventListener('submit', onSubmit, true)
    return () => {
      observer.disconnect()
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('submit', onSubmit, true)
      window.removeEventListener(VALIDATION_EVENT, onIssues)
      window.removeEventListener(HIGHLIGHT_EVENT, onHighlight)
      window.removeEventListener(TOAST_ERROR_EVENT, onToast)
      document.removeEventListener('invalid', onInvalid, true)
      document.removeEventListener('input', onEdit, true)
      document.removeEventListener('change', onEdit, true)
      clearTimeout(timer)
    }
  }, [])
  return null
}
