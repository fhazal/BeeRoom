import {afterEach, beforeEach, expect, vi} from "vitest";
import {
	BEE_TYPING_EXPIRE,
	BEE_TYPING_IDLE,
	BEE_TYPING_THROTTLE,
	beeTypingInput,
	beeTypingMessage,
	beeTypingNicks,
	beeTypingReceived,
	beeTypingStop,
	isBeeTyping,
	setBeeTypingSender,
} from "../../../../client/js/helpers/beeTyping";

describe("Bee typing helper", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe("receiving", () => {
		it("keeps typers in order and drops them 6 s after the last active", () => {
			beeTypingReceived(1, "Kai", "active");
			beeTypingReceived(1, "Mei", "active");
			expect(beeTypingNicks(1)).to.deep.equal(["Kai", "Mei"]);
			expect(isBeeTyping(1, "kai")).to.equal(true);
			expect(isBeeTyping(2, "Kai")).to.equal(false);

			vi.advanceTimersByTime(BEE_TYPING_EXPIRE - 1000);
			beeTypingReceived(1, "kai", "active"); // still typing: the clock restarts
			vi.advanceTimersByTime(1000);
			expect(beeTypingNicks(1)).to.deep.equal(["Kai"]);

			vi.advanceTimersByTime(BEE_TYPING_EXPIRE);
			expect(beeTypingNicks(1)).to.deep.equal([]);
		});

		it("clears on paused, done or a message from that nick", () => {
			beeTypingReceived(3, "Kai", "active");
			beeTypingReceived(3, "Mei", "active");
			beeTypingReceived(3, "Omar", "active");
			expect(beeTypingNicks(3)).to.have.length(3);

			beeTypingReceived(3, "Kai", "paused");
			beeTypingReceived(3, "MEI", "done");
			beeTypingMessage(3, "omar");
			expect(beeTypingNicks(3)).to.deep.equal([]);
			expect(vi.getTimerCount()).to.equal(0);
		});
	});

	describe("sending", () => {
		let sent: string[];

		beforeEach(() => {
			sent = [];
			setBeeTypingSender((target, state) => sent.push(target + " " + state));
		});

		it("sends active at most every 3 s, paused after 5 s idle, done when sent", () => {
			beeTypingInput(10, "h", true);
			vi.advanceTimersByTime(1000);
			beeTypingInput(10, "he", true);
			vi.advanceTimersByTime(BEE_TYPING_THROTTLE - 1000);
			beeTypingInput(10, "hel", true);
			expect(sent).to.deep.equal(["10 active", "10 active"]);

			vi.advanceTimersByTime(BEE_TYPING_IDLE);
			expect(sent).to.deep.equal(["10 active", "10 active", "10 paused"]);

			beeTypingInput(10, "hell", true);
			beeTypingStop(10);
			beeTypingStop(10);
			expect(sent).to.deep.equal([
				"10 active",
				"10 active",
				"10 paused",
				"10 active",
				"10 done",
			]);
		});

		it("says done when the box is cleared, and nothing for commands or when not allowed", () => {
			beeTypingInput(11, "hi", true);
			beeTypingInput(11, "", true);
			expect(sent).to.deep.equal(["11 active", "11 done"]);

			sent = [];
			vi.advanceTimersByTime(BEE_TYPING_THROTTLE);
			beeTypingInput(12, "/join #bees", true);
			beeTypingInput(13, "hidden", false);
			beeTypingStop(14);
			vi.advanceTimersByTime(BEE_TYPING_IDLE);
			expect(sent).to.deep.equal([]);

			beeTypingInput(12, "//not a command", true);
			expect(sent).to.deep.equal(["12 active"]);
		});

		it("turning the setting off mid-message sends done", () => {
			beeTypingInput(15, "secret", true);
			beeTypingInput(15, "secret plan", false);
			vi.advanceTimersByTime(BEE_TYPING_IDLE);
			expect(sent).to.deep.equal(["15 active", "15 done"]);
		});
	});
});
