<script lang="ts">
  import type { CompareCell, CompareRow } from './compare'
  import type { ComparisonViewState } from './comparisonView.svelte'
  import { PACKING_CODE } from '$lib/packing/code'
  import { packingOpenLabel } from '$lib/packing/copy'
  import { parseEms } from './ems'

  interface Props {
    view: ComparisonViewState
    row: CompareRow
    /** null = the field has no UN reference */
    cell: CompareCell | null
    /** the grey UN reference column: never compared, never a deviation */
    isReference?: boolean
    /** the mode column the cell sits in (undefined for the UN reference) */
    mode?: string
  }

  let { view, row, cell, isReference = false, mode }: Props = $props()

  const hint = $derived(cell ? view.cellHint(cell, isReference, row) : view.L('notApplicable'))
  const deviation = $derived(cell && !isReference ? view.deviationLabel(row, cell) : undefined)
  const ems = $derived(cell?.raw && (row.field === 'ems1' || row.field === 'ems2') ? parseEms(cell.raw) : null)
  // ADR packing instructions: P001 opens the dialog; display only, the comparison never sees it
  const packingTokens = $derived.by(() => {
    if (!view.packingLinks || isReference || mode !== 'ADR' || row.field !== 'packingInstructions' || !cell?.raw) return null
    const tokens = cell.raw.split(',').map(t => t.trim())
    return tokens.some(t => PACKING_CODE.test(t)) ? tokens : null
  })
</script>

<!-- symbols are aria-hidden; screen readers get the hint as text, not only via `title` -->
{#if !cell || !cell.applicable}
  {#if cell?.gap === 'noSource'}
    <span class="text-xs italic text-[#5a7a99]" aria-hidden="true">{view.L('noSourceShort')}</span>
  {:else if cell?.gap === 'elsewhere'}
    <span class="text-[#5a7a99]" aria-hidden="true">→</span>
  {:else}
    <span class="text-[#b0c4d8]" aria-hidden="true">—</span>
  {/if}
{:else if cell.unresolved}
  <span class="font-bold text-amber-600" aria-hidden="true">?</span>
{:else if cell.raw}
  {#if deviation && (row.critical || cell.forbidden)}<span class="mr-1" aria-hidden="true">▲</span>{/if}{#if ems}{#if ems.underlined}<u class="underline-offset-2" title={view.L('emsUnderlined')}>{ems.code}</u><span class="sr-only">({view.L('emsUnderlined')})</span>{:else}{ems.code}{/if}{:else if packingTokens}{#each packingTokens as token, i (i)}{#if PACKING_CODE.test(token)}<button type="button" aria-label={packingOpenLabel(token)} title={packingOpenLabel(token)} class="inline-flex min-h-11 min-w-11 -my-3 cursor-pointer items-center justify-center gap-0.5 font-mono font-semibold text-[#0f2744] underline decoration-orange-500 decoration-2 underline-offset-4 hover:text-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500" onclick={() => view.packing.open(token)}>{token}<svg class="h-2.5 w-2.5 shrink-0 text-orange-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg></button>{:else}{token}{/if}{#if i < packingTokens.length - 1}{', '}{/if}{/each}{:else}{cell.raw}{/if}
{:else}
  <span class="text-[#b0c4d8]" aria-hidden="true">–</span><span class="sr-only">{view.L('notFound')}</span>
{/if}
{#if hint}<span class="sr-only" data-hint>({hint})</span>{/if}
{#if deviation}<span class="sr-only" data-hint>({deviation})</span>{/if}
