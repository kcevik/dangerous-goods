<script lang="ts">
  import { resolve } from '$app/paths'
  import { INFO_DISCLAIMER } from '$lib/disclaimer'
  import {
    PACKING_BOOK_LINK,
    PACKING_CLOSE,
    PACKING_ERROR,
    PACKING_LOADING,
    PACKING_NOT_AVAILABLE,
    PACKING_ONLY_GERMAN,
    PACKING_RETRY,
    packingTitle,
  } from './copy'
  import type { PackingInstructionState } from './packingInstruction.svelte'

  let { packing, lang }: { packing: PackingInstructionState, lang: string } = $props()

  let dialog = $state<HTMLDialogElement>()

  // showModal() traps focus and closes on Escape; close() hands focus back to the trigger button
  $effect(() => {
    if (!dialog) return
    if (packing.isOpen && !dialog.open) dialog.showModal()
    else if (!packing.isOpen && dialog.open) dialog.close()
  })

  // "?section=" lands on the start of the instruction list (a text search would hit cross-references first)
  const bookHref = $derived(
    `${resolve('/(app)/regelwerk/[mode=bookMode]', { mode: 'adr' })}?section=${encodeURIComponent(packing.current?.bookSection ?? '4.1.4.1')}`,
  )
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="packing-title"
  data-testid="packing-dialog"
  class="m-auto w-[calc(100%-2rem)] max-w-3xl max-h-[calc(100dvh-2rem)] max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none overflow-y-auto rounded-2xl bg-white p-0 text-[#0f2744] shadow-2xl backdrop:bg-[#0f2744]/60"
  onclose={() => packing.close()}
>
  <div class="p-4 sm:p-6">
    <div class="flex items-start justify-between gap-3 mb-3">
      <h2 id="packing-title" class="text-lg sm:text-xl font-bold">{packing.code ? packingTitle(packing.code) : ''}</h2>
      <button
        type="button"
        class="inline-flex items-center justify-center min-h-11 min-w-11 -mt-2 -mr-2 rounded-xl text-sm font-semibold hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f2744]"
        onclick={() => packing.close()}
      >{PACKING_CLOSE}</button>
    </div>

    {#if lang !== 'de'}
      <p class="text-xs text-slate-500 mb-3">{PACKING_ONLY_GERMAN}</p>
    {/if}

    {#if packing.status === 'loading'}
      <p role="status" class="text-sm text-slate-600 mb-4">{PACKING_LOADING}</p>
    {:else if packing.status === 'ready' && packing.current?.html}
      <!-- the HTML is sanitised on the server (renderSlice, sanitize-html) and only sent for verified rows -->
      <div class="packing-body mb-4">{@html packing.current.html}</div>
    {:else if packing.status === 'notAvailable'}
      <p class="text-sm text-slate-700 mb-4">{PACKING_NOT_AVAILABLE}</p>
    {:else if packing.status === 'error'}
      <div role="alert" class="mb-4 text-sm">
        <p class="text-red-700 mb-2">{PACKING_ERROR}</p>
        <button
          type="button"
          class="min-h-11 px-5 rounded-xl text-sm font-semibold border border-slate-300 hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f2744]"
          onclick={() => packing.retry()}
        >{PACKING_RETRY}</button>
      </div>
    {/if}

    <a
      href={bookHref}
      target="_blank"
      rel="noopener"
      class="inline-flex items-center min-h-11 text-sm font-semibold text-[#0f2744] underline underline-offset-2"
    >{PACKING_BOOK_LINK}<span class="sr-only"> (öffnet in neuem Tab)</span></a>

    <p class="mt-4 pt-3 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">{INFO_DISCLAIMER}</p>
  </div>
</dialog>

<style>
  /* minimal copy of the book viewer's table rules (BookViewer.svelte) for the popup */
  .packing-body { font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
  .packing-body :global(p) { margin: 0 0 0.75em; }
  .packing-body :global(ul) { list-style: disc; padding-left: 1.5em; margin: 0 0 0.75em; }
  .packing-body :global(ol) { list-style: decimal; padding-left: 1.5em; margin: 0 0 0.75em; }
  .packing-body :global(.book-table-scroll) {
    overflow-x: auto;
    margin: 0 0 1em;
    border: 1px solid #c8d6e5;
    border-radius: 0.5rem;
  }
  .packing-body :global(table) { border-collapse: collapse; font-size: 12.5px; line-height: 1.4; }
  .packing-body :global(th),
  .packing-body :global(td) { border: 1px solid #c8d6e5; padding: 0.3em 0.5em; vertical-align: top; text-align: left; min-width: 6rem; }
  .packing-body :global(th) { background: #f4f7fa; font-weight: 600; }
  .packing-body :global(.book-figure) { display: block; max-width: 100%; height: auto; margin: 0.5rem 0; }
</style>
