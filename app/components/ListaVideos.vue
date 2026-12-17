<script setup lang="ts">
import type { VideoResumo } from "~/utils/status";

defineProps<{ itens: VideoResumo[]; pagina: number; totalPaginas: number; total: number }>();
const emit = defineEmits<{ excluir: [video: VideoResumo]; baixar: [video: VideoResumo]; pagina: [numero: number] }>();
</script>

<template>
	<section aria-labelledby="titulo-lista" class="flex flex-col gap-3">
		<h2 id="titulo-lista" class="text-lg font-semibold">Seus vídeos</h2>
		<p v-if="!itens.length" class="text-slate-600">Nenhum vídeo enviado ainda.</p>
		<ul v-else class="flex flex-col gap-2">
			<ItemVideo
				v-for="video in itens"
				:key="video.id"
				:video="video"
				@excluir="emit('excluir', $event)"
				@baixar="emit('baixar', $event)"
			/>
		</ul>
		<nav v-if="totalPaginas > 1" aria-label="Paginação" class="flex items-center justify-between gap-2">
			<button
				type="button"
				class="rounded border border-slate-300 px-3 py-1 disabled:opacity-50"
				:disabled="pagina <= 1"
				@click="emit('pagina', pagina - 1)"
			>
				Anterior
			</button>
			<span class="text-sm">Página {{ pagina }} de {{ totalPaginas }} ({{ total }} vídeos)</span>
			<button
				type="button"
				class="rounded border border-slate-300 px-3 py-1 disabled:opacity-50"
				:disabled="pagina >= totalPaginas"
				@click="emit('pagina', pagina + 1)"
			>
				Próxima
			</button>
		</nav>
	</section>
</template>
