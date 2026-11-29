<script lang="ts">
  import { ADR_OUTLOOK, DATA_SOURCE_LABEL } from './siteFacts'

  const stats = [
    { value: '3.374', label: 'ADR-Datensätze' },
    { value: '3.528', label: 'ICAO-Datensätze' },
    { value: '3.246', label: 'IMDG-Datensätze' },
    { value: '3.350', label: 'RID-Datensätze' },
  ]
</script>

<section id="datenbasis" class="py-12 sm:py-14 scroll-mt-16" style="background: #f8fafc;" aria-label="Datenbasis">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
    <div class="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center gap-6 sm:gap-8">
      <div class="min-w-0 flex-1">
        <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-4 border" style="color: #15779b; background: rgba(21,119,155,0.08); border-color: rgba(21,119,155,0.2);">
          Quelle: BAM
        </div>
        <h3 class="text-xl sm:text-2xl font-bold mb-3" style="color: #0f2744;">Datenbasis: {DATA_SOURCE_LABEL}</h3>
        <p class="text-slate-500 leading-relaxed">
          Die Daten stammen aus der GEFAHRGUT-Datenbank der Bundesanstalt für Materialforschung und -prüfung (BAM) und stehen unter der Lizenz dl-de/by-2-0. Änderungen gegenüber der Quelle werden gekennzeichnet. Dazu kommen die UN-Modellvorschriften als Referenz; ADN-Daten (Binnenschifffahrt) veröffentlicht die BAM nicht.
        </p>
        <p class="mt-3 text-sm font-semibold" style="color: #0f2744;">Datenstand: ADR 2025 · ADR 2027 geplant</p>
        <p class="mt-1 text-sm text-slate-500 leading-relaxed">{ADR_OUTLOOK}</p>
      </div>
      <div class="w-full lg:w-auto shrink-0 grid grid-cols-2 gap-3 sm:gap-4 lg:gap-6">
        {#each stats as stat (stat.label)}
          <div class="min-w-0 text-center p-3 sm:p-4 rounded-xl border border-slate-100" style="background: #f8fafc;">
            <div class="text-xl sm:text-2xl font-bold mb-1 whitespace-nowrap" style="color: #0f2744;">{stat.value}</div>
            <div class="text-xs text-slate-500">{stat.label}</div>
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>
