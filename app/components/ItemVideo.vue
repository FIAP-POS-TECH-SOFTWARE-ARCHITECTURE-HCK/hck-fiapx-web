<script setup lang="ts">
import { formatarTamanho } from "~/utils/arquivos";
import type { VideoResumo } from "~/utils/status";

const props = defineProps<{ video: VideoResumo }>();
const emit = defineEmits<{ excluir: [video: VideoResumo]; baixar: [video: VideoResumo] }>();

const enviadoEm = computed(() => new Date(props.video.criadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }));
const processando = computed(() => props.video.status === "PROCESSANDO");
</script>

<template>
	<li class="flex flex-col gap-2 rounded border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
		<div class="min-w-0 flex-1">
			<p class="truncate font-medium" :title="video.nomeArquivo">{{ video.nomeArquivo }}</p>
			<p class="text-sm text-slate-600">
				{{ formatarTamanho(video.tamanhoBytes) }} · enviado em {{ enviadoEm }}
				<template v-if="video.status === 'CONCLUIDO' && video.quantidadeFrames"> · {{ video.quantidadeFrames }} frames</template>
			</p>
			<p v-if="video.status === 'FALHOU' && video.erro" class="mt-1 text-sm text-red-700">{{ video.erro.motivo }}</p>
			<p v-if="video.status === 'EXPIRADO'" class="mt-1 text-sm text-amber-800">
				O arquivo não chegou em até 1 hora. Exclua e envie de novo.
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<RotuloStatus :status="video.status" />
			<button
				v-if="video.status === 'CONCLUIDO'"
				type="button"
				class="rounded bg-blue-700 px-3 py-1 text-sm font-medium text-white"
				:aria-label="`Baixar frames de ${video.nomeArquivo}`"
				@click="emit('baixar', video)"
			>
				Baixar
			</button>
			<button
				type="button"
				class="rounded border border-red-400 px-3 py-1 text-sm text-red-800 disabled:cursor-not-allowed disabled:opacity-50"
				:disabled="processando"
				:title="processando ? 'Aguarde o processamento terminar para excluir' : undefined"
				:aria-label="`Excluir ${video.nomeArquivo}`"
				@click="emit('excluir', video)"
			>
				Excluir
			</button>
		</div>
	</li>
</template>
