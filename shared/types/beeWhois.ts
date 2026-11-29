// BeeRoom: the plain WHOIS fields the people list profile card shows
export type BeeWhoisData = {
	nick: string;
	ident?: string;
	hostname?: string;
	actualHostname?: string;
	realName?: string;
	server?: string;
	account?: string;
	channels?: string;
	away?: string;
	idle?: number;
	logon?: number;
	operator?: string;
	bot?: boolean;
	secure?: boolean;
	error?: boolean;
};
