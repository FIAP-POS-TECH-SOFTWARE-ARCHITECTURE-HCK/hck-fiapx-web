<script setup lang="ts">
defineProps<{ tipo?: "erro" | "info" | "sucesso" }>();
</script>

<template>
	<p
		:role="tipo === 'erro' ? 'alert' : 'status'"
		class="rounded border px-3 py-2"
		:class="{
			'border-red-300 bg-red-50 text-red-800': tipo === 'erro',
			'border-blue-300 bg-blue-50 text-blue-900': !tipo || tipo === 'info',
			'border-green-300 bg-green-50 text-green-900': tipo === 'sucesso',
		}"
	>
		<slot />
	</p>
</template>
