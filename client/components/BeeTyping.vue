<template>
	<div v-if="nicks.length" class="bee-typing">
		<span class="bee-typing-dots" aria-hidden="true"><i /><i /><i /></span>
		<span v-if="nicks.length === 1"
			><b>{{ nicks[0] }}</b> is typing…</span
		>
		<span v-else-if="nicks.length === 2"
			><b>{{ nicks[0] }}</b> and <b>{{ nicks[1] }}</b> are typing…</span
		>
		<span v-else>Several people are typing…</span>
	</div>
</template>

<script lang="ts">
import {computed, defineComponent, nextTick, PropType, watch} from "vue";
import type {ClientChan} from "../js/types";
import eventbus from "../js/eventbus";
import {beeTypingNicks} from "../js/helpers/beeTyping";

// Bee themes: "Kai is typing…" just above the composer (IRCv3 +typing)
export default defineComponent({
	name: "BeeTyping",
	props: {
		channel: {type: Object as PropType<ClientChan>, required: true},
	},
	setup(props) {
		const nicks = computed(() => beeTypingNicks(props.channel.id));

		// The line takes room from the messages: keep them scrolled to the bottom
		watch(
			() => nicks.value.length > 0,
			() => void nextTick(() => eventbus.emit("resize"))
		);

		return {nicks};
	},
});
</script>
