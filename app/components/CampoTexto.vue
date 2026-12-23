<script setup lang="ts">
const props = defineProps<{ id: string; rotulo: string; tipo?: string; erro?: string; preenchimento?: string; dica?: string }>();
const valor = defineModel<string>({ required: true });
const descricao = computed(() =>
	[props.dica ? `${props.id}-dica` : "", props.erro ? `${props.id}-erro` : ""].filter(Boolean).join(" "),
);
</script>

<template>
	<div class="flex flex-col gap-1">
		<label :for="id" class="font-medium">{{ rotulo }}</label>
		<input
			:id="id"
			v-model="valor"
			:type="tipo ?? 'text'"
			:name="id"
			:autocomplete="preenchimento"
			:aria-invalid="erro ? 'true' : undefined"
			:aria-describedby="descricao || undefined"
			class="rounded border border-slate-300 px-3 py-2"
			:class="{ 'border-red-600': erro }"
		/>
		<p v-if="dica" :id="`${id}-dica`" class="text-sm text-slate-600">{{ dica }}</p>
		<p v-if="erro" :id="`${id}-erro`" class="text-sm text-red-700">{{ erro }}</p>
	</div>
</template>
