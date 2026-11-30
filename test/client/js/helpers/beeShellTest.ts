import {expect} from "vitest";
import {ChanType} from "../../../../shared/types/chan";
import {
	beeChannelGroup,
	beeGroupOrder,
	beeJumpKey,
	beeLagText,
	beeMeLine,
	beeNetHeadLine,
	beeNetInitials,
	beePickWindow,
	beeQueryGroup,
	beeRailBadge,
	beeRowBadge,
	beeRowLabel,
	beeRowName,
	beeSecurity,
} from "../../../../client/js/helpers/beeShell";

const win = (id: number, type: ChanType, unread = 0, highlight = 0, muted = false) => ({
	id,
	type,
	unread,
	highlight,
	muted,
});

const info = {server: "irc.example.org", tls: true, lag: 18, account: "fhazal", modes: "iwx"};

const net = (over: Record<string, any> = {}) => ({
	uuid: "n1",
	nick: "Fhazal",
	channels: [win(1, ChanType.LOBBY)],
	status: {connected: true, secure: true},
	bee: info,
	...over,
});

describe("Bee shell helpers", () => {
	it("makes two letters for a network hex", () => {
		expect(beeNetInitials("SKINTERNET")).to.equal("SK");
		expect(beeNetInitials("BajuBesi")).to.equal("BB");
		expect(beeNetInitials("Libera.Chat")).to.equal("LC");
		expect(beeNetInitials("BeeIRCd local")).to.equal("BL");
		expect(beeNetInitials("x")).to.equal("X");
		expect(beeNetInitials("")).to.equal("?");
	});

	it("splits windows into channels and direct messages", () => {
		const all = [
			win(1, ChanType.LOBBY),
			win(2, ChanType.CHANNEL),
			win(3, ChanType.QUERY),
			win(4, ChanType.SPECIAL),
		];
		expect(beeChannelGroup(all).map((c) => c.id)).to.deep.equal([2, 4]);
		expect(beeQueryGroup(all).map((c) => c.id)).to.deep.equal([3]);
	});

	it("counts the rail badge from unmuted windows and server mentions", () => {
		const n = net({
			channels: [
				win(1, ChanType.LOBBY, 40, 1),
				win(2, ChanType.CHANNEL, 5),
				win(3, ChanType.CHANNEL, 9, 2, true),
				win(4, ChanType.QUERY, 1, 1),
			],
		});
		expect(beeRailBadge(n)).to.equal("7");
		expect(beeRailBadge(net())).to.equal("");
		expect(beeRailBadge(net({channels: [win(2, ChanType.CHANNEL, 1500)]}))).to.equal("1.5k");
	});

	it("picks the row badge", () => {
		expect(beeRowBadge(win(2, ChanType.CHANNEL))).to.deep.equal({kind: "none", text: ""});
		expect(beeRowBadge(win(2, ChanType.CHANNEL, 5))).to.deep.equal({
			kind: "unread",
			text: "5",
		});
		expect(beeRowBadge(win(2, ChanType.CHANNEL, 5, 1))).to.deep.equal({
			kind: "mention",
			text: "@ 1",
		});
		expect(beeRowBadge(win(2, ChanType.CHANNEL, 5, 1, true))).to.deep.equal({
			kind: "muted",
			text: "",
		});
		expect(beeRowBadge(win(3, ChanType.QUERY, 2, 3))).to.deep.equal({
			kind: "unread",
			text: "3",
		});
	});

	it("labels rows for screen readers", () => {
		expect(beeRowLabel("#help", {kind: "mention", text: "@ 2"})).to.equal("#help (2 mentions)");
		expect(beeRowLabel("#dev", {kind: "unread", text: "5"})).to.equal("#dev (5 unread)");
		expect(beeRowLabel("#lobby", {kind: "muted", text: ""})).to.equal("#lobby (muted)");
		expect(beeRowLabel("#x", {kind: "none", text: ""})).to.equal("#x");
	});

	it("splits a channel prefix from the name", () => {
		const chan = (type: ChanType, name: string) => beeRowName({type, name});
		expect(chan(ChanType.CHANNEL, "#beeircd")).to.deep.equal({prefix: "#", name: "beeircd"});
		expect(chan(ChanType.CHANNEL, "##linux")).to.deep.equal({prefix: "#", name: "#linux"});
		expect(chan(ChanType.CHANNEL, "&ops")).to.deep.equal({prefix: "&", name: "ops"});
		expect(chan(ChanType.SPECIAL, "Channel List")).to.deep.equal({
			prefix: "",
			name: "Channel List",
		});
	});

	it("writes lag", () => {
		expect(beeLagText(null)).to.equal("");
		expect(beeLagText(undefined)).to.equal("");
		expect(beeLagText(-1)).to.equal("");
		expect(beeLagText(18.4)).to.equal("18 ms");
		expect(beeLagText(2345)).to.equal("2.3 s");
	});

	it("tells how the connection is secured", () => {
		const plain = {server: "", tls: false, lag: null, account: null, modes: ""};
		expect(beeSecurity(net())).to.equal("tls");
		expect(beeSecurity(net({status: {connected: true, secure: false}}))).to.equal(
			"tls-unverified"
		);
		expect(beeSecurity(net({bee: plain}))).to.equal("local");
		expect(beeSecurity(net({bee: plain, status: {connected: true, secure: false}}))).to.equal(
			"plain"
		);
	});

	it("writes the network header line", () => {
		expect(beeNetHeadLine(net())).to.equal("irc.example.org · TLS · 18 ms");
		expect(beeNetHeadLine(net({bee: undefined}))).to.equal("Local");
		expect(beeNetHeadLine(net({status: {connected: false, secure: false}}))).to.equal(
			"Disconnected"
		);
	});

	it("writes the me line", () => {
		expect(beeMeLine(net())).to.equal("identified · +iwx");
		expect(beeMeLine(net({bee: {...info, account: "boss", modes: ""}}))).to.equal(
			"identified as boss"
		);
		expect(beeMeLine(net({bee: {...info, account: null}}))).to.equal("not identified · +iwx");
		expect(beeMeLine(net({status: {connected: false, secure: false}}))).to.equal(
			"disconnected"
		);
	});

	it("opens the last window of a network, else its server window", () => {
		const n = {channels: [win(1, ChanType.LOBBY), win(2, ChanType.CHANNEL)]};
		expect(beePickWindow(n, 2)?.id).to.equal(2);
		expect(beePickWindow(n, 9)?.id).to.equal(1);
		expect(beePickWindow(n, undefined)?.id).to.equal(1);
		expect(beePickWindow({channels: []}, 1)).to.equal(undefined);
	});

	it("reorders one group and keeps the others in their slots", () => {
		// lobby 1, channels 2 4 6, queries 3 5
		const all = [1, 2, 3, 4, 5, 6];
		expect(beeGroupOrder(all, [2, 4, 6], 0, 2)).to.deep.equal([1, 4, 3, 6, 5, 2]);
		expect(beeGroupOrder(all, [3, 5], 1, 0)).to.deep.equal([1, 2, 5, 4, 3, 6]);
		expect(beeGroupOrder(all, [2, 4, 6], 1, 1)).to.equal(null);
		expect(beeGroupOrder(all, [2, 4, 6], 0, 3)).to.equal(null);
	});

	it("names the jump shortcut for the platform", function () {
		expect(beeJumpKey("MacIntel")).to.equal("⌘ K");
		expect(beeJumpKey("iPhone")).to.equal("⌘ K");
		expect(beeJumpKey("Win32")).to.equal("Ctrl K");
		expect(beeJumpKey("Linux x86_64")).to.equal("Ctrl K");
		expect(beeJumpKey("")).to.equal("Ctrl K");
	});
});
