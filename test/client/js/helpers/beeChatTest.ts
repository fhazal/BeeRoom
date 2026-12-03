import {expect, vi} from "vitest";
import {
	beeModeChips,
	beePinKey,
	beePinOf,
	beeRankClass,
	beeTogglePin,
	beeViewFor,
} from "../../../../client/js/helpers/beeChat";

// The helpers are pure; the view hook in the same file needs the store
vi.mock("../../../../client/js/store", () => ({useStore: () => ({})}));

describe("Bee chat header mode chips", function () {
	it("groups +n and +t, keeps other flags apart and shows +k as a lock", function () {
		const chips = beeModeChips("Cknmt");

		expect(chips.map((c) => c.label)).to.deep.equal(["+nt", "+C", "+m", "+k"]);
		expect(chips[3].lock).to.equal(true);
		expect(chips[3].title).to.equal("Key needed to join");
	});

	it("shows a lone +t as its own chip and nothing for no modes", function () {
		expect(beeModeChips("t").map((c) => c.label)).to.deep.equal(["+t"]);
		expect(beeModeChips("")).to.deep.equal([]);
		expect(beeModeChips(undefined)).to.deep.equal([]);
	});

	it("explains unknown letters plainly", function () {
		expect(beeModeChips("z")[0].title).to.equal("Channel mode +z");
	});
});

describe("Bee chat view", function () {
	it("keeps the user's pick on every Bee theme", function () {
		expect(beeViewFor("lines", "bee-night", false)).to.equal("lines");
		expect(beeViewFor("bubbles", "bee-day", true)).to.equal("bubbles");
	});

	it("defaults to bubbles on Bee Night and Hive Glass and IRC lines on Bee Day", function () {
		expect(beeViewFor("", "bee-night", true)).to.equal("bubbles");
		expect(beeViewFor("", "bee-glass", true)).to.equal("bubbles");
		expect(beeViewFor("", "bee-day", false)).to.equal("lines");
	});

	it("defaults to bubbles on Skinhead in light and dark", function () {
		expect(beeViewFor("", "skinhead", true)).to.equal("bubbles");
		expect(beeViewFor("", "skinhead", false)).to.equal("bubbles");
		expect(beeViewFor("lines", "skinhead", false)).to.equal("lines");
	});

	it("defaults to IRC lines on BeeIRCd in light and dark", function () {
		expect(beeViewFor("", "beeircd", true)).to.equal("lines");
		expect(beeViewFor("", "beeircd", false)).to.equal("lines");
		expect(beeViewFor("bubbles", "beeircd", false)).to.equal("bubbles");
	});

	it("defaults to the first view on BajuBesi in light and dark", function () {
		expect(beeViewFor("", "bajubesi", true)).to.equal("bubbles");
		expect(beeViewFor("whatever", "bajubesi", false)).to.equal("bubbles");
		expect(beeViewFor("lines", "bajubesi", true)).to.equal("lines");
	});

	it("follows light or dark on Bee", function () {
		expect(beeViewFor("", "bee", true)).to.equal("lines");
		expect(beeViewFor("", "bee", false)).to.equal("bubbles");
	});
});

describe("Bee rank symbol", function () {
	it("colours ranks and leaves members plain", function () {
		expect(beeRankClass("~")).to.equal("bee-rk-owner");
		expect(beeRankClass("@")).to.equal("bee-rk-op");
		expect(beeRankClass("%")).to.equal("bee-rk-halfop");
		expect(beeRankClass("+")).to.equal("bee-rk-voice");
		expect(beeRankClass("")).to.equal("");
		expect(beeRankClass(undefined)).to.equal("");
	});
});

describe("Bee local pins", function () {
	const time = new Date("2026-11-30T10:00:00Z");

	it("keys a pin by msgid, or by time and nick without one", function () {
		expect(beePinKey({msgid: "abc", time})).to.equal("id:abc");
		expect(beePinKey({time, from: {nick: "Kai"}})).to.equal(`t:${time.getTime()}|Kai`);
	});

	it("stores a short, plain copy of the text", function () {
		const pin = beePinOf({
			msgid: "m1",
			time,
			text: "\x02bold\x02 " + "x".repeat(80),
			from: {nick: "Mei"},
		});

		expect(pin.nick).to.equal("Mei");
		expect(pin.text.startsWith("bold x")).to.equal(true);
		expect(pin.text.endsWith("…")).to.equal(true);
		expect(pin.time).to.equal(time.getTime());
	});

	it("pins newest first, unpins on a second press and keeps a cap", function () {
		const a = beePinOf({msgid: "a", time});
		const b = beePinOf({msgid: "b", time});
		const c = beePinOf({msgid: "c", time});

		let list = beeTogglePin([], a);
		list = beeTogglePin(list, b);
		expect(list.map((p) => p.key)).to.deep.equal(["id:b", "id:a"]);

		list = beeTogglePin(list, a);
		expect(list.map((p) => p.key)).to.deep.equal(["id:b"]);

		list = beeTogglePin(beeTogglePin(list, a, 2), c, 2);
		expect(list.map((p) => p.key)).to.deep.equal(["id:c", "id:a"]);
	});
});
