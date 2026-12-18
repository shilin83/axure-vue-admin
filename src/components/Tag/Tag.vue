<script setup lang="ts">
import type { TagProps } from "./types";

const { content } = defineProps<TagProps>();
</script>

<template>
	<ElTag :type="type" :size="size" :round="round">{{ content }}</ElTag>
</template>
