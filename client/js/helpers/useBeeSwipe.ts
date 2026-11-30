import {onMounted, onUnmounted} from "vue";
import constants from "../constants";
import {useStore} from "../store";
import {beeSwipeAction} from "./beeSwipe";

// Swipes that start on these are left alone: text fields (moving the caret) and menus.
const SKIP = "input, textarea, [contenteditable], #context-menu-container";

// Sideways scrollers (wide code, tables) keep their own sideways swipe.
const scrollsSideways = (el: Element | null) => {
	for (let node = el; node && node !== document.body; node = node.parentElement) {
		if (node.scrollWidth > node.clientWidth + 1) {
			const overflow = window.getComputedStyle(node).overflowX;

			if (overflow === "auto" || overflow === "scroll") {
				return true;
			}
		}
	}

	return false;
};

// Bee phone swipes in a room: left opens the people list, right closes it; a swipe left
// on the full-screen rooms list closes it. Used by BeeChatHeader, so it only listens
// while a Bee theme shows a room.
export const useBeeSwipe = (hasPeople: () => boolean) => {
	const store = useStore();
	let startX = 0;
	let startY = 0;
	let startTime = 0;

	const onEnd = (e: TouchEvent) => {
		document.body.removeEventListener("touchend", onEnd);
		const touch = e.changedTouches.item(0);

		if (!touch) {
			return;
		}

		const action = beeSwipeAction(
			{
				roomsOpen: store.state.sidebarOpen,
				peopleOpen: store.state.userlistOpen,
				hasPeople: hasPeople(),
			},
			touch.clientX - startX,
			touch.clientY - startY,
			Date.now() - startTime
		);

		if (action === "close-rooms") {
			store.commit("sidebarOpen", false);
		} else if (action) {
			store.commit("userlistOpen", action === "open-people");
		}
	};

	const onStart = (e: TouchEvent) => {
		document.body.removeEventListener("touchend", onEnd);

		if (e.touches.length !== 1 || window.innerWidth > constants.mobileViewportPixels) {
			return;
		}

		const target = e.target instanceof Element ? e.target : null;

		if (!target || target.closest(SKIP) || scrollsSideways(target)) {
			return;
		}

		const touch = e.touches.item(0)!;
		startX = touch.clientX;
		startY = touch.clientY;
		startTime = Date.now();
		document.body.addEventListener("touchend", onEnd, {passive: true});
	};

	onMounted(() => document.body.addEventListener("touchstart", onStart, {passive: true}));

	onUnmounted(() => {
		document.body.removeEventListener("touchstart", onStart);
		document.body.removeEventListener("touchend", onEnd);
	});
};
