<template>
	<div v-if="state.hint" class="bee-push-hint" role="status">
		<p class="bee-push-hint-text">
			{{ state.hintError || "Get this on your phone next time?" }}
		</p>
		<div class="bee-push-hint-actions">
			<button
				v-if="!state.hintError"
				type="button"
				class="bee-push-hint-on"
				:disabled="state.busy"
				@click="turnOn"
			>
				Turn on
			</button>
			<button type="button" class="bee-push-hint-no" @click="close">
				{{ state.hintError ? "Close" : "No thanks" }}
			</button>
		</div>
	</div>
</template>

<style>
.bee-push-hint {
	position: fixed;
	z-index: 900;
	top: 64px;
	right: 16px;
	display: flex;
	align-items: center;
	gap: 14px;
	max-width: calc(100vw - 32px);
	padding: 10px 12px 10px 14px;
	border: 1px solid var(--bee-line, var(--window-border-color, #ddd));
	border-left: 4px solid var(--bee-yellow, var(--button-color));
	border-radius: 4px 14px 14px 4px;
	background: var(--bee-panel, var(--window-bg-color, #fff));
	color: var(--bee-text, var(--body-color, inherit));
	box-shadow: 0 10px 30px var(--bee-shadow, #0003);
	font-size: 14px;
}

.bee-push-hint-text {
	margin: 0;
}

.bee-push-hint-actions {
	display: flex;
	flex: none;
	gap: 6px;
}

.bee-push-hint button {
	padding: 6px 11px;
	border-radius: 10px;
	font-weight: 600;
	font-size: 13px;
	cursor: pointer;
}

.bee-push-hint-on {
	border: 0;
	background: var(--bee-yellow, var(--button-color));
	color: var(--bee-on-yellow, #000);
}

.bee-push-hint-no {
	border: 1px solid var(--bee-line, var(--window-border-color, #ddd));
	background: transparent;
	color: var(--bee-muted, inherit);
}

@media (max-width: 768px) {
	.bee-push-hint {
		left: 10px;
		right: 10px;
		top: 58px;
		max-width: none;
		flex-wrap: wrap;
		gap: 8px;
	}

	.bee-push-hint-text {
		flex: 1 1 100%;
	}
}
</style>

<script lang="ts">
import {defineComponent} from "vue";
import {beeWebPushHintClose, beeWebPushHintTurnOn, beeWebPushState} from "../js/beeWebPush";

// BeeRoom (Option A): one small hint, once ever per browser, the first time someone
// mentions you while BeeRoom is open and this device could get phone notifications
export default defineComponent({
	name: "BeePushHint",
	setup() {
		const turnOn = () => {
			void beeWebPushHintTurnOn();
		};

		return {state: beeWebPushState, turnOn, close: beeWebPushHintClose};
	},
});
</script>
